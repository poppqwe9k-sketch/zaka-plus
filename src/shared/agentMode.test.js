import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_MAX_STEPS,
  AGENT_TOOL_NAMES,
  buildAgentSystemDirective,
  evaluateMathExpression,
  sanitizeAgentTask,
  sanitizeAgentTextFile,
  validateAgentTargetUrl
} from './agentMode.js';

test('exposes max 8 steps and all four required agent tools', () => {
  assert.equal(AGENT_MAX_STEPS, 8);
  assert.deepEqual(AGENT_TOOL_NAMES, ['web_search', 'read_url', 'calculator', 'create_text_file']);
});

test('evaluateMathExpression calculates arithmetic, percentages, functions, and Arabic digits safely', () => {
  assert.equal(evaluateMathExpression('2 + 3 * 4').value, 14);
  assert.equal(evaluateMathExpression('(1000 - 200) * 15%').value, 120);
  assert.equal(evaluateMathExpression('10 % 3').value, 1);
  assert.equal(evaluateMathExpression('sqrt(144) + pow(2, 3)').value, 20);
  assert.equal(evaluateMathExpression('٢٥٠ * ٤').value, 1000);
  assert.equal(evaluateMathExpression('10 / 0').ok, false);
  assert.equal(evaluateMathExpression('process.exit(1)').ok, false);
});

test('validateAgentTargetUrl allows public http/https URLs and blocks localhost/private IPs', () => {
  const valid = validateAgentTargetUrl('https://example.com/report?id=1');
  assert.equal(valid.valid, true);
  assert.equal(valid.url, 'https://example.com/report?id=1');

  assert.equal(validateAgentTargetUrl('http://localhost:3000/api').valid, false);
  assert.equal(validateAgentTargetUrl('http://127.0.0.1/admin').valid, false);
  assert.equal(validateAgentTargetUrl('http://192.168.1.1').valid, false);
  assert.equal(validateAgentTargetUrl('file:///etc/passwd').valid, false);
});

test('sanitizeAgentTextFile normalizes unsafe filenames and assigns proper text mime types', () => {
  const md = sanitizeAgentTextFile({
    filename: '../../notes/summary.md',
    content: '# تقرير المهمة\n\nالنتائج جاهزة.'
  });
  assert.equal(md.filename, 'summary.md');
  assert.equal(md.mimeType, 'text/markdown;charset=utf-8');
  assert.ok(md.sizeBytes > 10);

  const fallbackExt = sanitizeAgentTextFile({
    filename: 'payload.exe',
    content: 'safe text'
  });
  assert.equal(fallbackExt.filename, 'payload.exe.txt');
  assert.equal(fallbackExt.mimeType, 'text/plain;charset=utf-8');
});

test('sanitizeAgentTask caps steps at 8 and converts running status to stopped when persisting to Firestore', () => {
  const steps = Array.from({ length: 12 }, (_, idx) => ({
    stepNumber: idx + 1,
    plan: `خطة ${idx + 1}`,
    toolName: 'web_search',
    toolArgsSummary: 'سؤال',
    status: 'completed',
    resultSummary: 'نتيجة',
    sources: [{ title: 'Example', uri: 'https://example.com' }]
  }));

  const cleaned = sanitizeAgentTask({
    goal: 'إعداد دراسة سوق',
    status: 'running',
    steps,
    files: [{ filename: 'report.txt', content: 'مرحبا' }]
  }, { forFirestore: true });

  assert.equal(cleaned.maxSteps, 8);
  assert.equal(cleaned.steps.length, 8);
  assert.equal(cleaned.status, 'stopped');
  assert.equal(cleaned.files.length, 1);
  assert.equal(cleaned.files[0].filename, 'report.txt');
  assert.ok(buildAgentSystemDirective().includes('8'));
});
