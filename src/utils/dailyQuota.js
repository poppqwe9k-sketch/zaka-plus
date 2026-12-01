// The project now supports one server credential; quota unit constants are retained for existing UI math.
export const DAILY_QUOTA_PER_KEY = 20;
export const PLUS_QUOTA_PER_KEY = 1000;
export const QUOTA_CYCLE_MS = 24 * 60 * 60 * 1000;
export const QUOTA_STORAGE_KEY = 'zaka-plus-daily-quota-v1';
export const PLUS_QUOTA_STORAGE_KEY = 'zaka-plus-lite-daily-quota-v1';

import {
  getNextPacificResetMs,
  getPacificCycleStartMs,
  getPacificDateKey,
  isPacificCycleExpired
} from './pacificTime.js';

function toNonNegInt(value, fallback = 0) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : fallback;
}
function toPosInt(value, fallback = DAILY_QUOTA_PER_KEY) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}
export function isCycleExpired(cycleStartedAt, now = Date.now(), ptDateKey = '') {
  return isPacificCycleExpired(cycleStartedAt, ptDateKey, now);
}
export function createFreshQuotaState({ validKeyCount = 0, exhaustedKeyCount = 0, quotaPerKey = DAILY_QUOTA_PER_KEY, charsUsed = 0, now = Date.now() } = {}) {
  const count = Math.min(1, toNonNegInt(validKeyCount));
  const quota = toPosInt(quotaPerKey);
  const exhausted = Math.min(count, toNonNegInt(exhaustedKeyCount));
  const totalCapacity = count * quota;
  const remaining = Math.max(0, (count - exhausted) * quota);
  return { cycleStartedAt: getPacificCycleStartMs(now), resetAt: getNextPacificResetMs(now), ptDateKey: getPacificDateKey(now), validKeyCount: count, quotaPerKey: quota, exhaustedKeyCount: exhausted, totalCapacity, remaining, usedCount: Math.max(0, totalCapacity - remaining), charsUsed: toNonNegInt(charsUsed), updatedAt: now };
}
export function reconcileQuotaState(savedState, serverMeta = {}, now = Date.now()) {
  const quotaPerKey = toPosInt(serverMeta?.quotaPerKey, toPosInt(savedState?.quotaPerKey));
  const validKeyCount = Math.min(1, toNonNegInt(serverMeta?.validKeyCount, toNonNegInt(savedState?.validKeyCount)));
  const expired = !savedState || typeof savedState !== 'object' || isCycleExpired(savedState.cycleStartedAt, now, savedState.ptDateKey || '');
  const exhaustedKeyCount = Math.min(validKeyCount, expired ? 0 : toNonNegInt(serverMeta?.exhaustedKeyCount, toNonNegInt(savedState?.exhaustedKeyCount)));
  if (expired) return createFreshQuotaState({ validKeyCount, exhaustedKeyCount, quotaPerKey, now });
  const totalCapacity = validKeyCount * quotaPerKey;
  const remaining = Math.min(Math.max(0, totalCapacity - toNonNegInt(savedState?.usedCount)), Math.max(0, (validKeyCount - exhaustedKeyCount) * quotaPerKey));
  return { cycleStartedAt: getPacificCycleStartMs(now), resetAt: getNextPacificResetMs(now), ptDateKey: savedState.ptDateKey || getPacificDateKey(now), validKeyCount, quotaPerKey, exhaustedKeyCount, totalCapacity, remaining, usedCount: Math.max(0, totalCapacity - remaining), charsUsed: toNonNegInt(savedState.charsUsed), updatedAt: now };
}
export function applyMessageSendQuota(currentState, quotaMeta = {}, now = Date.now()) {
  const state = reconcileQuotaState(currentState, quotaMeta, now);
  if (quotaMeta?.reachedModel !== true || quotaMeta?.succeeded !== true) return { ...state, updatedAt: now };
  const remaining = Math.max(0, state.remaining - 1);
  return { ...state, remaining, usedCount: Math.max(0, state.totalCapacity - remaining), charsUsed: state.charsUsed + toNonNegInt(quotaMeta.charsCount), updatedAt: now };
}
export function loadDailyQuotaState(storage = typeof localStorage !== 'undefined' ? localStorage : null, storageKey = QUOTA_STORAGE_KEY) {
  if (!storage?.getItem) return null;
  try { const parsed = JSON.parse(storage.getItem(storageKey) || 'null'); return parsed && typeof parsed === 'object' ? parsed : null; } catch { return null; }
}
export function saveDailyQuotaState(state, storage = typeof localStorage !== 'undefined' ? localStorage : null, storageKey = QUOTA_STORAGE_KEY) {
  if (!storage?.setItem || !state) return;
  try { storage.setItem(storageKey, JSON.stringify(state)); } catch { /* Ignore storage quota errors. */ }
}
export function formatDailyQuotaText(remaining, lang = 'ar') {
  const count = toNonNegInt(remaining);
  if (lang === 'ar') return `السعة اليومية: ${count} رسالة متبقية (تتجدد كل 24 ساعة)`;
  return count === 1 ? 'Daily capacity: 1 message remaining (resets every 24 hours)' : `Daily capacity: ${count} messages remaining (resets every 24 hours)`;
}
