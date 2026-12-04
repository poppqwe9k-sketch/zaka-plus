import { GoogleGenAI } from '@google/genai';
import {
  getNextPacificResetMs,
  getPacificCycleStartMs,
  getPacificDateKey,
  isPacificCycleExpired
} from '../../src/utils/pacificTime.js';

export const GEMINI_KEY_COUNT = 19;
export const CUSTOM_GEMINI_KEY_COUNT = 10;
export const DAILY_QUOTA_PER_KEY = 20;
export const PLUS_QUOTA_PER_KEY = 1000;
export const QUOTA_CYCLE_MS = 24 * 60 * 60 * 1000;
export const WORKER_NO_KEYS_ERROR_MESSAGE = 'لا توجد مفاتيح API صالحة مهيأة في إعدادات الـ Worker حالياً. يرجى مراجعة مفاتيح API في أسرار الـ Worker.';
export const WORKER_INVALID_KEYS_ERROR_MESSAGE = 'مفاتيح API في إعدادات الـ Worker غير صالحة أو تحتاج مراجعة. تأكد من صحة المفاتيح وعدم انتهاء صلاحيتها أو تقييدها.';
const QUOTA_COOLDOWN_MS = 15 * 1000;
const AUTH_COOLDOWN_MS = 10 * 60 * 1000;
const GOOGLE_API_KEY_PATTERN = /^AIza[0-9A-Za-z_-]{20,}$/;
export const OPENROUTER_KEY_PATTERN = /^sk-or-(?:v1-)?[0-9A-Za-z_-]{16,}$/i;
const PLACEHOLDER_KEYS = new Set([
  'replace-with-your-private-key',
  'your_api_key',
  'your-api-key',
  'api_key',
  'apikey',
  'placeholder',
  'changeme',
  'change_me',
  'null',
  'undefined',
  'none',
  'nil',
  'bearer',
  'x-goog-api-key'
]);

const MODEL_QUOTA_COOLDOWN = new Map();
const GLOBAL_AUTH_COOLDOWN = new Map();
const INVALID_AUTH_KEYS = new Set();
const QUOTA_EXHAUSTED_KEYS_BY_MODEL = new Map();
const LAST_SUCCESSFUL_KEY_BY_MODEL = new Map();
let lastSuccessfulGlobalKey = '';
const OPENROUTER_COOLDOWN = new Map();
let lastSuccessfulOpenRouterKey = '';

export function resetKeyRotationForTests() {
  MODEL_QUOTA_COOLDOWN.clear();
  GLOBAL_AUTH_COOLDOWN.clear();
  INVALID_AUTH_KEYS.clear();
  QUOTA_EXHAUSTED_KEYS_BY_MODEL.clear();
  LAST_SUCCESSFUL_KEY_BY_MODEL.clear();
  lastSuccessfulGlobalKey = '';
  OPENROUTER_COOLDOWN.clear();
  lastSuccessfulOpenRouterKey = '';
}

function getCooldownMapKey(apiKey, model = '') {
  return model ? `${apiKey}::${model}` : apiKey;
}

