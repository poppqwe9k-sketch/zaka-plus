import test from 'node:test';
import assert from 'node:assert/strict';
import {
  TTS_DIALOGUE_MODEL_ID,
  TTS_SINGLE_MODEL_ID,
  onRequestPost
} from './tts.js';
import { encodeBytesToBase64, encodePcm16ToWavBytes, isWavBuffer } from '../../src/utils/audioWav.js';

test('POST /api/tts keeps audio/wav default output for VoiceCallModal compatibility', async () => {
  let captured = null;
  const sampleWav = encodeBytesToBase64(encodePcm16ToWavBytes(new Uint8Array([1, 0, 2, 0])));
  const req = new Request('http://localhost:3000/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: 'أهلاً بك في المكالمة الصوتية!',
      voiceName: 'Zephyr'
    })
  });

  const res = await onRequestPost({
    request: req,
    env: { GEMINI_KEY_1: 'k1' },
    generateFn: async (params) => {
      captured = params;
      return {
        candidates: [{
          content: {
            parts: [{ inlineData: { data: sampleWav, mimeType: 'audio/wav' } }]
          }
        }]
      };
    }
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.mimeType, 'audio/wav');
  assert.equal(body.model, TTS_SINGLE_MODEL_ID);
  assert.equal(body.dialogueMode, false);
  assert.equal(captured.model, 'gemini-3.8-flash-lite-tts');
  assert.equal(captured.config.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Zephyr');
});

test('POST /api/tts streams raw PCM chunks when outputFormat is pcm without RIFF header', async () => {
  const pcmChunk1 = encodeBytesToBase64(new Uint8Array([10, 0, 20, 0]));
  const pcmChunk2 = encodeBytesToBase64(new Uint8Array([30, 0, 40, 0]));

  const req = new Request('http://localhost:3000/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: 'قراءة نصية بصيغة PCM الخام.',
      voiceName: 'Charon',
      outputFormat: 'pcm'
    })
  });

  const res = await onRequestPost({
    request: req,
    env: { GEMINI_KEY_1: 'k1' },
    generateStreamFn: async () => (async function* () {
      yield {
        candidates: [{ content: { parts: [{ inlineData: { data: pcmChunk1, mimeType: 'audio/l16;rate=24000' } }] } }]
      };
      yield {
        candidates: [{ content: { parts: [{ inlineData: { data: pcmChunk2, mimeType: 'audio/l16;rate=24000' } }] } }]
      };
    })()
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.mimeType, 'audio/L16;codec=pcm;rate=24000');
  const decoded = new Uint8Array(Buffer.from(body.audioBase64, 'base64'));
  assert.equal(isWavBuffer(decoded), false);
  assert.deepEqual(Array.from(decoded), [10, 0, 20, 0, 30, 0, 40, 0]);
});

test('POST /api/tts configures gemini-3.8-flash-tts multiSpeakerVoiceConfig with 2 distinct voices in dialogueMode', async () => {
  let capturedParams = null;
  const pcmBase64 = encodeBytesToBase64(new Uint8Array([1, 2, 3, 4]));

  const req = new Request('http://localhost:3000/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: 'الذكاء الاصطناعي يساعد في تسريع البرمجة وتقليل الأخطاء اليومية.',
      voiceName: 'Puck',
      secondVoiceName: 'Puck', // Same voice intentionally passed to verify auto-distinct fallback
      dialogueMode: true,
      outputFormat: 'pcm',
      langCode: 'ar'
    })
  });

  const res = await onRequestPost({
    request: req,
    env: { GEMINI_KEY_1: 'k1' },
    dialogueScriptFn: async () => 'Speaker1: كيف يساعدنا الذكاء الاصطناعي في البرمجة؟\nSpeaker2: يسرّع كتابة الكود ويكتشف الأخطاء مبكراً.',
    generateStreamFn: async (params) => {
      capturedParams = params;
      return (async function* () {
        yield {
          candidates: [{ content: { parts: [{ inlineData: { data: pcmBase64, mimeType: 'audio/l16;rate=24000' } }] } }]
        };
      })();
    }
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.model, TTS_DIALOGUE_MODEL_ID);
  assert.equal(body.dialogueMode, true);
  assert.equal(body.voiceName, 'Puck');
  assert.equal(body.secondVoiceName, 'Kore');
  assert.equal(body.dialogueTurns.length, 2);

  assert.equal(capturedParams.model, 'gemini-3.8-flash-tts');
  assert.equal(capturedParams.config.speechConfig.multiSpeakerVoiceConfig.speakerVoiceConfigs.length, 2);
  assert.deepEqual(capturedParams.config.speechConfig.multiSpeakerVoiceConfig.speakerVoiceConfigs, [
    { speaker: 'Speaker1', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } } },
    { speaker: 'Speaker2', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } }
  ]);
  assert.equal(capturedParams.contents[0].parts[0].speechMetadata.speaker, 'Speaker1');
  assert.equal(capturedParams.contents[0].parts[1].speechMetadata.speaker, 'Speaker2');
});

