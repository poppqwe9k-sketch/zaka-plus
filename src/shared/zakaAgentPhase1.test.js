import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyQuery } from './queryRouter.js';
import { FAST_MODEL_TIER, SUPER_MODEL_TIER } from './modelTiers.js';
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
