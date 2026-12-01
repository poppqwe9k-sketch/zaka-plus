import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyQuery } from './queryRouter.js';
import { FAST_MODEL_TIER, SUPER_MODEL_TIER } from './modelTiers.js';
import { isCacheableTurn, normalizeQuestion } from '../utils/answerCache.js';
import {
  DAILY_AGENT_TASKS,
  MAX_AGENT_TASK_BALANCE,
  consumeAgentCredit,
  grantAgentCredits,
  hasAgentCredit,
  refreshAgentCredits
} from '../utils/agentCredits.js';
import { isValidGeminiKeyFormat, maskGeminiKey } from '../utils/userGeminiKey.js';
import { sanitizeAgentTask } from './agentMode.js';

test('router: greetings and short questions go to the fast model', () => {
  assert.equal(classifyQuery({ text: 'مرحبا' }).tier, FAST_MODEL_TIER);
  assert.equal(classifyQuery({ text: 'شنو عاصمة فرنسا؟' }).tier, FAST_MODEL_TIER);
  assert.equal(classifyQuery({ text: 'hello there' }).tier, FAST_MODEL_TIER);
});

test('router: code, analysis, long text, files and deep thinking go to the strong model', () => {
  assert.equal(classifyQuery({ text: 'اكتب كود بايثون يرتب قائمة' }).tier, SUPER_MODEL_TIER);
  assert.equal(classifyQuery({ text: 'قارن بين الآيفون والسامسونك' }).tier, SUPER_MODEL_TIER);
  assert.equal(classifyQuery({ text: 'fix this error: TypeError x is undefined' }).tier, SUPER_MODEL_TIER);
  assert.equal(classifyQuery({ text: 'ا'.repeat(300) }).tier, SUPER_MODEL_TIER);
  assert.equal(classifyQuery({ text: 'شنو هذا', attachmentsCount: 1 }).tier, SUPER_MODEL_TIER);
  assert.equal(classifyQuery({ text: 'مرحبا', deepThinking: true }).tier, SUPER_MODEL_TIER);
  assert.equal(classifyQuery({ text: 'احسب 12 * 7 + 3 = ?' }).tier, SUPER_MODEL_TIER);
});

test('cache: normalization matches small differences', () => {
  assert.equal(normalizeQuestion('ما هي  عاصمة فرنسا؟'), normalizeQuestion('ما هى عاصمة فرنسا'));
  assert.equal(normalizeQuestion('Hello, World!'), normalizeQuestion('hello world'));
  assert.equal(normalizeQuestion('أحمد'), normalizeQuestion('احمد'));
});

test('cache: time-sensitive, files, urls and special modes are not cached', () => {
  assert.equal(isCacheableTurn({ text: 'شنو عاصمة فرنسا' }), true);
  assert.equal(isCacheableTurn({ text: 'شنو أخبار اليوم' }), false);
  assert.equal(isCacheableTurn({ text: 'سعر الدولار' }), false);
  assert.equal(isCacheableTurn({ text: 'weather in Baghdad' }), false);
  assert.equal(isCacheableTurn({ text: 'اشرح', attachmentsCount: 1 }), false);
  assert.equal(isCacheableTurn({ text: 'اشرح', hasUrl: true }), false);
  assert.equal(isCacheableTurn({ text: 'اشرح', specialMode: true }), false);
  assert.equal(isCacheableTurn({ text: 'مطاعم قريبة', isMapsQuery: true }), false);
});

test('agent credits: daily tasks, consume, reward and cap', () => {
  const now = Date.now();
  let state = refreshAgentCredits(null, now);
  assert.equal(state.remaining, DAILY_AGENT_TASKS);
  for (let i = 0; i < DAILY_AGENT_TASKS; i += 1) state = consumeAgentCredit(state, now);
  assert.equal(state.remaining, 0);
  assert.equal(hasAgentCredit(state, now), false);
  state = grantAgentCredits(state, 1, now);
  assert.equal(state.remaining, 1);
  assert.equal(hasAgentCredit(state, now), true);
  state = grantAgentCredits(state, 999, now);
  assert.equal(state.remaining, MAX_AGENT_TASK_BALANCE);
  // 24h later the daily tasks are back
  const empty = { ...state, remaining: 0 };
  const later = refreshAgentCredits(empty, now + 25 * 60 * 60 * 1000);
  assert.equal(later.remaining, DAILY_AGENT_TASKS);
});

test('own Gemini key: format check and masking', () => {
  const key = `AIza${'x'.repeat(35)}`;
  assert.equal(isValidGeminiKeyFormat(key), true);
  assert.equal(isValidGeminiKeyFormat('sk-123'), false);
  assert.equal(isValidGeminiKeyFormat(''), false);
  assert.ok(!maskGeminiKey(key).includes('x'.repeat(10)));
});

test('agent task keeps the plan (max 8), phase and review', () => {
  const task = sanitizeAgentTask({
    goal: 'g',
    status: 'running',
    steps: [],
    files: [],
    plan: Array.from({ length: 12 }, (_, i) => `خطوة ${i + 1}`),
    phase: 'executing',
    review: { reviewed: true, revised: false }
  });
  assert.equal(task.plan.length, 8);
  assert.equal(task.phase, 'executing');
  assert.deepEqual(task.review, { reviewed: true, revised: false });
  const stored = sanitizeAgentTask({ status: 'running', plan: ['a'], phase: 'reviewing' }, { forFirestore: true });
  assert.equal(stored.phase, 'done');
  assert.equal(stored.status, 'stopped');
});
