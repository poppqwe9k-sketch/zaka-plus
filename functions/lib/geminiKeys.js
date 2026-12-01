import { GoogleGenAI } from '@google/genai';
import {
  getNextPacificResetMs,
  getPacificCycleStartMs,
  getPacificDateKey,
  isPacificCycleExpired
} from '../../src/utils/pacificTime.js';

// Only server-side Gemini credentials are accepted. User-supplied key headers are ignored.
export const GEMINI_KEY_COUNT = 30;
export const DAILY_QUOTA_PER_KEY = 20;
export const PLUS_QUOTA_PER_KEY = 1000;
export const QUOTA_CYCLE_MS = 24 * 60 * 60 * 1000;
export const WORKER_NO_KEYS_ERROR_MESSAGE = 'لم يتم إعداد مفاتيح Gemini في الخادم. أضف GEMINI_API_KEY أو مفاتيح GEMINI_KEY_1 إلى GEMINI_KEY_30 كأسرار للخادم.';
export const WORKER_INVALID_KEYS_ERROR_MESSAGE = 'تعذر استخدام مفاتيح Gemini المهيأة في الخادم. تحقق من صلاحيتها وإعداداتها.';
export const USER_KEY_INVALID_ERROR_MESSAGE = 'تعذر استخدام بيانات اعتماد Gemini المهيأة في الخادم.';

const QUOTA_COOLDOWN_MS = 15_000;
const AUTH_COOLDOWN_MS = 10 * 60_000;
const PLACEHOLDERS = new Set(['replace-with-your-private-key', 'your_api_key', 'your-api-key', 'api_key', 'apikey', 'placeholder', 'changeme', 'change_me', 'null', 'undefined', 'none', 'nil']);
let rotationCursor = 0;
const MODEL_COOLDOWN = new Map();
const AUTH_COOLDOWN = new Map();
const INVALID_AUTH_KEYS = new Set();
const EXHAUSTED_BY_MODEL = new Map();

export function resetKeyRotationForTests() {
  rotationCursor = 0;
  MODEL_COOLDOWN.clear();
  AUTH_COOLDOWN.clear();
  INVALID_AUTH_KEYS.clear();
  EXHAUSTED_BY_MODEL.clear();
}

