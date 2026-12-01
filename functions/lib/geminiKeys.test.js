import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getGeminiApiKeys,
  runWithRotatedGeminiKeys,
  rotateGeminiKeys,
  sanitizeSecretFromErrorMessage
} from './geminiKeys.js';

test('only the single GEMINI_API_KEY server secret is accepted', () => {
  const secret = 'server-secret';
  assert.deepEqual(getGeminiApiKeys({ GEMINI_API_KEY: secret }), [secret]);
  assert.deepEqual(getGeminiApiKeys({ GEMINI_KEYS: 'old-a,old-b', GEMINI_KEY_1: 'old-c', GOOGLE_API_KEY: 'old-d' }), []);
  assert.deepEqual(getGeminiApiKeys({ GEMINI_API_KEY: '', GEMINI_KEY: 'legacy' }), []);
});

test('legacy rotation adapter never returns more than one credential', () => {
  assert.deepEqual(rotateGeminiKeys({ GEMINI_KEYS: 'old-a,old-b', GEMINI_KEY_1: 'old-c' }), []);
  assert.deepEqual(rotateGeminiKeys({ GEMINI_API_KEY: 'current' }), ['current']);
});

test('generation makes a single attempt and does not switch credentials on failure', async () => {
  const seen = [];
  const result = await runWithRotatedGeminiKeys({ GEMINI_API_KEY: 'current' }, async ({ apiKey, totalKeys }) => {
    seen.push(apiKey);
    assert.equal(totalKeys, 1);
    return 'ok';
  });
  assert.equal(result, 'ok');
  assert.deepEqual(seen, ['current']);
  let attempts = 0;
  await assert.rejects(runWithRotatedGeminiKeys({ GEMINI_API_KEY: 'current', GEMINI_KEY_2: 'legacy' }, async () => {
    attempts += 1;
    throw new Error('upstream failure');
  }), /upstream failure/);
  assert.equal(attempts, 1);
});

test('sanitizes secrets from errors', () => {
  const result = sanitizeSecretFromErrorMessage('failed with AIzaSyFakeKey123456789012345678 and GEMINI_KEY_2');
  assert.equal(result.includes('AIza'), false);
  assert.equal(result.includes('GEMINI_KEY_2'), false);
});
