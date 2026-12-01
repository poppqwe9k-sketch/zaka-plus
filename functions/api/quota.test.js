import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestGet } from './quota.js';

test('GET /api/quota reports only the configured server credential and never exposes it', async () => {
  const secret = 'AIzaSySecretKeyNumber1ABCDEFGHIJKLMNOPQ';
  const res = await onRequestGet({
    request: new Request('http://localhost:3000/api/quota', { method: 'GET' }),
    env: { GEMINI_API_KEY: secret, GEMINI_KEY_2: 'ignored-legacy-secret' }
  });
  assert.equal(res.status, 200);
  const raw = await res.text();
  assert.equal(raw.includes(secret), false);
  assert.equal(raw.includes('ignored-legacy-secret'), false);
  const body = JSON.parse(raw);
  assert.equal(body.validKeyCount, 1);
  assert.equal(body.totalCapacity, 20);
  assert.equal(body.models['plus-max'].validKeyCount, 1);
});

test('GET /api/quota ignores old key names when no current server credential exists', async () => {
  const res = await onRequestGet({
    request: new Request('http://localhost:3000/api/quota', { method: 'GET' }),
    env: { GEMINI_KEYS: 'old-a,old-b', GEMINI_KEY_1: 'old-c' }
  });
  const body = await res.json();
  assert.equal(body.validKeyCount, 0);
  assert.equal(body.totalCapacity, 0);
});