function normalizeRawKey(raw) {
  if (typeof raw !== 'string') return '';
  let value = raw.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  for (let i = 0; i < 3; i += 1) value = value.replace(/^(?:\\["']|["'`])+/, '').replace(/(?:\\["']|["'`])+$/, '').trim();
  value = value.replace(/^(?:bearer|x-goog-api-key)\s*:?\s+/i, '').trim();
  const assignment = value.match(/^[A-Za-z0-9_.-]+\s*=\s*(\S+)$/);
  if (assignment) value = assignment[1];
  if (!value || /\s/.test(value)) return '';
  const lower = value.toLowerCase();
  if (PLACEHOLDERS.has(lower) || lower.startsWith('replace-with') || lower.startsWith('your_api_key') || lower.startsWith('your-api-key')) return '';
  return value;
}

export function extractKeysFromRawValue(raw) {
  if (Array.isArray(raw)) return raw.flatMap(extractKeysFromRawValue);
  if (typeof raw !== 'string' || !raw.trim()) return [];
  const value = raw.trim();
  if (value.startsWith('[') && value.endsWith(']')) {
    try {
      const parsed = JSON.parse(value);
      if (Array.isArray(parsed)) return parsed.flatMap(extractKeysFromRawValue);
    } catch { /* Treat malformed JSON as a delimited value. */ }
  }
  const out = [];
  for (const part of value.replace(/^\[+|\]+$/g, '').split(/[,\n;\r|]+/)) {
    const direct = normalizeRawKey(part);
    if (direct) {
      out.push(direct);
      continue;
    }
    for (const token of part.trim().split(/\s+/)) {
      const normalized = normalizeRawKey(token);
      if (normalized) out.push(normalized);
    }
  }
  return out;
}

export function getGeminiApiKeys(env) {
  const source = env && typeof env === 'object'
    ? env
    : (typeof process !== 'undefined' && process.env ? process.env : {});
  const raw = [source.GEMINI_API_KEY, source.GEMINI_KEYS, source.GEMINI_API_KEYS];
  for (let index = 1; index <= GEMINI_KEY_COUNT; index += 1) {
    raw.push(source[`GEMINI_KEY_${index}`], source[`GEMINI_API_KEY_${index}`]);

  const envFallback = !hasExplicitEnv && typeof process !== 'undefined' && process.env ? process.env : {};

  // Explicit static property reads (no dynamic 'GEMINI_KEY_' + i indexing)
  // so every bundler and server runtime resolves all keys reliably.
  const rawCandidateValues = [
    source.GEMINI_KEY ?? envFallback.GEMINI_KEY,
    source.GEMINI_KEY_1 ?? envFallback.GEMINI_KEY_1,
    source.GEMINI_KEY_2 ?? envFallback.GEMINI_KEY_2,
    source.GEMINI_KEY_3 ?? envFallback.GEMINI_KEY_3,
    source.GEMINI_KEY_4 ?? envFallback.GEMINI_KEY_4,
    source.GEMINI_KEY_5 ?? envFallback.GEMINI_KEY_5,
    source.GEMINI_KEY_6 ?? envFallback.GEMINI_KEY_6,
    source.GEMINI_KEY_7 ?? envFallback.GEMINI_KEY_7,
    source.GEMINI_KEY_8 ?? envFallback.GEMINI_KEY_8,
    source.GEMINI_KEY_9 ?? envFallback.GEMINI_KEY_9,
    source.GEMINI_KEY_10 ?? envFallback.GEMINI_KEY_10,
    source.GEMINI_KEY_11 ?? envFallback.GEMINI_KEY_11,
    source.GEMINI_KEY_12 ?? envFallback.GEMINI_KEY_12,
    source.GEMINI_KEY_13 ?? envFallback.GEMINI_KEY_13,
    source.GEMINI_KEY_14 ?? envFallback.GEMINI_KEY_14,
    source.GEMINI_KEY_15 ?? envFallback.GEMINI_KEY_15,
    source.GEMINI_KEY_16 ?? envFallback.GEMINI_KEY_16,
    source.GEMINI_KEY_17 ?? envFallback.GEMINI_KEY_17,
    source.GEMINI_KEY_18 ?? envFallback.GEMINI_KEY_18,
    source.GEMINI_KEY_19 ?? envFallback.GEMINI_KEY_19,
    source.GEMINI_KEYS ?? envFallback.GEMINI_KEYS,
    source.GEMINI_API_KEYS ?? envFallback.GEMINI_API_KEYS,
    source.GEMINI_API_KEY ?? envFallback.GEMINI_API_KEY,
    source.GEMINI_API_KEY_1 ?? envFallback.GEMINI_API_KEY_1,
    source.GEMINI_API_KEY_2 ?? envFallback.GEMINI_API_KEY_2,
    source.GEMINI_API_KEY_3 ?? envFallback.GEMINI_API_KEY_3,
    source.GEMINI_API_KEY_4 ?? envFallback.GEMINI_API_KEY_4,
    source.GEMINI_API_KEY_5 ?? envFallback.GEMINI_API_KEY_5,
    source.GOOGLE_API_KEY ?? envFallback.GOOGLE_API_KEY,
    source.GOOGLE_GENERATIVE_AI_API_KEY ?? envFallback.GOOGLE_GENERATIVE_AI_API_KEY,
    source.GOOGLE_GEMINI_API_KEY ?? envFallback.GOOGLE_GEMINI_API_KEY,
    source.API_KEY ?? envFallback.API_KEY,
    source.API_KEYS ?? envFallback.API_KEYS,
    source.API_KEY_1 ?? envFallback.API_KEY_1,
    source.API_KEY_2 ?? envFallback.API_KEY_2,
    source.API_KEY_3 ?? envFallback.API_KEY_3,
    source.API_KEY_4 ?? envFallback.API_KEY_4,
    source.API_KEY_5 ?? envFallback.API_KEY_5,
    source.API_KEY_6 ?? envFallback.API_KEY_6,
    source.API_KEY_7 ?? envFallback.API_KEY_7,
    source.API_KEY_8 ?? envFallback.API_KEY_8,
    source.API_KEY_9 ?? envFallback.API_KEY_9,
    source.API_KEY_10 ?? envFallback.API_KEY_10,
    source.API_KEY_11 ?? envFallback.API_KEY_11,
    source.API_KEY_12 ?? envFallback.API_KEY_12,
    source.API_KEY_13 ?? envFallback.API_KEY_13,
    source.API_KEY_14 ?? envFallback.API_KEY_14,
    source.API_KEY_15 ?? envFallback.API_KEY_15,
    source.API_KEY_16 ?? envFallback.API_KEY_16,
    source.API_KEY_17 ?? envFallback.API_KEY_17,
    source.API_KEY_18 ?? envFallback.API_KEY_18,
    source.API_KEY_19 ?? envFallback.API_KEY_19
  ].filter(Boolean);

  const modeCandidates = extractKeysFromRawValue(source.GEMINI_MODE ?? envFallback.GEMINI_MODE)
    .filter((k) => GOOGLE_API_KEY_PATTERN.test(k));

  // Also capture any extra GEMINI_*KEY*, GOOGLE_*KEY*, or API_KEY* secrets (e.g. GEMINI_KEY_20, API_KEY_20)
  const extraNamedValues = [];
  for (const obj of [source, envFallback]) {
    if (!obj || typeof obj !== 'object') continue;
    for (const [envName, envVal] of Object.entries(obj)) {
      if (envName === 'GEMINI_KEYS' || envName === 'GEMINI_API_KEYS' || envName === 'API_KEYS') continue;
      if (/FIREBASE|MAPS|CLOUD|STRIPE|OAUTH|VITE_/i.test(envName)) continue;
      if (/^(?:GEMINI|GOOGLE|API)_.*(?:COUNT|INDEX|MODE|MODEL|ENABLED|URL|ENDPOINT|LIMIT|TIMEOUT|HOST|DOMAIN|PROJECT|ID)$/i.test(envName)) continue;
      if (
        !/^(?:GEMINI|GOOGLE)_.*KEY/i.test(envName)
        && !/^GEMINI_?\d+$/i.test(envName)
        && !/^API_KEYS?(?:_\d+|_[A-Z0-9_]+)?$/i.test(envName)
      ) continue;
      if (typeof envVal === 'string' && envVal.trim()) {
        extraNamedValues.push(envVal);
      }
    }
  }
  const seen = new Set();
  const keys = [];
  for (const value of raw) {
    for (const key of extractKeysFromRawValue(value)) {
      if (seen.has(key)) continue;
      seen.add(key);
      keys.push(key);
    }
  }
  return keys;
}

export function getErrorStatus(error) {
  if (typeof error?.status === 'number' && error.status > 0) return error.status;
  if (typeof error?.statusCode === 'number' && error.statusCode > 0) return error.statusCode;
  if (typeof error?.code === 'number' && error.code > 0) return error.code;
  if (typeof error?.error?.code === 'number' && error.error.code > 0) return error.error.code;
  if (typeof error?.message === 'string' && error.message.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(error.message);
      if (typeof parsed?.error?.code === 'number') return parsed.error.code;
    } catch { /* Ignore malformed upstream JSON. */ }
  }
  return 0;
}

function errorText(error) {
  return [error instanceof Error ? error.message : String(error || ''), error?.error?.message, error?.error?.status]
    .filter((part) => typeof part === 'string').join(' ').toLowerCase();
}

export function isStrictKeyAuthError(error) {
  const status = getErrorStatus(error);
  const text = errorText(error);
  return status === 401 || /api[_ ]key|unauthenticated|access_token_type_unsupported|referer|referrer|service_disabled/.test(text);
}
export function isAuthKeyError(error) {
  const status = getErrorStatus(error);
  return status === 401 || status === 403 || isStrictKeyAuthError(error) || errorText(error).includes('permission_denied');
}
export function isQuotaExhaustedError(error) {
  const status = getErrorStatus(error);
  return status === 429 || /quota|resource_exhausted|rate limit|too many requests|limit: 20|429/.test(errorText(error));
}
export function isKeyRotationEligibleError(error) {
  const status = getErrorStatus(error);
  return isAuthKeyError(error) || isQuotaExhaustedError(error) || status === 400 || status >= 500;
}
export function isKnownInvalidAuthKey(key) {
  return typeof key === 'string' && INVALID_AUTH_KEYS.has(key);
}

function exhaustedMap(model = 'gemini-4-hydrogen', now = Date.now()) {
  const name = model || 'gemini-4-hydrogen';
  let map = EXHAUSTED_BY_MODEL.get(name);
  if (!map) {
    map = new Map();
    EXHAUSTED_BY_MODEL.set(name, map);
  }
  for (const [key, at] of map) if (isPacificCycleExpired(at, '', now)) map.delete(key);
  return map;
}
export function markGeminiKeyQuotaExhausted(key, model = 'gemini-4-hydrogen', now = Date.now()) {
  if (key) exhaustedMap(model, now).set(key, now);
}
export function markGeminiKeyCooldown(key, error, model = '', now = Date.now()) {
  if (!key) return;
  if (isAuthKeyError(error)) {
    INVALID_AUTH_KEYS.add(key);
    AUTH_COOLDOWN.set(key, now + AUTH_COOLDOWN_MS);
  } else {
    if (isQuotaExhaustedError(error)) markGeminiKeyQuotaExhausted(key, model || 'gemini-4-hydrogen', now);
    MODEL_COOLDOWN.set(`${key}::${model}`, now + QUOTA_COOLDOWN_MS);
  }
}
export function clearGeminiKeyFailureState(key, model = '') {
  if (!key) return;
  INVALID_AUTH_KEYS.delete(key);
  AUTH_COOLDOWN.delete(key);
  MODEL_COOLDOWN.delete(`${key}::${model}`);
  EXHAUSTED_BY_MODEL.get(model || 'gemini-4-hydrogen')?.delete(key);
}
export function clearModelQuotaExhausted(model = 'gemini-4-hydrogen') {
  EXHAUSTED_BY_MODEL.delete(model || 'gemini-4-hydrogen');
  for (const key of MODEL_COOLDOWN.keys()) if (key.endsWith(`::${model}`)) MODEL_COOLDOWN.delete(key);
}

export function rotateGeminiKeys(env, model = '', now = Date.now()) {
  const all = getGeminiApiKeys(env);
  if (all.length < 2) return all;
  const healthy = all.filter((key) => {
    const authUntil = AUTH_COOLDOWN.get(key) || 0;
    const modelUntil = MODEL_COOLDOWN.get(`${key}::${model}`) || 0;
    return authUntil <= now && modelUntil <= now;
  });
  const quotaCooled = all.filter((key) => (AUTH_COOLDOWN.get(key) || 0) <= now && (MODEL_COOLDOWN.get(`${key}::${model}`) || 0) > now);
  const authCooled = all.filter((key) => (AUTH_COOLDOWN.get(key) || 0) > now);
  const primary = healthy.length ? healthy : (quotaCooled.length ? quotaCooled : authCooled);
  if (!primary.length) return all;
  const start = rotationCursor % primary.length;
  rotationCursor = (start + 1) % primary.length;
  return [...primary.slice(start), ...primary.slice(0, start), ...(healthy.length ? [...quotaCooled, ...authCooled] : (quotaCooled.length ? authCooled : []))];
}

export function createGeminiClient(apiKey) {
  if (typeof apiKey !== 'string' || !apiKey.trim()) throw new Error(WORKER_NO_KEYS_ERROR_MESSAGE);
  return new GoogleGenAI({ apiKey: apiKey.trim() });
}
export function sanitizeSecretFromErrorMessage(message) {
  if (typeof message !== 'string') return '';
  return message.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_KEY]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{16,}/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/\b(?:GEMINI|GOOGLE)_?[A-Z0-9_]*KEY[A-Z0-9_]*\b/gi, '[REDACTED_ENV]');
}

export function getServerQuotaSnapshot(env, model = 'gemini-4-hydrogen', now = Date.now(), quotaPerKey = DAILY_QUOTA_PER_KEY) {
  const all = getGeminiApiKeys(env);
  const valid = all.filter((key) => !INVALID_AUTH_KEYS.has(key));
  const exhausted = exhaustedMap(model, now);
  const exhaustedKeyCount = valid.filter((key) => exhausted.has(key)).length;
  const validKeyCount = valid.length;
  const healthyKeyCount = Math.max(0, validKeyCount - exhaustedKeyCount);
  const safeQuota = Number.isFinite(Number(quotaPerKey)) && Number(quotaPerKey) > 0 ? Math.floor(Number(quotaPerKey)) : DAILY_QUOTA_PER_KEY;
  const totalCapacity = validKeyCount * safeQuota;
  return {
    validKeyCount,
    configuredKeyCount: all.length,    exhaustedKeyCount,
    healthyKeyCount,
    quotaPerKey: safeQuota,
    totalCapacity,
    maxRemainingFromHealthyKeys: healthyKeyCount * safeQuota,
    cycleDurationMs: QUOTA_CYCLE_MS,
    cycleStartedAt: getPacificCycleStartMs(now),
    nextResetAt: getNextPacificResetMs(now),
    ptDateKey: getPacificDateKey(now)
  };
}
export function getDualServerQuotaSnapshot(env, now = Date.now()) {
  const plusPlus = getServerQuotaSnapshot(env, 'gemini-4-hydrogen', now, DAILY_QUOTA_PER_KEY);
  const plus = getServerQuotaSnapshot(env, 'gemini-3.5-flash-lite', now, PLUS_QUOTA_PER_KEY);
  return { plusPlus, plus };
}

export function isKnownInvalidAuthKey(apiKey) {
  return typeof apiKey === 'string' && INVALID_AUTH_KEYS.has(apiKey);
}

export function isAuthKeyInCooldown(apiKey, now = Date.now()) {
  const authUntil = GLOBAL_AUTH_COOLDOWN.get(apiKey) || 0;
  if (authUntil > now) return true;
  if (authUntil > 0) GLOBAL_AUTH_COOLDOWN.delete(apiKey);
  return false;
}

export function isKeyInCooldown(apiKey, model = '', now = Date.now()) {
  if (isAuthKeyInCooldown(apiKey, now)) return true;

  const modelKey = getCooldownMapKey(apiKey, model);
  const quotaUntil = MODEL_QUOTA_COOLDOWN.get(modelKey) || 0;
  if (quotaUntil > now) return true;
  if (quotaUntil > 0) MODEL_QUOTA_COOLDOWN.delete(modelKey);

  return false;
}

export function rotateGeminiKeys(env, model = '', now = Date.now()) {
  const allKeys = getGeminiApiKeys(env);
  if (allKeys.length <= 1) return allKeys;

  const healthyKeys = allKeys.filter((key) => !isKeyInCooldown(key, model, now));
  const quotaOnlyCooled = allKeys
    .filter((key) => !isAuthKeyInCooldown(key, now) && isKeyInCooldown(key, model, now))
    .sort((a, b) => (MODEL_QUOTA_COOLDOWN.get(getCooldownMapKey(a, model)) || 0) - (MODEL_QUOTA_COOLDOWN.get(getCooldownMapKey(b, model)) || 0));
  const authCooled = allKeys
    .filter((key) => isAuthKeyInCooldown(key, now))
    .sort((a, b) => (GLOBAL_AUTH_COOLDOWN.get(a) || 0) - (GLOBAL_AUTH_COOLDOWN.get(b) || 0));

  const primaryPool = healthyKeys.length > 0 ? healthyKeys : (quotaOnlyCooled.length > 0 ? quotaOnlyCooled : authCooled);
  const start = rotationCursor % primaryPool.length;
  rotationCursor = (start + 1) % primaryPool.length;
  const rotatedPrimary = [...primaryPool.slice(start), ...primaryPool.slice(0, start)];

  const trailingPool = healthyKeys.length > 0
    ? [...quotaOnlyCooled, ...authCooled]
    : (quotaOnlyCooled.length > 0 ? authCooled : []);

  return [...rotatedPrimary, ...trailingPool];
}

export function createGeminiClient(apiKey) {
  return new GoogleGenAI({ apiKey });
}

export function sanitizeSecretFromErrorMessage(message) {
  if (typeof message !== 'string') return '';
  return message
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_KEY]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{16,}/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/\b(?:GEMINI_(?:API_)?KEYS?|API_KEYS?)(?:_\d+|_[A-Z0-9_]+)?\b/g, '[REDACTED_ENV]');
}

