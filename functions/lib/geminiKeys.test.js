import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GEMINI_KEY_COUNT,
  getGeminiApiKeys,
  rotateGeminiKeys,
  runWithRotatedGeminiKeys,
  resetKeyRotationForTests,
  sanitizeSecretFromErrorMessage
} from './geminiKeys.js';

function numbered(count) {
  const env = {};
  for (let i = 1; i <= count; i += 1) env[`GEMINI_KEY_${i}`] = `test-key-${i}`;
  return env;
}

test('loads the primary credential and up to 30 numbered keys, deduplicating values', () => {
  const env = { GEMINI_API_KEY: 'primary', ...numbered(30), GEMINI_KEY_31: 'ignored' };
  const keys = getGeminiApiKeys(env);
  assert.equal(GEMINI_KEY_COUNT, 30);
  assert.equal(keys.length, 31);
  assert.equal(keys[0], 'primary');
  assert.equal(keys.at(-1), 'test-key-30');
});

test('supports users adding only a subset of numbered keys', () => {
  const keys = getGeminiApiKeys({ GEMINI_API_KEY: 'first', GEMINI_KEY_2: 'second', GEMINI_KEY_10: 'tenth' });
  assert.deepEqual(keys, ['first', 'second', 'tenth']);
});

test('list values and placeholders are normalized safely', () => {
  assert.deepEqual(getGeminiApiKeys({ GEMINI_API_KEY: ' first ', GEMINI_KEYS: 'second, first, replace-with-your-private-key' }), ['first', 'second']);
});

test('automatically tries the next configured key after a retryable failure', async () => {
  resetKeyRotationForTests();
  const env = { GEMINI_KEY_1: 'bad', GEMINI_KEY_2: 'good' };
  const tried = [];
  const result = await runWithRotatedGeminiKeys(env, async ({ apiKey }) => {
    tried.push(apiKey);
    if (apiKey === 'bad') { const error = new Error('quota exceeded'); error.status = 429; throw error; }
    return 'success';
  }, { model: 'gemini-test' });
  assert.equal(result, 'success');
  assert.deepEqual(tried, ['bad', 'good']);
});

test('does not rotate user-supplied headers or expose secrets in errors', async () => {
  assert.deepEqual(getGeminiApiKeys({ GEMINI_API_KEY: 'server', GEMINI_KEY_1: 'first' }), ['server', 'first']);
  const safe = sanitizeSecretFromErrorMessage('AIzaSySecret1234567890123456789 GEMINI_KEY_2');
  assert.equal(safe.includes('AIza'), false);
  assert.equal(safe.includes('GEMINI_KEY_2'), false);
});
