export const RATE_LIMITS = {
  chat: { hour: 20, day: 60 },
  deep: { hour: 5, day: 15 }
};

export const CHAT_CAPS = {
  maxHistory: 10,
  maxInputChars: 4000,
  maxOutputTokens: {
    chat: 1000,
    deep: 2500
  }
};

export const WEBSITE_BUILDER_MAX_OUTPUT_TOKENS = 8192;

const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const MEMORY_RATE_BUCKETS = new Map();
const MAX_MEMORY_BUCKETS = 5000;

export function resetRateLimiterForTests() {
  MEMORY_RATE_BUCKETS.clear();
}

export function resolveClientIp(request) {
  if (!request || typeof request.headers?.get !== 'function') {
    return 'unknown';
  }
  const cfIp = request.headers.get('CF-Connecting-IP');
  if (typeof cfIp === 'string' && cfIp.trim()) {
    return cfIp.trim();
  }
  const realIp = request.headers.get('X-Real-IP');
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  const forwarded = request.headers.get('X-Forwarded-For');
  if (typeof forwarded === 'string' && forwarded.trim()) {
    const firstIp = forwarded.split(',')[0]?.trim();
    if (firstIp) return firstIp;
  }
  return 'unknown';
}

export function resolveChatFeature(body = {}, options = {}) {
  if (options?.forceDeep || body?.feature === 'deep') {
    return 'deep';
  }
  if (body?.deepThinking || body?.selectedModel === 'plus-max') {
    return 'deep';
  }
  return 'chat';
}

export function isTurnstileRequired(env, options = {}) {
  if (typeof options?.requireTurnstile === 'boolean') {
    return options.requireTurnstile;
  }
  const flag = env?.REQUIRE_TURNSTILE;
  return flag === true || flag === 'true' || flag === '1';
}

export async function verifyTurnstile(env, token, ip, fetchFn = fetch) {
  const cleanToken = typeof token === 'string' ? token.trim() : '';
  const secret = typeof env?.TURNSTILE_SECRET === 'string' ? env.TURNSTILE_SECRET.trim() : '';
  if (!cleanToken || !secret) {
    return false;
  }
  try {
    const form = new FormData();
    form.append('secret', secret);
    form.append('response', cleanToken);
    if (ip && ip !== 'unknown') {
      form.append('remoteip', ip);
    }
    const res = await fetchFn(TURNSTILE_VERIFY_URL, {
      method: 'POST',
      body: form
    });
    if (!res?.ok) {
      return false;
    }
    const data = await res.json().catch(() => null);
    return data?.success === true;
  } catch {
    return false;
  }
}