function extractUpstreamErrorDetail(error) {
  const status = getErrorStatus(error);
  const raw = error instanceof Error
    ? error.message
    : (typeof error === 'string' ? error : (typeof error?.error?.message === 'string' ? error.error.message : ''));
  let cleanMessage = String(raw || '').trim();
  if (cleanMessage.startsWith('{')) {
    try {
      const parsed = JSON.parse(cleanMessage);
      if (typeof parsed?.error?.message === 'string' && parsed.error.message.trim()) {
        cleanMessage = parsed.error.message.trim();
      }
    } catch {
      // Keep original string if JSON parsing fails.
    }
  }
  return {
    plusPlus: getServerQuotaSnapshot(env, 'gemini-4-hydrogen', now, DAILY_QUOTA_PER_KEY),
    plus: getServerQuotaSnapshot(env, 'gemini-3.5-flash-lite', now, PLUS_QUOTA_PER_KEY)
  };
}
export function isAuthKeyInCooldown(key, now = Date.now()) { return (AUTH_COOLDOWN.get(key) || 0) > now; }
export function isKeyInCooldown(key, model = '', now = Date.now()) {
  return isAuthKeyInCooldown(key, now) || (MODEL_COOLDOWN.get(`${key}::${model}`) || 0) > now;
}

export function getAuthErrorDiagnostic(error) {
  const status = getErrorStatus(error);
  const text = errorText(error);
  const detail = sanitizeSecretFromErrorMessage(error instanceof Error ? error.message : String(error || '')).slice(0, 180);
  let reason = 'AUTH_ERROR';
  let hint = '';
  if (/referer|referrer/.test(text)) { reason = 'HTTP_REFERRER_BLOCKED'; hint = 'تحقق من قيود HTTP Referrer للمفتاح في Google Cloud Console.'; }
  else if (/ip_address|ip address/.test(text)) { reason = 'IP_ADDRESS_BLOCKED'; hint = 'تحقق من قيود IP للمفتاح في Google Cloud Console.'; }
  else if (/service_disabled|has not been used|is disabled/.test(text)) { reason = 'SERVICE_DISABLED'; hint = 'فعّل Generative Language API للمشروع المرتبط بالمفتاح.'; }
  else if (status === 401) { reason = 'UNAUTHENTICATED'; hint = 'تحقق من صلاحية المفتاح.'; }
  else if (status === 403) { reason = 'PERMISSION_DENIED'; hint = 'تحقق من صلاحيات المفتاح.'; }
  return { status, reason, detail, hint };
}
export function buildWorkerInvalidKeysError(error, triedKeys = 1, quotaMeta) {
  const diagnostic = getAuthErrorDiagnostic(error);
  const message = diagnostic.hint ? `${WORKER_INVALID_KEYS_ERROR_MESSAGE} (${diagnostic.hint})` : WORKER_INVALID_KEYS_ERROR_MESSAGE;
  const result = new Error(message);
  result.status = diagnostic.status || 400;
  result.allKeysAuthInvalid = true;
  result.triedKeys = triedKeys;
  result.authDiagnostic = { status: diagnostic.status, reason: diagnostic.reason, detail: diagnostic.detail };
  if (quotaMeta !== undefined) result.quotaMeta = quotaMeta;
  return result;
}

