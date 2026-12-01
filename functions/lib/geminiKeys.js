import { GoogleGenAI } from '@google/genai';
import {
  getNextPacificResetMs,
  getPacificCycleStartMs,
  getPacificDateKey,
  isPacificCycleExpired
} from '../../src/utils/pacificTime.js';

// The application now accepts exactly one server-side Gemini credential.
// Legacy multi-key names, user-supplied headers, and key lists are intentionally ignored.
export const DAILY_QUOTA_PER_KEY = 20;
export const PLUS_QUOTA_PER_KEY = 1000;
export const QUOTA_CYCLE_MS = 24 * 60 * 60 * 1000;
export const WORKER_NO_KEYS_ERROR_MESSAGE = 'لم يتم إعداد اعتماد Gemini في الخادم. أضف GEMINI_API_KEY كسرّ للخادم.';
export const WORKER_INVALID_KEYS_ERROR_MESSAGE = 'تعذر التحقق من اعتماد Gemini المهيأ في الخادم. راجع إعداد GEMINI_API_KEY.';
export const USER_KEY_INVALID_ERROR_MESSAGE = 'تعذر استخدام اعتماد Gemini المهيأ في الخادم.';

const exhaustedByModel = new Map();
const invalidCredentials = new Set();

// Deprecated compatibility constant: there is only one supported server credential.
export const GEMINI_KEY_COUNT = 1;

export function resetKeyRotationForTests() {
  exhaustedByModel.clear();
  invalidCredentials.clear();
}

/** Returns zero or one server credential. No aliases, lists, numbered variables or user headers. */
export function getGeminiApiKeys(env) {
  const source = env && typeof env === 'object'
    ? env
    : (typeof process !== 'undefined' && process.env ? process.env : {});
  const credential = typeof source.GEMINI_API_KEY === 'string' ? source.GEMINI_API_KEY.trim() : '';
  return credential ? [credential] : [];
}

// Kept as a compatibility adapter for existing route handlers; it never splits or searches values.
export function extractKeysFromRawValue(value) {
  return typeof value === 'string' && value.trim() ? [value.trim()] : [];
}

// User-provided credentials are no longer accepted. These no-op exports allow old clients to fail closed.
export function withUserGeminiKey(_request, env) { return env; }
export function isUsingUserGeminiKey() { return false; }

export function createGeminiClient(apiKey) {
  if (typeof apiKey !== 'string' || !apiKey.trim()) {
    const error = new Error(WORKER_NO_KEYS_ERROR_MESSAGE);
    error.status = 502;
    throw error;
  }
  return new GoogleGenAI({ apiKey: apiKey.trim() });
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

function combinedErrorText(error) {
  return [
    error instanceof Error ? error.message : String(error || ''),
    typeof error?.error?.message === 'string' ? error.error.message : '',
    typeof error?.error?.status === 'string' ? error.error.status : ''
  ].filter(Boolean).join(' ').toLowerCase();
}

export function isStrictKeyAuthError(error) {
  const status = getErrorStatus(error);
  const text = combinedErrorText(error);
  return status === 401 || status === 403 || /api[_ ]key|unauthenticated|permission_denied|referer|referrer|service_disabled/.test(text);
}

export function isAuthKeyError(error) {
  return isStrictKeyAuthError(error);
}

export function isQuotaExhaustedError(error) {
  const status = getErrorStatus(error);
  const text = combinedErrorText(error);
  return status === 429 || /quota|resource_exhausted|rate limit|too many requests|429/.test(text);
}

export function isKeyRotationEligibleError(error) {
  // Compatibility only: no rotation occurs. Callers may use this to classify transient failures.
  const status = getErrorStatus(error);
  return status === 400 || status === 401 || status === 403 || status === 429 || status >= 500
    || isAuthKeyError(error) || isQuotaExhaustedError(error);
}

export function isKnownInvalidAuthKey(apiKey) {
  return typeof apiKey === 'string' && invalidCredentials.has(apiKey);
}

export function markGeminiKeyCooldown(apiKey, error, model = '', now = Date.now()) {
  if (typeof apiKey !== 'string' || !apiKey) return;
  if (isAuthKeyError(error)) invalidCredentials.add(apiKey);
  if (isQuotaExhaustedError(error)) {
    let modelMap = exhaustedByModel.get(model || 'default');
    if (!modelMap) {
      modelMap = new Map();
      exhaustedByModel.set(model || 'default', modelMap);
    }
    if (!modelMap.has(apiKey)) modelMap.set(apiKey, now);
  }
}

export function markGeminiKeyQuotaExhausted(apiKey, model = 'default', now = Date.now()) {
  markGeminiKeyCooldown(apiKey, { status: 429 }, model, now);
}

export function clearGeminiKeyFailureState(apiKey, model = '') {
  invalidCredentials.delete(apiKey);
  exhaustedByModel.get(model || 'default')?.delete(apiKey);
}

export function clearModelQuotaExhausted(model = 'default') {
  exhaustedByModel.delete(model || 'default');
}

export function getServerQuotaSnapshot(env, model = 'default', now = Date.now(), quotaPerKey = DAILY_QUOTA_PER_KEY) {
  const keys = getGeminiApiKeys(env);
  const modelMap = exhaustedByModel.get(model || 'default') || new Map();
  for (const [key, exhaustedAt] of modelMap) {
    if (isPacificCycleExpired(exhaustedAt, '', now)) modelMap.delete(key);
  }
  const validKeys = keys.filter((key) => !invalidCredentials.has(key));
  const exhaustedKeyCount = validKeys.filter((key) => modelMap.has(key)).length;
  const safeQuota = Number.isFinite(Number(quotaPerKey)) && Number(quotaPerKey) > 0
    ? Math.floor(Number(quotaPerKey))
    : DAILY_QUOTA_PER_KEY;
  const validKeyCount = validKeys.length;
  const healthyKeyCount = Math.max(0, validKeyCount - exhaustedKeyCount);
  const totalCapacity = validKeyCount * safeQuota;
  const maxRemainingFromHealthyKeys = healthyKeyCount * safeQuota;
  return {
    validKeyCount,
    configuredKeyCount: keys.length,
    exhaustedKeyCount,
    healthyKeyCount,
    quotaPerKey: safeQuota,
    totalCapacity,
    maxRemainingFromHealthyKeys,
    cycleDurationMs: QUOTA_CYCLE_MS,
    cycleStartedAt: getPacificCycleStartMs(now),
    nextResetAt: getNextPacificResetMs(now),
    ptDateKey: getPacificDateKey(now)
  };
}

export function getDualServerQuotaSnapshot(env, now = Date.now()) {
  return {
    plusPlus: getServerQuotaSnapshot(env, 'gemini-4-hydrogen', now, DAILY_QUOTA_PER_KEY),
    plus: getServerQuotaSnapshot(env, 'gemini-3.5-flash-lite', now, PLUS_QUOTA_PER_KEY)
  };
}

// Compatibility only; the returned list can contain at most the single configured server credential.
export function rotateGeminiKeys(env) {
  return getGeminiApiKeys(env);
}

export function sanitizeSecretFromErrorMessage(message) {
  if (typeof message !== 'string') return '';
  return message
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_KEY]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{16,}/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/\b(?:GEMINI|GOOGLE)_[A-Z0-9_]*KEY[A-Z0-9_]*\b/gi, '[REDACTED_ENV]');
}

