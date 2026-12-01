// Agent task credits: each agent task uses 1 credit. Built on the existing credits helpers
// (same daily 24h cycle). Watching a rewarded ad adds 1 task.
import {
  consumeOneCredit,
  getLocalDateKey,
  loadCreditsState,
  normalizeCreditsState,
  saveCreditsState
} from './credits.js';

export const DAILY_AGENT_TASKS = 3;
export const MAX_AGENT_TASK_BALANCE = 20;
export const AGENT_REWARD_PER_AD = 1;

export function getAgentCreditsStorageKey(uid = '') {
  return `plus-ai-agent-credits-v1:${uid || 'guest'}`;
}

export function loadAgentCredits(uid = '', now = Date.now()) {
  return loadCreditsState(getLocalDateKey(new Date(now)), now, DAILY_AGENT_TASKS, getAgentCreditsStorageKey(uid));
}

export function saveAgentCredits(state, uid = '') {
  saveCreditsState(state, getAgentCreditsStorageKey(uid));
}

export function refreshAgentCredits(state, now = Date.now()) {
  return normalizeCreditsState(state, getLocalDateKey(new Date(now)), now, DAILY_AGENT_TASKS);
}

export function hasAgentCredit(state, now = Date.now()) {
  return refreshAgentCredits(state, now).remaining > 0;
}

export function consumeAgentCredit(state, now = Date.now()) {
  return consumeOneCredit(state, getLocalDateKey(new Date(now)), now, DAILY_AGENT_TASKS);
}

export function grantAgentCredits(state, amount = AGENT_REWARD_PER_AD, now = Date.now()) {
  const current = refreshAgentCredits(state, now);
  const add = Math.max(0, Math.floor(Number(amount) || 0));
  return {
    ...current,
    remaining: Math.min(MAX_AGENT_TASK_BALANCE, current.remaining + add)
  };
}
