import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGENT_MAX_STEPS,
  AGENT_TOOL_NAMES,
  buildAgentPhoneDeepLink,
  buildAgentSystemDirective,
  evaluateMathExpression,
  resolveAgentStepProgressLabel,
  sanitizeAgentDeepLinks,
  sanitizeAgentTask,
  sanitizeAgentTextFile,
  validateAgentTargetUrl
} from './agentMode.js';

test('exposes max 8 steps and all six real agent tools', () => {
  assert.equal(AGENT_MAX_STEPS, 8);
  assert.deepEqual(AGENT_TOOL_NAMES, [
    'web_search',
    'read_url',
    'code_execution',
    'phone_deep_link',
    'calculator',
    'create_text_file'
  ]);
});

test('resolveAgentStepProgressLabel returns tool-specific Arabic and English live status strings', () => {
  assert.match(resolveAgentStepProgressLabel('web_search', 'running', 'ar'), /جاري البحث/);
  assert.match(resolveAgentStepProgressLabel('code_execution', 'running', 'ar'), /تشغيل الكود/);
  assert.match(resolveAgentStepProgressLabel('code_execution', 'completed', 'ar'), /تم تشغيل الكود/);
  assert.match(resolveAgentStepProgressLabel('phone_deep_link', 'completed', 'en'), /Deep link/i);
});

test('buildAgentPhoneDeepLink builds safe WhatsApp, YouTube, Maps, and dial deep links', () => {
  const wa = buildAgentPhoneDeepLink({
    actionType: 'whatsapp',
    target: '+964 770 123 4567',
    message: 'مرحبا بك'
  });
  assert.equal(wa.appName, 'WhatsApp');
  assert.ok(wa.uri.startsWith('https://wa.me/9647701234567?text='));

  const yt = buildAgentPhoneDeepLink({ actionType: 'youtube', query: 'AI news 2026' });
  assert.equal(yt.appName, 'YouTube');
  assert.ok(yt.uri.includes('youtube.com/results?search_query='));

  const maps = buildAgentPhoneDeepLink({ actionType: 'google_maps', query: 'Baghdad Mall' });
  assert.equal(maps.appName, 'Google Maps');
  assert.ok(maps.uri.includes('google.com/maps/search/'));

  const call = buildAgentPhoneDeepLink({ actionType: 'call', target: '+9647701234567' });
  assert.equal(call.uri, 'tel:+9647701234567');
});

test('sanitizeAgentDeepLinks filters unsafe schemes like javascript: and preserves safe phone links', () => {
  const clean = sanitizeAgentDeepLinks([
    { title: 'Bad XSS', uri: 'javascript:alert(1)' },
    { title: 'WhatsApp', uri: 'https://wa.me/9647701234567', appName: 'WhatsApp' },
    { title: 'Call', uri: 'tel:911', appName: 'Phone' }
  ]);
  assert.equal(clean.length, 2);
  assert.equal(clean[0].uri, 'https://wa.me/9647701234567');
  assert.equal(clean[1].uri, 'tel:911');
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

test('sanitizeAgentTask caps steps at 8, preserves code/deepLink artifacts, and stops running tasks on Firestore sync', () => {
  const steps = Array.from({ length: 12 }, (_, idx) => ({
    stepNumber: idx + 1,
    plan: `خطة ${idx + 1}`,
    toolName: idx === 0 ? 'code_execution' : (idx === 1 ? 'phone_deep_link' : 'web_search'),
    toolArgsSummary: 'سؤال',
    status: 'completed',
    resultSummary: 'نتيجة',
    ...(idx === 0 ? { codeSnippet: 'print(6 * 7)', codeLanguage: 'python', codeOutput: '42' } : {}),
    ...(idx === 1 ? { deepLinks: [{ title: 'WhatsApp', uri: 'https://wa.me/123', appName: 'WhatsApp' }] } : {}),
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
  assert.equal(cleaned.steps[0].codeSnippet, 'print(6 * 7)');
  assert.equal(cleaned.steps[0].codeOutput, '42');
  assert.equal(cleaned.steps[1].deepLinks[0].uri, 'https://wa.me/123');
  assert.equal(cleaned.status, 'stopped');
  assert.equal(cleaned.files.length, 1);
  assert.equal(cleaned.files[0].filename, 'report.txt');
  assert.ok(buildAgentSystemDirective().includes('8'));
});