export function getAuthErrorDiagnostic(error) {
  const status = getErrorStatus(error);
  const detail = sanitizeSecretFromErrorMessage(error instanceof Error ? error.message : String(error || '')).slice(0, 180);
  const text = combinedErrorText(error);
  const reason = text.includes('referer') || text.includes('referrer')
    ? 'HTTP_REFERRER_BLOCKED'
    : (text.includes('service_disabled') ? 'SERVICE_DISABLED' : (status === 403 ? 'PERMISSION_DENIED' : (status === 401 ? 'UNAUTHENTICATED' : 'AUTH_ERROR')));
  return { status, reason, detail, hint: detail ? `تفاصيل Google${status ? ` (${status})` : ''}: ${detail}` : '' };
}

export function buildWorkerInvalidKeysError(error, triedKeys = 1, quotaMeta) {
  const diagnostic = getAuthErrorDiagnostic(error);
  const result = new Error(diagnostic.hint
    ? `${WORKER_INVALID_KEYS_ERROR_MESSAGE} (${diagnostic.hint})`
    : WORKER_INVALID_KEYS_ERROR_MESSAGE);
  result.status = getErrorStatus(error) || 502;
  result.allKeysAuthInvalid = true;
  result.triedKeys = triedKeys;
  result.authDiagnostic = { status: diagnostic.status, reason: diagnostic.reason, detail: diagnostic.detail };
  if (quotaMeta !== undefined) result.quotaMeta = quotaMeta;
  return result;
}

/** Legacy name retained temporarily for route compatibility; invokes the one configured credential once. */
export async function runWithRotatedGeminiKeys(env, taskFn, { model = '' } = {}) {
  const [apiKey] = getGeminiApiKeys(env);
  if (!apiKey) {
    const error = new Error(WORKER_NO_KEYS_ERROR_MESSAGE);
    error.status = 502;
    error.allKeysAuthInvalid = true;
    throw error;
  }
  try {
    const result = await taskFn({ apiKey, keyIndex: 0, totalKeys: 1, model });
    clearGeminiKeyFailureState(apiKey, model);
    return result;
  } catch (error) {
    markGeminiKeyCooldown(apiKey, error, model);
    if (isAuthKeyError(error)) throw buildWorkerInvalidKeysError(error, 1, error?.quotaMeta);
    throw error;
  }
}
