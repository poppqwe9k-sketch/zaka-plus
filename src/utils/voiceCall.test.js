import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildVoiceSystemInstruction,
  classifyVoiceMicError,
  computeRmsEnergy,
  extractAudioBase64Payload,
  formatCallDuration,
  pickPreferredRecorderMimeType,
  prepareTextForSpeech,
  shouldFallbackFromSpeechRecognition
} from './voiceCall.js';

test('formatCallDuration formats elapsed seconds cleanly as MM:SS', () => {
  assert.equal(formatCallDuration(0), '00:00');
  assert.equal(formatCallDuration(-5), '00:00');
  assert.equal(formatCallDuration(9), '00:09');
  assert.equal(formatCallDuration(65), '01:05');
  assert.equal(formatCallDuration(600), '10:00');
});

test('prepareTextForSpeech strips markdown, code blocks, and URLs cleanly', () => {
  const input = '## مرحباً!\nهذا **مثال** مع `code` و [رابط](https://example.com) و ```js\nconst x = 1;\n```';
  const cleaned = prepareTextForSpeech(input);
  assert.equal(cleaned, 'مرحباً! هذا مثال مع code و رابط و');
});

test('buildVoiceSystemInstruction appends conversational voice rules with auto language matching', () => {
  const arPrompt = buildVoiceSystemInstruction('تحدث بلطف', 'ar');
  assert.match(arPrompt, /تحدث بلطف/);
  assert.match(arPrompt, /مكالمة صوتية مباشرة/);

  const swPrompt = buildVoiceSystemInstruction('', 'sw');
  assert.match(swPrompt, /live voice call/i);
  assert.match(swPrompt, /without markdown/i);
  assert.match(swPrompt, /"sw"/);
});

test('extractAudioBase64Payload parses valid data URLs with codecs and rejects invalid inputs', () => {
  const parsed = extractAudioBase64Payload('data:audio/webm;codecs=opus;base64,SGVsbG8=');
  assert.deepEqual(parsed, {
    mimeType: 'audio/webm',
    audioBase64: 'SGVsbG8='
  });
  assert.equal(extractAudioBase64Payload('data:image/png;base64,AAAA'), null);
  assert.equal(extractAudioBase64Payload('not-a-data-url'), null);
});

test('pickPreferredRecorderMimeType, computeRmsEnergy, and mic fallback helpers behave deterministically', () => {
  assert.equal(
    pickPreferredRecorderMimeType((m) => m === 'audio/mp4'),
    'audio/mp4'
  );
  assert.equal(pickPreferredRecorderMimeType(() => false), '');

  const silence = new Uint8Array([128, 128, 128, 128]);
  assert.equal(computeRmsEnergy(silence), 0);
  const loud = new Uint8Array([255, 1, 255, 1]);
  assert.ok(computeRmsEnergy(loud) > 0.9);

  assert.equal(shouldFallbackFromSpeechRecognition('service-not-allowed'), true);
  assert.equal(shouldFallbackFromSpeechRecognition('not-allowed'), true);
  assert.equal(shouldFallbackFromSpeechRecognition('no-speech'), false);

  assert.equal(classifyVoiceMicError({ name: 'NotAllowedError' }, true), 'permission-denied');
  assert.equal(classifyVoiceMicError({ name: 'NotFoundError' }, true), 'not-found');
  assert.equal(classifyVoiceMicError({ name: 'NotAllowedError' }, false), 'insecure');
});

