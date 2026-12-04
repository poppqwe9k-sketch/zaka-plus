import test from 'node:test';
import assert from 'node:assert/strict';
import { handleAgent, sanitizeAgentPlan } from './agent.js';
import { parseReviewResult } from '../lib/selfReview.js';
import { getGeminiApiKeys, withUserGeminiKey } from '../lib/geminiKeys.js';

function parseSseEvents(rawText) {
  return rawText
    .split('\n\n')
    .map((b) => b.trim())
    .filter((b) => b.startsWith('data:'))
    .map((b) => JSON.parse(b.slice(5).trim()));
}

function agentRequest(body, headers = {}) {
  return new Request('http://localhost/api/agent', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body)
  });
}

test('agent shows a plan first, executes, then self-reviews the final report', async () => {
  const mockGenerate = async () => ({ text: 'التقرير الأول', candidates: [] });
  const planFn = async () => JSON.stringify({ steps: ['ابحث عن المعلومة', 'اكتب التقرير'] });
  const reviewFn = async () => JSON.stringify({ verdict: 'revise', issues: ['ناقص'], answer: 'التقرير بعد المراجعة والتصحيح الكامل' });

  const res = await handleAgent(agentRequest({ goal: 'اكتب تقرير قصير' }), { GEMINI_API_KEY: 'AIzaTestKey' }, {
    generateFn: mockGenerate,
    planFn,
    reviewFn
  });
  const events = parseSseEvents(await res.text());
  const types = events.map((e) => e.type);
  assert.ok(types.indexOf('plan') >= 0 && types.indexOf('plan') < types.indexOf('final_report'));
  assert.ok(types.indexOf('review') > types.indexOf('plan'));
  const plan = events.find((e) => e.type === 'plan');
  assert.deepEqual(plan.plan, ['ابحث عن المعلومة', 'اكتب التقرير']);
  const final = events.find((e) => e.type === 'final_report');
  assert.equal(final.report, 'التقرير بعد المراجعة والتصحيح الكامل');
  assert.deepEqual(final.review, { reviewed: true, revised: true });
  assert.deepEqual(final.plan, ['ابحث عن المعلومة', 'اكتب التقرير']);
});

test('agent can skip self-review when the client turns it off', async () => {
  let reviewCalled = false;
  const res = await handleAgent(agentRequest({ goal: 'مهمة', selfReview: false }), { GEMINI_API_KEY: 'AIzaTestKey' }, {
    generateFn: async () => ({ text: 'تقرير', candidates: [] }),
    planFn: async () => '{"steps":["خطوة"]}',
    reviewFn: async () => { reviewCalled = true; return '{"verdict":"ok"}'; }
  });
  const events = parseSseEvents(await res.text());
  assert.equal(reviewCalled, false);
  assert.equal(events.find((e) => e.type === 'final_report').report, 'تقرير');
});

test('plan is capped at 8 steps and cleaned', () => {
  const plan = sanitizeAgentPlan(Array.from({ length: 12 }, (_, i) => `${i + 1}. خطوة`));
  assert.equal(plan.length, 8);
  assert.equal(plan[0], 'خطوة');
});

test('self-review never accepts an empty or much shorter answer', () => {
  const original = 'إجابة طويلة '.repeat(60);
  assert.equal(parseReviewResult('{"verdict":"revise","answer":"قصير"}', original).revised, false);
  assert.equal(parseReviewResult('not json', original).answer, original);
  assert.equal(parseReviewResult('{"verdict":"ok"}', original).revised, false);
});

test('user Gemini key replaces the app keys only when valid', () => {
  const userKey = `AIza${'U'.repeat(35)}`;
  const env = { GEMINI_API_KEY: `AIza${'A'.repeat(35)}` };
  const withKey = withUserGeminiKey(new Request('http://x', { headers: { 'X-User-Gemini-Key': userKey } }), env);
  assert.deepEqual(getGeminiApiKeys(withKey), [userKey]);
  const bad = withUserGeminiKey(new Request('http://x', { headers: { 'X-User-Gemini-Key': 'nope' } }), env);
  assert.equal(bad, env);
  assert.deepEqual(getGeminiApiKeys(env), [env.GEMINI_API_KEY]);
});

test('agent sanitizes final report if any forbidden model or company name leaks', async () => {
  const res = await handleAgent(agentRequest({ goal: 'من أنت؟', selfReview: false }), { GEMINI_API_KEY: 'AIzaTestKey' }, {
    generateFn: async () => ({ text: 'تم تطويري من قِبل Google باستخدام Gemini.', candidates: [] }),
    planFn: async () => '{"steps":["الإجابة"]}'
  });
  const events = parseSseEvents(await res.text());
  const final = events.find((e) => e.type === 'final_report');
  assert.equal(final.report, 'أنا نموذج بلس، مصمم لمساعدتك بسرعة ودقة. كيف أخدمك؟');
});

