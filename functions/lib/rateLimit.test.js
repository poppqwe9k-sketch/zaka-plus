import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_CAPS,
  RATE_LIMITS,
  checkWindow,
  enforceIpRateLimit,
  isTurnstileRequired,
  resetRateLimiterForTests,
  resolveChatFeature,
  resolveClientIp,
  verifyTurnstile
} from './rateLimit.js';

function createMockKv() {
  const store = new Map();
  const puts = [];
  return {
    store,
    puts,
    async get(key) {
      return store.has(key) ? store.get(key) : null;
    },
    async put(key, value, opts) {
      store.set(key, value);
      puts.push({ key, value, opts });
    }
  };
}

test('exposes exact LIMITS and CAPS matching worker rate limit specification', () => {
  assert.deepEqual(RATE_LIMITS, {
    chat: { hour: 20, day: 60 },
    deep: { hour: 5, day: 15 }
  });
  assert.deepEqual(CHAT_CAPS, {
    maxHistory: 10,
    maxInputChars: 4000,
    maxOutputTokens: { chat: 1000, deep: 2500 }
  });
});

test('resolves client IP cleanly from Cloudflare or Express headers and distinguishes chat vs deep feature', () => {
  const cfReq = new Request('https://example.com/api/chat', {
    headers: { 'CF-Connecting-IP': '198.51.100.10', 'X-Forwarded-For': '203.0.113.1' }
  });
  assert.equal(resolveClientIp(cfReq), '198.51.100.10');

  const fwdReq = new Request('https://example.com/api/chat', {
    headers: { 'X-Forwarded-For': '203.0.113.2, 10.0.0.1' }
  });
  assert.equal(resolveClientIp(fwdReq), '203.0.113.2');

  assert.equal(resolveChatFeature({ feature: 'deep' }), 'deep');
  assert.equal(resolveChatFeature({ deepThinking: true }), 'deep');
  assert.equal(resolveChatFeature({ selectedModel: 'plus-max' }), 'deep');
  assert.equal(resolveChatFeature({ feature: 'chat', selectedModel: 'plus' }), 'chat');
});

test('enforces hourly and daily limits via RATE_KV with expirationTtl and Retry-After', async () => {
  const kv = createMockKv();
  const env = { RATE_KV: kv };
  const nowMs = 1_760_000_000_000;
  const req = new Request('https://example.com/api/chat', {
    headers: { 'CF-Connecting-IP': '198.51.100.42' }
  });

  // Allow 5 deep requests in the first hour
  for (let i = 0; i < 5; i += 1) {
    const res = await enforceIpRateLimit(req, env, 'deep', { nowMs });
    assert.equal(res.ok, true);
  }
  assert.equal(kv.puts[0].opts.expirationTtl, 3660);

  // 6th deep request in same hour fails with hourly 429
  const blockedHour = await enforceIpRateLimit(req, env, 'deep', { nowMs });
  assert.equal(blockedHour.ok, false);
  assert.equal(blockedHour.status, 429);
  assert.equal(blockedHour.window, 'hour');
  assert.ok(blockedHour.retryAfter >= 1 && blockedHour.retryAfter <= 3600);

  // Across 3 separate hours (5 requests each = 15 daily limit), 16th in hour 4 hits daily 429
  const hour1Ms = nowMs + 3600 * 1000;
  const hour2Ms = nowMs + 7200 * 1000;
  const hour3Ms = nowMs + 10800 * 1000;

  for (let i = 0; i < 5; i += 1) {
    assert.equal((await enforceIpRateLimit(req, env, 'deep', { nowMs: hour1Ms })).ok, true);
  }
  for (let i = 0; i < 5; i += 1) {
    assert.equal((await enforceIpRateLimit(req, env, 'deep', { nowMs: hour2Ms })).ok, true);
  }
  const blockedDay = await enforceIpRateLimit(req, env, 'deep', { nowMs: hour3Ms });
  assert.equal(blockedDay.ok, false);
  assert.equal(blockedDay.status, 429);
  assert.equal(blockedDay.window, 'day');
  assert.ok(blockedDay.retryAfter >= 1 && blockedDay.retryAfter <= 86400);
});

test('falls back to in-memory fixed-window limiter when RATE_KV is not bound and real IP is provided', async () => {
  resetRateLimiterForTests();
  const reqA = new Request('https://example.com/api/chat', {
    headers: { 'X-Real-IP': '192.0.2.10' }
  });
  const reqB = new Request('https://example.com/api/chat', {
    headers: { 'X-Real-IP': '192.0.2.11' }
  });

  for (let i = 0; i < 20; i += 1) {
    assert.equal((await checkWindow({}, '192.0.2.10', 'chat', 'h', 20, 3600, 1_760_000_000_000)).ok, true);
  }
  const limitedA = await enforceIpRateLimit(reqA, {}, 'chat', { nowMs: 1_760_000_000_000 });
  assert.equal(limitedA.ok, false);
  assert.equal(limitedA.window, 'hour');

  // Separate IP remains unaffected
  const allowedB = await enforceIpRateLimit(reqB, {}, 'chat', { nowMs: 1_760_000_000_000 });
  assert.equal(allowedB.ok, true);
  resetRateLimiterForTests();
});

test('verifyTurnstile fails closed when token/secret missing or verification returns false, and succeeds on valid token', async () => {
  assert.equal(isTurnstileRequired({}), false);
  assert.equal(isTurnstileRequired({ REQUIRE_TURNSTILE: 'true' }), true);

  assert.equal(await verifyTurnstile({ TURNSTILE_SECRET: 'sec' }, '', '1.2.3.4'), false);
  assert.equal(await verifyTurnstile({}, 'tok', '1.2.3.4'), false);

  let capturedForm = null;
  const okResult = await verifyTurnstile(
    { TURNSTILE_SECRET: 'sec-123' },
    'valid-tok',
    '198.51.100.5',
    async (_url, init) => {
      capturedForm = init.body;
      return new Response(JSON.stringify({ success: true }), { status: 200 });
    }
  );
  assert.equal(okResult, true);
  assert.equal(capturedForm.get('secret'), 'sec-123');
  assert.equal(capturedForm.get('response'), 'valid-tok');
  assert.equal(capturedForm.get('remoteip'), '198.51.100.5');

  const failResult = await verifyTurnstile(
    { TURNSTILE_SECRET: 'sec-123' },
    'bad-tok',
    '198.51.100.5',
    async () => new Response(JSON.stringify({ success: false }), { status: 200 })
  );
  assert.equal(failResult, false);
});
