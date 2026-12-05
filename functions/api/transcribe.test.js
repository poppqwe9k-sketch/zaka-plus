import test from 'node:test';
import assert from 'node:assert/strict';
import { onRequestPost, parseTranscribeResponse } from './transcribe.js';

test('parseTranscribeResponse extracts JSON transcript and normalized detectedLang', () => {
  const sw = parseTranscribeResponse('{"text":"Habari za asubuhi rafiki","detectedLang":"sw"}', 'en');
  assert.equal(sw.text, 'Habari za asubuhi rafiki');
  assert.equal(sw.detectedLang, 'sw');

  const fenced = parseTranscribeResponse('```json\n{"text":"नमस्ते, आप कैसे हैं?","detectedLang":"hi-IN"}\n```', 'en');
  assert.equal(fenced.text, 'नमस्ते, आप कैसे हैं?');
  assert.equal(fenced.detectedLang, 'hi');
});

test('parseTranscribeResponse infers language from plain text fallback', () => {
  const ar = parseTranscribeResponse('مرحبا كيف حالك اليوم', 'en');
  assert.equal(ar.text, 'مرحبا كيف حالك اليوم');
  assert.equal(ar.detectedLang, 'ar');

  const tr = parseTranscribeResponse('Merhaba teşekkürler, nasılsın?', 'en');
  assert.equal(tr.detectedLang, 'tr');
});

test('POST /api/transcribe returns text and detectedLang from spoken audio without translating', async () => {
  const req = new Request('http://localhost:3000/api/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      audioBase64: 'UklGRiQAAABXQVZFZm10IBAAAAABAAEA',
      mimeType: 'audio/webm',
      langCode: 'en'
    })
  });

  const res = await onRequestPost({
    request: req,
    env: { GEMINI_KEY_1: 'k1' },
    generateFn: async ({ config }) => {
      assert.equal(config.responseMimeType, 'application/json');
      return {
        text: JSON.stringify({
          text: 'Bonjour, comment puis-je vous aider ?',
          detectedLang: 'fr'
        })
      };
    }
  });

  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.text, 'Bonjour, comment puis-je vous aider ?');
  assert.equal(body.detectedLang, 'fr');
});