function normalizeRawKey(raw) {
  if (typeof raw !== 'string') return '';
  let cleaned = raw.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  for (let pass = 0; pass < 3; pass += 1) {
    cleaned = cleaned
      .replace(/^(?:\\["']|["'`])+/, '')
      .replace(/(?:\\["']|["'`])+$/, '')
      .trim();
  }
  const envAssignMatch = cleaned.match(/^[A-Za-z0-9_.-]+\s*=\s*(.+)$/);
  if (envAssignMatch) {
    cleaned = envAssignMatch[1].trim();
    for (let pass = 0; pass < 3; pass += 1) {
      cleaned = cleaned
        .replace(/^(?:\\["']|["'`])+/, '')
        .replace(/(?:\\["']|["'`])+$/, '')
        .trim();
    }
  }
  cleaned = cleaned
    .replace(/^(?:bearer|x-goog-api-key)\s*:?\s+/i, '')
    .trim();
  for (let pass = 0; pass < 2; pass += 1) {
    cleaned = cleaned
      .replace(/^(?:\\["']|["'`])+/, '')
      .replace(/(?:\\["']|["'`])+$/, '')
      .trim();
  }
  if (!cleaned || /\s/.test(cleaned)) return '';
  const lower = cleaned.toLowerCase();
  if (PLACEHOLDER_KEYS.has(lower)) return '';
  if (lower.startsWith('replace-with') || lower.startsWith('your_api_key') || lower.startsWith('your-api-key')) {
    return '';
  }
  return cleaned;
}

export function extractKeysFromRawValue(raw) {
  if (Array.isArray(raw)) {
    return raw.flatMap((entry) => extractKeysFromRawValue(entry));
  }
  if (typeof raw !== 'string') return [];
  const trimmed = raw.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.flatMap((entry) => extractKeysFromRawValue(entry));
      }
    } catch {
      // Fall through to delimiter splitting.
    }
  }

  const strippedBrackets = trimmed.replace(/^\[+|\]+$/g, '').trim();
  if (!strippedBrackets) return [];

  const lineOrCommaParts = strippedBrackets
    .split(/[,\n;\r|]+/)
    .map((part) => part.trim())
    .filter(Boolean);

  const results = [];
  for (const part of lineOrCommaParts) {
    const direct = normalizeRawKey(part);
    if (direct) {
      results.push(direct);
      continue;
    }
    const withoutPrefix = part
      .replace(/^["'`]+|["'`]+$/g, '')
      .replace(/^(?:bearer|x-goog-api-key)\s*:?\s+/i, '')
      .trim();
    const spaceTokens = withoutPrefix.split(/\s+/).filter(Boolean);
    for (const token of spaceTokens) {
      const normalized = normalizeRawKey(token);
      if (normalized) results.push(normalized);
    }
  }
  return results;
}

// "My own Gemini key": a user can send their key in this header; it is used for that request only
// (instead of the app's shared keys) and is never stored or logged on the server.
export const USER_GEMINI_KEY_HEADER = 'x-user-gemini-key';
export const USER_GEMINI_KEY_ENV_FIELD = '__ZAKA_USER_GEMINI_KEY';
export const USER_KEY_INVALID_ERROR_MESSAGE = 'مفتاح Gemini الخاص بك غير صالح أو انتهت صلاحيته أو نفدت حصته. راجعه من الإعدادات أو احذفه لاستخدام مفاتيح التطبيق.';
const USER_KEY_PATTERN = /^AIza[0-9A-Za-z_-]{30,}$/;

export function getUserGeminiKeyFromRequest(request) {
  const raw = request?.headers?.get?.(USER_GEMINI_KEY_HEADER) || '';
  const key = String(raw).trim();
  return USER_KEY_PATTERN.test(key) ? key : '';
}

/** Returns an env that uses only the user's key, or the original env when no valid key was sent. */
export function withUserGeminiKey(request, env) {
  const key = getUserGeminiKeyFromRequest(request);
  if (!key) return env;
  const base = env && typeof env === 'object' ? env : {};
  return Object.assign(Object.create(base), { [USER_GEMINI_KEY_ENV_FIELD]: key });
}

export function isUsingUserGeminiKey(env) {
  return Boolean(env && typeof env === 'object' && env[USER_GEMINI_KEY_ENV_FIELD]);
}

export function getGeminiApiKeys(env) {
  if (isUsingUserGeminiKey(env)) {
    return [env[USER_GEMINI_KEY_ENV_FIELD]];
  }
  const hasExplicitEnv = env !== undefined && env !== null;
  const source = hasExplicitEnv && typeof env === 'object'
    ? env
    : (typeof process !== 'undefined' && process.env ? process.env : {});

  const envFallback = !hasExplicitEnv && typeof process !== 'undefined' && process.env ? process.env : {};

  const primaryApiKey = source.GEMINI_API_KEY ?? envFallback.GEMINI_API_KEY;

  // Ordered priority rotation keys requested: GEMINI_API_KEY, then CUSTOM_GEMINI_KEY_1..10.
  const customKeyValues = [
    source.CUSTOM_GEMINI_KEY_1 ?? envFallback.CUSTOM_GEMINI_KEY_1,
    source.CUSTOM_GEMINI_KEY_2 ?? envFallback.CUSTOM_GEMINI_KEY_2,
    source.CUSTOM_GEMINI_KEY_3 ?? envFallback.CUSTOM_GEMINI_KEY_3,
    source.CUSTOM_GEMINI_KEY_4 ?? envFallback.CUSTOM_GEMINI_KEY_4,
    source.CUSTOM_GEMINI_KEY_5 ?? envFallback.CUSTOM_GEMINI_KEY_5,
    source.CUSTOM_GEMINI_KEY_6 ?? envFallback.CUSTOM_GEMINI_KEY_6,
    source.CUSTOM_GEMINI_KEY_7 ?? envFallback.CUSTOM_GEMINI_KEY_7,
    source.CUSTOM_GEMINI_KEY_8 ?? envFallback.CUSTOM_GEMINI_KEY_8,
    source.CUSTOM_GEMINI_KEY_9 ?? envFallback.CUSTOM_GEMINI_KEY_9,
    source.CUSTOM_GEMINI_KEY_10 ?? envFallback.CUSTOM_GEMINI_KEY_10
  ].filter(Boolean);

  // Explicit static property reads (no dynamic 'GEMINI_KEY_' + i indexing)
  // so every bundler and server runtime resolves all keys reliably.
  const legacyPrimaryValues = [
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
    source.GEMINI_API_KEYS ?? envFallback.GEMINI_API_KEYS
  ].filter(Boolean);

  const secondaryCandidateValues = [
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

  const prioritizePrimaryAndCustom = customKeyValues.length > 0 || legacyPrimaryValues.length === 0;
  const rawCandidateValues = prioritizePrimaryAndCustom
    ? [primaryApiKey, ...customKeyValues, ...legacyPrimaryValues, ...secondaryCandidateValues].filter(Boolean)
    : [...legacyPrimaryValues, primaryApiKey, ...secondaryCandidateValues].filter(Boolean);

  const modeCandidates = extractKeysFromRawValue(source.GEMINI_MODE ?? envFallback.GEMINI_MODE)
    .filter((k) => GOOGLE_API_KEY_PATTERN.test(k));

  // Also capture any extra CUSTOM_GEMINI_KEY*, GEMINI_*KEY*, GOOGLE_*KEY*, or API_KEY* secrets
  const extraNamedValues = [];
  for (const obj of [source, envFallback]) {
    if (!obj || typeof obj !== 'object') continue;
    for (const [envName, envVal] of Object.entries(obj)) {
      if (envName === 'GEMINI_KEYS' || envName === 'GEMINI_API_KEYS' || envName === 'API_KEYS') continue;
      if (/FIREBASE|MAPS|CLOUD|STRIPE|OAUTH|VITE_/i.test(envName)) continue;
      if (/^(?:CUSTOM_GEMINI|GEMINI|GOOGLE|API)_.*(?:COUNT|INDEX|MODE|MODEL|ENABLED|URL|ENDPOINT|LIMIT|TIMEOUT|HOST|DOMAIN|PROJECT|ID)$/i.test(envName)) continue;
      if (
        !/^(?:CUSTOM_GEMINI_KEY|(?:GEMINI|GOOGLE)_.*KEY)/i.test(envName)
        && !/^GEMINI_?\d+$/i.test(envName)
        && !/^API_KEYS?(?:_\d+|_[A-Z0-9_]+)?$/i.test(envName)
      ) continue;
      if (typeof envVal === 'string' && envVal.trim()) {
        extraNamedValues.push(envVal);
      }
    }
  }

  const keys = [];
  const seen = new Set();

  for (const rawVal of [...rawCandidateValues, ...modeCandidates, ...extraNamedValues]) {
    const extracted = extractKeysFromRawValue(rawVal);
    for (const cleanKey of extracted) {
      if (!cleanKey || seen.has(cleanKey)) continue;
      if (OPENROUTER_KEY_PATTERN.test(cleanKey)) continue;
      seen.add(cleanKey);
      keys.push(cleanKey);
    }
  }

  // Prioritize valid-format Google AIza... keys first, while keeping any other configured keys as fallback.
  const googleKeys = keys.filter((key) => GOOGLE_API_KEY_PATTERN.test(key));
  const otherKeys = keys.filter((key) => !GOOGLE_API_KEY_PATTERN.test(key));
  return googleKeys.length > 0 ? [...googleKeys, ...otherKeys] : keys;
}

export function getOpenRouterApiKeys(env) {
  const hasExplicitEnv = env !== undefined && env !== null;
  const source = hasExplicitEnv && typeof env === 'object'
    ? env
    : (typeof process !== 'undefined' && process.env ? process.env : {});
  const envFallback = !hasExplicitEnv && typeof process !== 'undefined' && process.env ? process.env : {};

  const explicitOpenRouterValues = [
    source.OPENROUTER_API_KEY ?? envFallback.OPENROUTER_API_KEY,
    source.OPENROUTER_API_KEYS ?? envFallback.OPENROUTER_API_KEYS,
    source.OPENROUTER_KEY ?? envFallback.OPENROUTER_KEY,
    source.OPENROUTER_KEYS ?? envFallback.OPENROUTER_KEYS,
    source.OPENROUTER_KEY_1 ?? envFallback.OPENROUTER_KEY_1,
    source.OPENROUTER_KEY_2 ?? envFallback.OPENROUTER_KEY_2,
    source.OPENROUTER_KEY_3 ?? envFallback.OPENROUTER_KEY_3,
    source.OPENROUTER_KEY_4 ?? envFallback.OPENROUTER_KEY_4,
    source.OPENROUTER_KEY_5 ?? envFallback.OPENROUTER_KEY_5,
    source.OPENROUTER_KEY_6 ?? envFallback.OPENROUTER_KEY_6,
    source.OPENROUTER_KEY_7 ?? envFallback.OPENROUTER_KEY_7,
    source.OPENROUTER_KEY_8 ?? envFallback.OPENROUTER_KEY_8,
    source.OPENROUTER_KEY_9 ?? envFallback.OPENROUTER_KEY_9,
    source.OPENROUTER_KEY_10 ?? envFallback.OPENROUTER_KEY_10,
    source.OPENROUTER_API_KEY_1 ?? envFallback.OPENROUTER_API_KEY_1,
    source.OPENROUTER_API_KEY_2 ?? envFallback.OPENROUTER_API_KEY_2,
    source.OPENROUTER_API_KEY_3 ?? envFallback.OPENROUTER_API_KEY_3,
    source.OPENROUTER_API_KEY_4 ?? envFallback.OPENROUTER_API_KEY_4,
    source.OPENROUTER_API_KEY_5 ?? envFallback.OPENROUTER_API_KEY_5,
    source.OPENROUTER_API_KEY_6 ?? envFallback.OPENROUTER_API_KEY_6,
    source.OPENROUTER_API_KEY_7 ?? envFallback.OPENROUTER_API_KEY_7,
    source.OPENROUTER_API_KEY_8 ?? envFallback.OPENROUTER_API_KEY_8,
    source.OPENROUTER_API_KEY_9 ?? envFallback.OPENROUTER_API_KEY_9,
    source.OPENROUTER_API_KEY_10 ?? envFallback.OPENROUTER_API_KEY_10,
    source.DEEPSEEK_API_KEY ?? envFallback.DEEPSEEK_API_KEY,
    source.DEEPSEEK_API_KEYS ?? envFallback.DEEPSEEK_API_KEYS,
    source.DEEPSEEK_KEY ?? envFallback.DEEPSEEK_KEY,
    source.DEEPSEEK_KEYS ?? envFallback.DEEPSEEK_KEYS,
    source.DEEPSEEK_KEY_1 ?? envFallback.DEEPSEEK_KEY_1,
    source.DEEPSEEK_KEY_2 ?? envFallback.DEEPSEEK_KEY_2,
    source.DEEPSEEK_KEY_3 ?? envFallback.DEEPSEEK_KEY_3,
    source.DEEPSEEK_KEY_4 ?? envFallback.DEEPSEEK_KEY_4,
    source.DEEPSEEK_KEY_5 ?? envFallback.DEEPSEEK_KEY_5
  ].filter(Boolean);

  for (const obj of [source, envFallback]) {
    if (!obj || typeof obj !== 'object') continue;
    for (const [envName, envVal] of Object.entries(obj)) {
      if (!/^(?:OPENROUTER|DEEPSEEK)_.*KEYS?(?:_\d+)?$/i.test(envName)) continue;
      if (typeof envVal === 'string' && envVal.trim()) {
        explicitOpenRouterValues.push(envVal);
      }
    }
  }

  const sharedOpenRouterCandidates = [
    source.API_KEYS ?? envFallback.API_KEYS,
    source.API_KEY ?? envFallback.API_KEY,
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
    source.API_KEY_19 ?? envFallback.API_KEY_19,
    source.CUSTOM_GEMINI_KEY_1 ?? envFallback.CUSTOM_GEMINI_KEY_1,
    source.CUSTOM_GEMINI_KEY_2 ?? envFallback.CUSTOM_GEMINI_KEY_2,
    source.CUSTOM_GEMINI_KEY_3 ?? envFallback.CUSTOM_GEMINI_KEY_3,
    source.CUSTOM_GEMINI_KEY_4 ?? envFallback.CUSTOM_GEMINI_KEY_4,
    source.CUSTOM_GEMINI_KEY_5 ?? envFallback.CUSTOM_GEMINI_KEY_5,
    source.CUSTOM_GEMINI_KEY_6 ?? envFallback.CUSTOM_GEMINI_KEY_6,
    source.CUSTOM_GEMINI_KEY_7 ?? envFallback.CUSTOM_GEMINI_KEY_7,
    source.CUSTOM_GEMINI_KEY_8 ?? envFallback.CUSTOM_GEMINI_KEY_8,
    source.CUSTOM_GEMINI_KEY_9 ?? envFallback.CUSTOM_GEMINI_KEY_9,
    source.CUSTOM_GEMINI_KEY_10 ?? envFallback.CUSTOM_GEMINI_KEY_10,
    source.GEMINI_KEYS ?? envFallback.GEMINI_KEYS
  ].filter(Boolean);

  const seen = new Set();
  const keys = [];
  for (const rawVal of explicitOpenRouterValues) {
    for (const cleanKey of extractKeysFromRawValue(rawVal)) {
      if (!cleanKey || seen.has(cleanKey)) continue;
      seen.add(cleanKey);
      keys.push(cleanKey);
    }
  }
  for (const rawVal of sharedOpenRouterCandidates) {
    for (const cleanKey of extractKeysFromRawValue(rawVal)) {
      if (!cleanKey || seen.has(cleanKey)) continue;
      if (!OPENROUTER_KEY_PATTERN.test(cleanKey)) continue;
      seen.add(cleanKey);
      keys.push(cleanKey);
    }
  }
  return keys;
}

export function rememberSuccessfulOpenRouterKey(apiKey) {
  if (typeof apiKey !== 'string' || !apiKey) return;
  OPENROUTER_COOLDOWN.delete(apiKey);
  lastSuccessfulOpenRouterKey = apiKey;
}

export function markOpenRouterKeyCooldown(apiKey, status = 429, now = Date.now()) {
  if (typeof apiKey !== 'string' || !apiKey) return;
  if (lastSuccessfulOpenRouterKey === apiKey) {
    lastSuccessfulOpenRouterKey = '';
  }
  const duration = status === 401 || status === 403 ? AUTH_COOLDOWN_MS : QUOTA_COOLDOWN_MS;
  OPENROUTER_COOLDOWN.set(apiKey, now + duration);
}

export function rotateOpenRouterKeys(env, now = Date.now()) {
  const allKeys = getOpenRouterApiKeys(env);
  if (allKeys.length <= 1) return allKeys;
  const healthy = [];
  const cooled = [];
  for (const key of allKeys) {
    const until = OPENROUTER_COOLDOWN.get(key) || 0;
    if (until > now) {
      cooled.push({ key, until });
    } else {
      if (until > 0) OPENROUTER_COOLDOWN.delete(key);
      healthy.push(key);
    }
  }
  cooled.sort((a, b) => a.until - b.until);
  let orderedHealthy = healthy;
  if (lastSuccessfulOpenRouterKey && healthy.includes(lastSuccessfulOpenRouterKey)) {
    orderedHealthy = [
      lastSuccessfulOpenRouterKey,
      ...healthy.filter((k) => k !== lastSuccessfulOpenRouterKey)
    ];
  }
  return [...orderedHealthy, ...cooled.map((entry) => entry.key)];
}

export function getErrorStatus(error) {
  if (typeof error?.status === 'number' && error.status > 0) return error.status;
  if (typeof error?.statusCode === 'number' && error.statusCode > 0) return error.statusCode;
  if (typeof error?.code === 'number' && error.code > 0) return error.code;
  if (typeof error?.error?.code === 'number' && error.error.code > 0) return error.error.code;
  if (typeof error?.cause?.status === 'number' && error.cause.status > 0) return error.cause.status;
  if (typeof error?.message === 'string') {
    const trimmed = error.message.trim();
    const jsonStart = trimmed.indexOf('{');
    if (jsonStart >= 0) {
      try {
        const parsed = JSON.parse(trimmed.slice(jsonStart));
        if (typeof parsed?.error?.code === 'number' && parsed.error.code > 0) {
          return parsed.error.code;
        }
      } catch {
        // Ignore JSON parse failure.
      }
    }
    const statusMatch = trimmed.match(/(?:\bgot status:\s*|\[|\bHTTP\s+)(400|401|403|404|429|500|502|503|504)\b/i);
    if (statusMatch) {
      return Number(statusMatch[1]);
    }
  }
  return 0;
}

function getCombinedErrorText(error) {
  const parts = [
    error instanceof Error ? error.message : String(error || ''),
    typeof error?.error?.message === 'string' ? error.error.message : '',
    typeof error?.error?.status === 'string' ? error.error.status : '',
    Array.isArray(error?.error?.details) ? JSON.stringify(error.error.details) : ''
  ];
  return parts.filter(Boolean).join(' ').toLowerCase();
}

export function isStrictKeyAuthError(error) {
  const status = getErrorStatus(error);
  if (status === 401) return true;
  const msg = getCombinedErrorText(error);
  const hasStrictPattern = (
    msg.includes('api_key_invalid')
    || msg.includes('api key not valid')
    || msg.includes('api key invalid')
    || msg.includes('invalid api key')
    || msg.includes('api key expired')
    || msg.includes('key_invalid')
    || msg.includes('access_token_type_unsupported')
    || msg.includes('unauthenticated')
    || msg.includes('api_key_http_referrer_blocked')
    || msg.includes('referer')
    || msg.includes('referrer')
    || msg.includes('api_key_ip_address_blocked')
    || msg.includes('api_key_service_blocked')
    || msg.includes('service_disabled')
    || msg.includes('has not been used in project')
  );
  if (hasStrictPattern) return true;
  return status === 400 && (msg.includes('api key') || msg.includes('api_key'));
}

export function isAuthKeyError(error) {
  const status = getErrorStatus(error);
  if (status === 401 || status === 403) return true;
  if (isStrictKeyAuthError(error)) return true;
  const msg = getCombinedErrorText(error);
  return msg.includes('permission_denied');
}

export function isQuotaExhaustedError(error) {
  const status = getErrorStatus(error);
  if (status === 429) return true;
  const msg = getCombinedErrorText(error);
  return (
    msg.includes('quota')
    || msg.includes('resource_exhausted')
    || msg.includes('resource has been exhausted')
    || msg.includes('rate limit')
    || msg.includes('too many requests')
    || msg.includes('exceeded')
    || msg.includes('limit: 20')
    || /\b429\b/.test(msg)
  );
}

export function isKeyRotationEligibleError(error) {
  const status = getErrorStatus(error);
  return (
    status === 400
    || status === 401
    || status === 403
    || status === 429
    || isAuthKeyError(error)
    || isQuotaExhaustedError(error)
  );
}

function getModelExhaustedMap(model = 'gemini-4-hydrogen', now = Date.now()) {
  const targetModel = model || 'gemini-4-hydrogen';
  let map = QUOTA_EXHAUSTED_KEYS_BY_MODEL.get(targetModel);
  if (!map) {
    map = new Map();
    QUOTA_EXHAUSTED_KEYS_BY_MODEL.set(targetModel, map);
  }
  for (const [key, exhaustedAt] of map.entries()) {
    if (isPacificCycleExpired(exhaustedAt, '', now)) {
      map.delete(key);
    }
  }
  return map;
}

export function markGeminiKeyQuotaExhausted(apiKey, model = 'gemini-4-hydrogen', now = Date.now()) {
  if (typeof apiKey !== 'string' || !apiKey) return;
  const map = getModelExhaustedMap(model, now);
  if (!map.has(apiKey)) {
    map.set(apiKey, now);
  }
}

export function rememberSuccessfulGeminiKey(apiKey, model = '') {
  if (typeof apiKey !== 'string' || !apiKey) return;
  clearGeminiKeyFailureState(apiKey, model);
  lastSuccessfulGlobalKey = apiKey;
  if (model) {
    LAST_SUCCESSFUL_KEY_BY_MODEL.set(model, apiKey);
  }
}

export function getLastSuccessfulGeminiKey(model = '') {
  if (model && LAST_SUCCESSFUL_KEY_BY_MODEL.has(model)) {
    return LAST_SUCCESSFUL_KEY_BY_MODEL.get(model) || '';
  }
  return lastSuccessfulGlobalKey || '';
}

export function clearGeminiKeyFailureState(apiKey, model = 'gemini-4-hydrogen') {
  if (typeof apiKey !== 'string' || !apiKey) return;
  INVALID_AUTH_KEYS.delete(apiKey);
  GLOBAL_AUTH_COOLDOWN.delete(apiKey);
  MODEL_QUOTA_COOLDOWN.delete(getCooldownMapKey(apiKey, model));
  const map = QUOTA_EXHAUSTED_KEYS_BY_MODEL.get(model || 'gemini-4-hydrogen');
  if (map) map.delete(apiKey);
}

export function clearModelShortCooldown(model = 'gemini-4-hydrogen') {
  const targetModel = model || 'gemini-4-hydrogen';
  const suffix = `::${targetModel}`;
  for (const key of MODEL_QUOTA_COOLDOWN.keys()) {
    if (key.endsWith(suffix)) {
      MODEL_QUOTA_COOLDOWN.delete(key);
    }
  }
}

export function clearPreferredKeyOnFailure(apiKey, model = '') {
  if (typeof apiKey !== 'string' || !apiKey) return;
  if (lastSuccessfulGlobalKey === apiKey) {
    lastSuccessfulGlobalKey = '';
  }
  if (model) {
    if (LAST_SUCCESSFUL_KEY_BY_MODEL.get(model) === apiKey) {
      LAST_SUCCESSFUL_KEY_BY_MODEL.delete(model);
    }
  } else {
    for (const [mKey, remembered] of LAST_SUCCESSFUL_KEY_BY_MODEL.entries()) {
      if (remembered === apiKey) {
        LAST_SUCCESSFUL_KEY_BY_MODEL.delete(mKey);
      }
    }
  }
}

export function markGeminiKeyCooldown(apiKey, error, model = '', now = Date.now()) {
  if (typeof apiKey !== 'string' || !apiKey) return;
  clearPreferredKeyOnFailure(apiKey, model);

  // Only globally quarantine keys with strict key/auth/restriction errors.
  // Model-specific or feature-specific 403s stay scoped to that model cooldown so
  // healthy keys remain available for all other models and quota reporting.
  if (isStrictKeyAuthError(error)) {
    INVALID_AUTH_KEYS.add(apiKey);
    GLOBAL_AUTH_COOLDOWN.set(apiKey, now + AUTH_COOLDOWN_MS);
    for (const [mKey, remembered] of LAST_SUCCESSFUL_KEY_BY_MODEL.entries()) {
      if (remembered === apiKey) {
        LAST_SUCCESSFUL_KEY_BY_MODEL.delete(mKey);
      }
    }
    return;
  }

  if (isAuthKeyError(error)) {
    const key = getCooldownMapKey(apiKey, model);
    MODEL_QUOTA_COOLDOWN.set(key, now + QUOTA_COOLDOWN_MS);
    return;
  }

  if (isQuotaExhaustedError(error)) {
    markGeminiKeyQuotaExhausted(apiKey, model || 'gemini-4-hydrogen', now);
  }
  const key = getCooldownMapKey(apiKey, model);
  MODEL_QUOTA_COOLDOWN.set(key, now + QUOTA_COOLDOWN_MS);
}

export function getServerQuotaSnapshot(
  env,
  model = 'gemini-4-hydrogen',
  now = Date.now(),
  quotaPerKey = DAILY_QUOTA_PER_KEY
) {
  const safeQuotaPerKey = typeof quotaPerKey === 'number' && Number.isFinite(quotaPerKey) && quotaPerKey > 0
    ? Math.floor(quotaPerKey)
    : DAILY_QUOTA_PER_KEY;
  const allKeys = getGeminiApiKeys(env);
  const validKeys = allKeys.filter((key) => !INVALID_AUTH_KEYS.has(key));
  const exhaustedMap = getModelExhaustedMap(model, now);
  const exhaustedKeyCount = validKeys.filter((key) => exhaustedMap.has(key)).length;
  const validKeyCount = validKeys.length;
  const healthyKeyCount = Math.max(0, validKeyCount - exhaustedKeyCount);
  const totalCapacity = validKeyCount * safeQuotaPerKey;
  const maxRemainingFromHealthyKeys = healthyKeyCount * safeQuotaPerKey;

  return {
    validKeyCount,
    configuredKeyCount: allKeys.length,
    exhaustedKeyCount,
    healthyKeyCount,
    quotaPerKey: safeQuotaPerKey,
    totalCapacity,
    maxRemainingFromHealthyKeys,
    cycleDurationMs: QUOTA_CYCLE_MS,
    cycleStartedAt: getPacificCycleStartMs(now),
    nextResetAt: getNextPacificResetMs(now),
    ptDateKey: getPacificDateKey(now)
  };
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

  const preferredKey = (model && LAST_SUCCESSFUL_KEY_BY_MODEL.get(model)) || lastSuccessfulGlobalKey;
  let orderedHealthy = healthyKeys;
  if (preferredKey && healthyKeys.includes(preferredKey)) {
    orderedHealthy = [preferredKey, ...healthyKeys.filter((key) => key !== preferredKey)];
  }

  if (orderedHealthy.length > 0) {
    return [...orderedHealthy, ...quotaOnlyCooled, ...authCooled];
  }
  if (quotaOnlyCooled.length > 0) {
    return [...quotaOnlyCooled, ...authCooled];
  }
  return authCooled;
}

export function createGeminiClient(apiKey, { apiVersion } = {}) {
  return new GoogleGenAI({
    apiKey,
    ...(apiVersion ? { apiVersion } : {}),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });
}

export function sanitizeSecretFromErrorMessage(message) {
  if (typeof message !== 'string') return '';
  return message
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, '[REDACTED_KEY]')
    .replace(/\bsk-[A-Za-z0-9_-]{16,}\b/g, '[REDACTED_KEY]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{16,}/gi, 'Bearer [REDACTED_TOKEN]')
    .replace(/\b(?:CUSTOM_GEMINI_KEY|GEMINI_(?:API_)?KEYS?|GOOGLE_(?:GENERATIVE_AI_|GEMINI_)?API_KEYS?|OPENROUTER_(?:API_)?KEYS?|DEEPSEEK_(?:API_)?KEYS?|API_KEYS?)(?:_\d+|_[A-Z0-9_]+)?\b/g, '[REDACTED_ENV]')
    .replace(/\bx-user-gemini-key\b/gi, '[REDACTED_HEADER]');
}

function extractUpstreamErrorDetail(error) {
  const status = getErrorStatus(error);
  const raw = error instanceof Error
    ? error.message
    : (typeof error === 'string' ? error : (typeof error?.error?.message === 'string' ? error.error.message : ''));
  let cleanMessage = String(raw || '').trim();
  const jsonStart = cleanMessage.indexOf('{');
  if (jsonStart >= 0) {
    try {
      const parsed = JSON.parse(cleanMessage.slice(jsonStart));
      if (typeof parsed?.error?.message === 'string' && parsed.error.message.trim()) {
        cleanMessage = parsed.error.message.trim();
      }
    } catch {
      // Keep original string if JSON parsing fails.
    }
  }
  return {
    status,
    combined: getCombinedErrorText(error),
    detail: sanitizeSecretFromErrorMessage(cleanMessage).slice(0, 180)
  };
}

export function getAuthErrorDiagnostic(error) {
  const { status, combined, detail } = extractUpstreamErrorDetail(error);
  let reason = 'AUTH_ERROR';
  let hint = '';

  if (combined.includes('referer') || combined.includes('referrer') || combined.includes('api_key_http_referrer_blocked')) {
    reason = 'HTTP_REFERRER_BLOCKED';
    hint = 'السبب من Google: المفتاح مقيد بروابط مواقع (HTTP Referrer) وهذا يمنع الـ Worker من استخدامه؛ اجعل قيود التطبيق "None" من Google Cloud Console.';
  } else if (combined.includes('ip_address') || combined.includes('ip address') || combined.includes('api_key_ip_address_blocked')) {
    reason = 'IP_ADDRESS_BLOCKED';
    hint = 'السبب من Google: المفتاح مقيد بعناوين IP محددة؛ أزل قيد IP لأن Cloudflare Worker يتصل بعناوين متغيرة.';
  } else if (combined.includes('service_disabled') || combined.includes('api_key_service_blocked') || combined.includes('has not been used') || combined.includes('is disabled')) {
    reason = 'SERVICE_DISABLED';
    hint = 'السبب من Google: خدمة Generative Language API غير مفعّلة للمشروع أو محظورة على هذا المفتاح.';
  } else if (combined.includes('expired')) {
    reason = 'API_KEY_EXPIRED';
    hint = 'السبب من Google: انتهت صلاحية المفتاح أو تم تجديده.';
  } else if (combined.includes('api_key_invalid') || combined.includes('api key not valid') || combined.includes('invalid api key') || combined.includes('key_invalid')) {
    reason = 'API_KEY_INVALID';
    hint = 'السبب من Google: المفتاح غير صحيح أو تم حذفه/إلغاؤه.';
  } else if (combined.includes('access_token_type_unsupported') || status === 401) {
    reason = 'UNAUTHENTICATED';
    hint = 'السبب من Google: فشل التحقق من نوع المفتاح أو صلاحيته (401).';
  } else if (status === 403 || combined.includes('permission_denied')) {
    reason = 'PERMISSION_DENIED';
    hint = detail
      ? `تفاصيل Google (403): ${detail}`
      : 'السبب من Google: تم رفض الإذن للمفتاح (403).';
  } else if (detail) {
    hint = `تفاصيل Google${status ? ` (${status})` : ''}: ${detail}`;
  }

  return { status: status || 0, reason, detail, hint };
}

export function buildWorkerInvalidKeysError(error, triedKeys = 1, quotaMeta = undefined) {
  const diagnostic = getAuthErrorDiagnostic(error);
  const fullMessage = diagnostic.hint
    ? `${WORKER_INVALID_KEYS_ERROR_MESSAGE} (${diagnostic.hint})`
    : WORKER_INVALID_KEYS_ERROR_MESSAGE;
  const invalidErr = new Error(fullMessage);
  invalidErr.status = diagnostic.status === 401 || diagnostic.status === 403 ? diagnostic.status : 400;
  invalidErr.allKeysAuthInvalid = true;
  invalidErr.triedKeys = triedKeys;
  invalidErr.authDiagnostic = {
    status: diagnostic.status,
    reason: diagnostic.reason,
    detail: diagnostic.detail
  };
  if (quotaMeta !== undefined) {
    invalidErr.quotaMeta = quotaMeta;
  }
  return invalidErr;
}

export async function runWithRotatedGeminiKeys(env, taskFn, { model = '', now = Date.now() } = {}) {
  const allKeys = getGeminiApiKeys(env);
  if (allKeys.length === 0) {
    const err = new Error(WORKER_NO_KEYS_ERROR_MESSAGE);
    err.status = 502;
    err.allKeysAuthInvalid = true;
    throw err;
  }

  const rotatedKeys = rotateGeminiKeys(env, model, now);
  const nonInvalidKeys = rotatedKeys.filter((k) => !isKnownInvalidAuthKey(k));
  const keysToTry = nonInvalidKeys.length > 0 ? nonInvalidKeys : rotatedKeys;

  let lastError;
  let lastNonAuthError = null;
  let authInvalidCount = 0;

  for (let index = 0; index < keysToTry.length; index += 1) {
    const apiKey = keysToTry[index];
    try {
      const result = await taskFn({
        apiKey,
        keyIndex: index,
        totalKeys: keysToTry.length
      });
      rememberSuccessfulGeminiKey(apiKey, model);
      return result;
    } catch (error) {
      lastError = error;
      const status = getErrorStatus(error);
      const authError = isAuthKeyError(error);
      if (authError) {
        authInvalidCount += 1;
      } else {
        lastNonAuthError = error;
      }
      const isTransientServer = status === 500 || status === 502 || status === 503 || status === 504;
      const canRotate = isKeyRotationEligibleError(error) || isTransientServer;
      if (isKeyRotationEligibleError(error)) {
        markGeminiKeyCooldown(apiKey, error, model, Date.now());
      } else if (isTransientServer) {
        clearPreferredKeyOnFailure(apiKey, model);
      }
      if (index < keysToTry.length - 1 && (canRotate || authError)) {
        continue;
      }
      if (index === keysToTry.length - 1) {
        if (isUsingUserGeminiKey(env) && (authError || isQuotaExhaustedError(error))) {
          const userKeyErr = new Error(USER_KEY_INVALID_ERROR_MESSAGE);
          userKeyErr.status = 400;
          userKeyErr.userKeyInvalid = true;
          throw userKeyErr;
        }
        if (authInvalidCount >= keysToTry.length && !lastNonAuthError) {
          throw buildWorkerInvalidKeysError(error, keysToTry.length);
        }
        throw lastNonAuthError || error;
      }
    }
  }

  throw lastNonAuthError || lastError || new Error(WORKER_INVALID_KEYS_ERROR_MESSAGE);
}