function pruneExpiredMemoryBuckets(nowMs) {
  if (MEMORY_RATE_BUCKETS.size <= MAX_MEMORY_BUCKETS) return;
  for (const [key, entry] of MEMORY_RATE_BUCKETS.entries()) {
    if (!entry || entry.expiresAtMs <= nowMs) {
      MEMORY_RATE_BUCKETS.delete(key);
    }
  }
  if (MEMORY_RATE_BUCKETS.size > MAX_MEMORY_BUCKETS) {
    const excess = MEMORY_RATE_BUCKETS.size - MAX_MEMORY_BUCKETS;
    let removed = 0;
    for (const key of MEMORY_RATE_BUCKETS.keys()) {
      MEMORY_RATE_BUCKETS.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

export async function checkWindow(env, ip, feature, windowName, max, seconds, nowMs = Date.now()) {
  const nowSec = Math.floor(nowMs / 1000);
  const bucket = Math.floor(nowSec / seconds);
  const key = `rl:${feature}:${windowName}:${ip}:${bucket}`;

  if (env?.RATE_KV && typeof env.RATE_KV.get === 'function' && typeof env.RATE_KV.put === 'function') {
    const rawVal = await env.RATE_KV.get(key);
    const current = parseInt(rawVal || '0', 10) || 0;
    if (current >= max) {
      const retryAfter = Math.max(1, seconds - (nowSec % seconds));
      return { ok: false, retryAfter };
    }
    await env.RATE_KV.put(key, String(current + 1), {
      expirationTtl: seconds + 60
    });
    return { ok: true, remaining: Math.max(0, max - (current + 1)) };
  }

  // Fallback in-memory fixed-window limiter for Node/Express or Workers without RATE_KV.
  // Skips synthetic requests with unknown IP unless explicitly enabled in env.
  if (ip === 'unknown' && env?.ENABLE_MEMORY_RATE_LIMIT !== 'true') {
    return { ok: true, skipped: true };
  }

  pruneExpiredMemoryBuckets(nowMs);
  const existing = MEMORY_RATE_BUCKETS.get(key);
  const current = existing && existing.expiresAtMs > nowMs ? existing.count : 0;
  if (current >= max) {
    const retryAfter = Math.max(1, seconds - (nowSec % seconds));
    return { ok: false, retryAfter };
  }
  const expiresAtMs = (bucket + 1) * seconds * 1000 + 60000;
  MEMORY_RATE_BUCKETS.set(key, {
    count: current + 1,
    expiresAtMs
  });
  return { ok: true, remaining: Math.max(0, max - (current + 1)) };
}

export async function enforceIpRateLimit(request, env, feature = 'chat', options = {}) {
  const ip = options?.ip || resolveClientIp(request);
  const resolvedFeature = feature === 'deep' ? 'deep' : 'chat';
  const lim = RATE_LIMITS[resolvedFeature];
  const nowMs = typeof options?.nowMs === 'number' ? options.nowMs : Date.now();

  const hourCheck = await checkWindow(env, ip, resolvedFeature, 'h', lim.hour, 3600, nowMs);
  if (!hourCheck.ok) {
    return {
      ok: false,
      status: 429,
      window: 'hour',
      retryAfter: hourCheck.retryAfter,
      ip
    };
  }

  const dayCheck = await checkWindow(env, ip, resolvedFeature, 'd', lim.day, 86400, nowMs);
  if (!dayCheck.ok) {
    return {
      ok: false,
      status: 429,
      window: 'day',
      retryAfter: dayCheck.retryAfter,
      ip
    };
  }

  return { ok: true, ip };
}

export function buildRateLimitErrorMessage(windowName, retryAfter, langCode = 'ar') {
  const safeSeconds = Math.max(1, Math.ceil(Number(retryAfter) || 60));
  const isArabic = !langCode || langCode === 'ar';
  if (isArabic) {
    if (safeSeconds >= 120) {
      const mins = Math.ceil(safeSeconds / 60);
      return windowName === 'day'
        ? `تم بلوغ الحد اليومي للطلبات. يمكنك المحاولة مجدداً خلال ${mins} دقيقة.`
        : `تم إرسال طلبات كثيرة خلال هذه الساعة. أعد المحاولة خلال ${mins} دقيقة.`;
    }
    return `تم إرسال طلبات كثيرة مؤقتاً. أعد المحاولة بعد ${safeSeconds} ثانية.`;
  }
  if (safeSeconds >= 120) {
    const mins = Math.ceil(safeSeconds / 60);
    return windowName === 'day'
      ? `Daily request limit reached. Try again in ${mins} minutes.`
      : `Hourly request limit reached. Try again in ${mins} minutes.`;
  }
  return `Too many requests. Try again in ${safeSeconds} seconds.`;
}

export function buildBotCheckErrorMessage(langCode = 'ar') {
  return !langCode || langCode === 'ar'
    ? 'تعذر التحقق الأمني للطلب. أعد التحديث وحاول مجدداً.'
    : 'Security verification failed. Refresh and try again.';
}

export function logChatUsage({ ip = 'unknown', feature = 'chat', tokens = null } = {}) {
  try {
    console.log(JSON.stringify({
      ip: ip || 'unknown',
      feature: feature === 'deep' ? 'deep' : 'chat',
      tokens: typeof tokens === 'number' && Number.isFinite(tokens) ? tokens : null
    }));
  } catch {
    // Ignore console serialization errors.
  }
}
