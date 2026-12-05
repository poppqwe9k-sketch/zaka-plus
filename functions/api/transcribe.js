import { Type } from '@google/genai';
import {
  USER_KEY_INVALID_ERROR_MESSAGE,
  createGeminiClient,
  getErrorStatus,
  isQuotaExhaustedError,
  runWithRotatedGeminiKeys,
  withUserGeminiKey
} from '../lib/geminiKeys.js';
import {
  detectSpokenTextLanguage,
  normalizeDetectedLangCode
} from '../../src/utils/speechDictation.js';

const TRANSCRIBE_MODEL_ID = 'gemini-3.5-transcribe';
const TRANSCRIBE_FALLBACK_MODEL_ID = 'gemini-3.5-flash-lite';
const MAX_AUDIO_BASE64_LEN = Math.ceil(8 * 1024 * 1024 * 4 / 3);

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-User-Gemini-Key',
  'Cache-Control': 'no-store'
};

const TRANSCRIBE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    text: {
      type: Type.STRING,
      description: 'Exact verbatim transcript of the spoken audio in its original spoken language and script.'
    },
    detectedLang: {
      type: Type.STRING,
      description: 'Lowercase ISO 639-1 language code of the spoken audio (e.g., en, ar, es, fr, de, tr, hi, sw, ja, ko, zh).'
    }
  },
  required: ['text', 'detectedLang']
};

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

export function parseTranscribeResponse(rawText, fallbackLang = 'en') {
  const safeFallback = normalizeDetectedLangCode(fallbackLang, 'en');
  const trimmed = typeof rawText === 'string' ? rawText.trim() : '';
  if (!trimmed) {
    return { text: '', detectedLang: safeFallback };
  }

  const withoutFence = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```\s*$/i, '')
    .trim();

  if (withoutFence.startsWith('{') && withoutFence.endsWith('}')) {
    try {
      const parsed = JSON.parse(withoutFence);
      const parsedText = typeof parsed?.text === 'string' ? parsed.text.trim() : '';
      const rawLang = typeof parsed?.detectedLang === 'string' ? parsed.detectedLang.trim() : '';
      const detectedLang = rawLang
        ? normalizeDetectedLangCode(rawLang, detectSpokenTextLanguage(parsedText, safeFallback))
        : detectSpokenTextLanguage(parsedText, safeFallback);
      return {
        text: parsedText,
        detectedLang
      };
    } catch {
      // Fall through to plain text parsing.
    }
  }

  return {
    text: trimmed,
    detectedLang: detectSpokenTextLanguage(trimmed, safeFallback)
  };
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost({
  request,
  env: rawEnv = (typeof process !== 'undefined' && process.env ? process.env : {}),
  generateFn = null
}) {
  let hintLang = 'en';
  try {
    if (request.method === 'OPTIONS') {
      return onRequestOptions();
    }
    const env = withUserGeminiKey(request, rawEnv);
    if (request.method !== 'POST') {
      return json({ error: 'Method Not Allowed' }, 405);
    }

    const body = await request.json().catch(() => null);
    const audioBase64 = typeof body?.audioBase64 === 'string' ? body.audioBase64.trim() : '';
    const mimeType = typeof body?.mimeType === 'string' ? body.mimeType.trim().toLowerCase() : '';
    hintLang = normalizeDetectedLangCode(body?.langCode, 'en');

    if (!audioBase64 || !mimeType.startsWith('audio/')) {
      return json({
        error: hintLang === 'ar' ? 'بيانات الصوت غير صالحة.' : 'Invalid audio payload.'
      }, 400);
    }
    if (audioBase64.length > MAX_AUDIO_BASE64_LEN) {
      return json({
        error: hintLang === 'ar' ? 'حجم المقطع الصوتي يتجاوز الحد المسموح.' : 'Audio clip exceeds the maximum allowed size.'
      }, 400);
    }

    const candidateModels = [TRANSCRIBE_MODEL_ID, TRANSCRIBE_FALLBACK_MODEL_ID];
    const prompt = [
      'Listen to the spoken audio, transcribe it accurately verbatim in its original language and script, and automatically detect the spoken ISO 639-1 language code.',
      'Return valid JSON matching: {"text":"<verbatim transcript>","detectedLang":"<iso-639-1 code>"}.',
      'Do not translate the speech into another language.'
    ].join(' ');

    let parsedResult = { text: '', detectedLang: hintLang };
    let usedModel = TRANSCRIBE_MODEL_ID;
    let lastError = null;

    for (let i = 0; i < candidateModels.length; i += 1) {
      const modelId = candidateModels[i];
      const contents = {
        parts: [
          { inlineData: { mimeType, data: audioBase64 } },
          { text: prompt }
        ]
      };
      const config = {
        temperature: 0,
        responseMimeType: 'application/json',
        responseSchema: TRANSCRIBE_SCHEMA
      };

      try {
        const rawText = typeof generateFn === 'function'
          ? await generateFn({ model: modelId, contents, config }).then((r) => (
              typeof r?.text === 'string' ? r.text.trim() : ''
            ))
          : await runWithRotatedGeminiKeys(
              env,
              async ({ apiKey }) => {
                const ai = createGeminiClient(apiKey);
                const response = await ai.models.generateContent({
                  model: modelId,
                  contents,
                  config
                });
                return typeof response?.text === 'string' ? response.text.trim() : '';
              },
              { model: modelId }
            );
        parsedResult = parseTranscribeResponse(rawText, hintLang);
        usedModel = modelId;
        lastError = null;
        break;
      } catch (err) {
        lastError = err;
        if (err?.userKeyInvalid || i >= candidateModels.length - 1) {
          throw err;
        }
      }
    }

    if (lastError) {
      throw lastError;
    }

    return json({
      text: parsedResult.text,
      detectedLang: parsedResult.detectedLang,
      model: usedModel
    });
  } catch (error) {
    if (error?.userKeyInvalid) {
      return json({
        ok: false,
        errorCode: 'USER_KEY_INVALID',
        error: USER_KEY_INVALID_ERROR_MESSAGE
      }, 400);
    }
    const rawStatus = getErrorStatus(error);
    const isQuota = rawStatus === 429 || isQuotaExhaustedError(error);
    const status = isQuota ? 429 : (rawStatus === 400 ? 400 : 503);
    return json({
      ok: false,
      error: isQuota
        ? (hintLang === 'ar' ? 'خدمة تفريغ الصوت تواجه ضغطًا مؤقتًا، أعد المحاولة بعد قليل.' : 'Speech transcription is busy right now. Please try again shortly.')
        : (hintLang === 'ar' ? 'نواجه ضغطًا بسيطًا، تعذر تفريغ الصوت الآن.' : 'Could not transcribe audio right now. Please try again.')
    }, status);
  }
}