// Personal/user-submitted credentials were removed; headers are ignored, never used or logged.
export function withUserGeminiKey(_request, env) { return env; }
export function isUsingUserGeminiKey() { return false; }

export async function runWithRotatedGeminiKeys(env, taskFn, { model = '', now = Date.now() } = {}) {
  const keys = rotateGeminiKeys(env, model, now);
  if (keys.length === 0) {
    const error = new Error(WORKER_NO_KEYS_ERROR_MESSAGE);
    error.status = 502;
    error.allKeysAuthInvalid = true;
    throw error;
  }
  const pool = keys.filter((key) => !INVALID_AUTH_KEYS.has(key));
  const candidates = pool.length ? pool : keys;
  let lastError;
  let lastNonAuthError = null;
  let authCount = 0;
  for (let index = 0; index < candidates.length; index += 1) {
    const apiKey = candidates[index];
    try {
      const result = await taskFn({ apiKey, keyIndex: index, totalKeys: candidates.length });
      clearGeminiKeyFailureState(apiKey, model);
      return result;
    } catch (error) {
      lastError = error;
      const status = getErrorStatus(error);
      const auth = isAuthKeyError(error);
      if (auth) authCount += 1;
      else lastNonAuthError = error;
      if (isKeyRotationEligibleError(error)) markGeminiKeyCooldown(apiKey, error, model, Date.now());
      const retryable = auth || isQuotaExhaustedError(error) || status === 500 || status === 502 || status === 503 || status === 504;
      if (index < candidates.length - 1 && retryable) continue;
      throw lastNonAuthError || error;
    }
  }
  if (authCount >= candidates.length && !lastNonAuthError) throw buildWorkerInvalidKeysError(lastError, candidates.length);
  throw lastNonAuthError || lastError || new Error(WORKER_INVALID_KEYS_ERROR_MESSAGE);
}