test('POST /api/tts returns 400 when text is empty', async () => {
  const req = new Request('http://localhost:3000/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: '   ' })
  });
  const res = await onRequestPost({ request: req, env: { GEMINI_KEY_1: 'k1' } });
  assert.equal(res.status, 400);
});

test('POST /api/tts uses X-User-Gemini-Key override and returns 400 USER_KEY_INVALID on key auth failure', async () => {
  const userKey = 'AIzaSyUserTtsOwnKey1234567890123456789';
  const req = new Request('http://localhost:3000/api/tts', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-User-Gemini-Key': userKey
    },
    body: JSON.stringify({ text: 'اختبار مفتاح المستخدم' })
  });
  let seenKey = '';
  const res = await onRequestPost({
    request: req,
    env: { GEMINI_API_KEY: 'AIzaSyServerKeyShouldNotBeUsed123456789' },
    generateFn: async ({ apiKey }) => {
      seenKey = apiKey;
      const err = new Error('API key not valid');
      err.status = 400;
      throw err;
    }
  });
  assert.equal(seenKey, userKey);
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.equal(data.errorCode, 'USER_KEY_INVALID');
});

test('POST /api/tts automatically fails over from gemini-3.8-flash-lite-tts (429) to gemini-3.8-flash-tts', async () => {
  const { resetKeyRotationForTests } = await import('../lib/geminiKeys.js');
  resetKeyRotationForTests();

  const triedModels = [];
  const sampleWav = encodeBytesToBase64(encodePcm16ToWavBytes(new Uint8Array([5, 0, 6, 0])));
  const req = new Request('http://localhost:3000/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: 'مرحباً بك، هذا اختبار التحويل التلقائي لنموذج الصوت.',
      voiceName: 'Kore'
    })
  });

  const res = await onRequestPost({
    request: req,
    env: { GEMINI_API_KEY: 'AIzaSyTtsKey1_1234567890123456789' },
    generateFn: async ({ model }) => {
      triedModels.push(model);
      if (model === TTS_SINGLE_MODEL_ID) {
        const err = new Error('{"error":{"code":429,"status":"RESOURCE_EXHAUSTED"}}');
        err.status = 429;
        throw err;
      }
      return {
        candidates: [{
          content: {
            parts: [{ inlineData: { data: sampleWav, mimeType: 'audio/wav' } }]
          }
        }]
      };
    }
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.model, TTS_DIALOGUE_MODEL_ID);
  assert.deepEqual(triedModels, [TTS_SINGLE_MODEL_ID, TTS_DIALOGUE_MODEL_ID]);
});

test('POST /api/tts masks raw Google 429 RESOURCE_EXHAUSTED JSON behind friendly Arabic message', async () => {
  const { resetKeyRotationForTests } = await import('../lib/geminiKeys.js');
  resetKeyRotationForTests();

  const rawGoogleJsonError = JSON.stringify({
    error: {
      code: 429,
      message: "Quota exceeded for quota metric 'Generate Content API requests per minute' of service 'generativelanguage.googleapis.com' for consumer 'project_number:156836376714'.",
      status: 'RESOURCE_EXHAUSTED'
    }
  });

  const req = new Request('http://localhost:3000/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: 'نص استماع تجريبي',
      voiceName: 'Kore'
    })
  });

  const res = await onRequestPost({
    request: req,
    env: { GEMINI_API_KEY: 'AIzaSyTtsKey2_1234567890123456789' },
    generateFn: async () => {
      const err = new Error(rawGoogleJsonError);
      err.status = 429;
      throw err;
    }
  });

  assert.equal(res.status, 429);
  const body = await res.json();
  assert.equal(body.ok, false);
  assert.equal(body.errorCode, 'TTS_QUOTA_EXHAUSTED');
  assert.equal(typeof body.error, 'string');
  assert.equal(body.error.includes('googleapis.com'), false);
  assert.equal(body.error.includes('RESOURCE_EXHAUSTED'), false);
  assert.equal(body.error.includes('156836376714'), false);
  assert.equal(body.error.trim().startsWith('{'), false);
});

