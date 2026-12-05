import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SECOND_TTS_VOICE,
  DEFAULT_TTS_SAMPLE_RATE,
  DEFAULT_TTS_VOICE,
  TTS_VOICE_STORAGE_KEY,
  buildFallbackDialogueTurns,
  convertAudioPayloadToWavBlob,
  decodeBase64ToBytes,
  encodeBytesToBase64,
  encodePcm16ToWavBytes,
  formatFriendlyTtsError,
  isWavBuffer,
  loadSavedSecondTtsVoice,
  loadSavedTtsVoice,
  normalizeTtsVoiceId,
  parseDialogueScriptLines,
  parseSampleRateFromMimeType,
  pickDistinctSecondVoice,
  saveSecondTtsVoice,
  saveTtsVoice,
  stripWavHeader
} from './audioWav.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key)
  };
}

test('encodePcm16ToWavBytes wraps raw 16-bit PCM in a valid 44-byte RIFF/WAVE header', () => {
  const pcm = new Uint8Array([0x01, 0x02, 0x03, 0x04, 0x05, 0x06]);
  const wav = encodePcm16ToWavBytes(pcm, { sampleRate: 24000, channels: 1, bitsPerSample: 16 });

  assert.equal(wav.length, 44 + pcm.length);
  assert.equal(isWavBuffer(wav), true);

  const view = new DataView(wav.buffer);
  assert.equal(view.getUint32(4, true), 36 + pcm.length); // ChunkSize
  assert.equal(view.getUint16(20, true), 1); // PCM format
  assert.equal(view.getUint16(22, true), 1); // Mono
  assert.equal(view.getUint32(24, true), 24000); // SampleRate
  assert.equal(view.getUint32(28, true), 48000); // ByteRate
  assert.equal(view.getUint16(32, true), 2); // BlockAlign
  assert.equal(view.getUint16(34, true), 16); // BitsPerSample
  assert.equal(view.getUint32(40, true), pcm.length); // Subchunk2Size
  assert.deepEqual([...stripWavHeader(wav)], [...pcm]);
});

test('convertAudioPayloadToWavBlob converts raw PCM base64 into an audio/wav Blob without double headers and preserves MP3', async () => {
  const rawPcm = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80]);
  const pcmBase64 = encodeBytesToBase64(rawPcm);
  const converted = convertAudioPayloadToWavBlob(pcmBase64, 'audio/L16;codec=pcm;rate=24000');

  assert.equal(converted.wasRawPcm, true);
  assert.equal(converted.sampleRate, 24000);
  assert.equal(converted.blob.type, 'audio/wav');
  assert.equal(converted.mimeType, 'audio/wav');
  assert.equal(isWavBuffer(converted.wavBytes), true);
  assert.equal(converted.wavBytes.length, 52);
  assert.ok(converted.durationSeconds > 0);

  // If payload is already WAV, preserve single RIFF header cleanly
  const wavBase64 = encodeBytesToBase64(converted.wavBytes);
  const passThrough = convertAudioPayloadToWavBlob(wavBase64, 'audio/wav');
  assert.equal(passThrough.wasRawPcm, false);
  assert.equal(passThrough.wavBytes.length, 52);
  assert.equal(passThrough.durationSeconds, converted.durationSeconds);

  // If payload is encoded MP3, keep audio/mp3 untouched without RIFF wrapping
  const mp3Bytes = new Uint8Array([0x49, 0x44, 0x33, 0x03, 0x00]);
  const mp3Result = convertAudioPayloadToWavBlob(encodeBytesToBase64(mp3Bytes), 'audio/mp3');
  assert.equal(mp3Result.blob.type, 'audio/mp3');
  assert.equal(mp3Result.mimeType, 'audio/mp3');
  assert.equal(isWavBuffer(mp3Result.wavBytes), false);
});

test('parseSampleRateFromMimeType and pickDistinctSecondVoice return safe defaults', () => {
  assert.equal(parseSampleRateFromMimeType('audio/L16;codec=pcm;rate=16000'), 16000);
  assert.equal(parseSampleRateFromMimeType('audio/pcm'), DEFAULT_TTS_SAMPLE_RATE);
  assert.notEqual(pickDistinctSecondVoice('Kore'), 'Kore');
  assert.notEqual(pickDistinctSecondVoice('Puck'), 'Puck');
});

test('parseDialogueScriptLines and buildFallbackDialogueTurns guarantee two distinct speakers', () => {
  const parsed = parseDialogueScriptLines('Speaker1: أهلاً بك!\nSpeaker2: أهلاً، دعنا نبدأ الشرح.');
  assert.deepEqual(parsed, [
    { speaker: 'Speaker1', text: 'أهلاً بك!' },
    { speaker: 'Speaker2', text: 'أهلاً، دعنا نبدأ الشرح.' }
  ]);

  const fallback = buildFallbackDialogueTurns('الذكاء الاصطناعي مفيد. يساعدنا في البرمجة اليومية.');
  assert.equal(fallback.length, 2);
  assert.equal(fallback[0].speaker, 'Speaker1');
  assert.equal(fallback[1].speaker, 'Speaker2');
  assert.deepEqual(decodeBase64ToBytes(''), new Uint8Array(0));
});

test('formatFriendlyTtsError masks raw Google 429 JSON and technical error strings', () => {
  const fallback = 'تعذر توليد الصوت حالياً.';
  assert.equal(
    formatFriendlyTtsError('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED","message":"Quota exceeded"}}', fallback),
    fallback
  );
  assert.equal(
    formatFriendlyTtsError('Quota exceeded for service generativelanguage.googleapis.com project_number:156836376714', fallback),
    fallback
  );
  assert.equal(
    formatFriendlyTtsError('خدمة الصوت تواجه ضغطًا مؤقتًا، أعد المحاولة بعد قليل.', fallback),
    'خدمة الصوت تواجه ضغطًا مؤقتًا، أعد المحاولة بعد قليل.'
  );
});

test('saveTtsVoice and loadSavedTtsVoice persist user voice selection across app restarts', () => {
  const storage = createMemoryStorage();
  assert.equal(loadSavedTtsVoice(storage), DEFAULT_TTS_VOICE);
  assert.equal(normalizeTtsVoiceId('InvalidVoice'), DEFAULT_TTS_VOICE);

  saveTtsVoice('Charon', storage);
  assert.equal(storage.getItem(TTS_VOICE_STORAGE_KEY), 'Charon');
  assert.equal(loadSavedTtsVoice(storage), 'Charon');

  // Allows changing freely anytime and keeps latest choice pinned
  saveTtsVoice('Fenrir', storage);
  assert.equal(loadSavedTtsVoice(storage), 'Fenrir');

  // Second voice never collides with primary voice
  saveSecondTtsVoice('Fenrir', storage);
  assert.notEqual(loadSavedSecondTtsVoice('Fenrir', storage), 'Fenrir');
  saveSecondTtsVoice('Zephyr', storage);
  assert.equal(loadSavedSecondTtsVoice('Fenrir', storage), 'Zephyr');
  assert.equal(DEFAULT_SECOND_TTS_VOICE, 'Puck');
});
