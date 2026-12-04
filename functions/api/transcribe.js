import {
  USER_KEY_INVALID_ERROR_MESSAGE,
  createGeminiClient,
  getErrorStatus,
  isQuotaExhaustedError,
  runWithRotatedGeminiKeys,
  withUserGeminiKey
} from '../lib/geminiKeys.js';

const TRANSCRIBE_MODEL_ID = 'gemini-3.5-transcribe';
const TRANSCRIBE_FALLBACK_MODEL_ID = 'gemini-3.5-flash-lite';
const MAX_AUDIO_BASE64_LEN = Math.ceil(8 * 1024 * 1024 * 4 / 3);

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-User-Gemini-Key',
  'Cache-Control': 'no-store'
};

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

export async function onRequestOptions() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}

export async function onRequestPost({
  request,
  env: rawEnv = (typeof process !== 'undefined' && process.env ? process.env : {})
}) {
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

    if (!audioBase64 || !mimeType.startsWith('audio/')) {
      return json({ error: 'بيانات الصوت غير صالحة.' }, 400);
    }
    if (audioBase64.length > MAX_AUDIO_BASE64_LEN) {
      return json({ error: 'حجم المقطع الصوتي يتجاوز الحد المسموح.' }, 400);
    }

    const candidateModels = [TRANSCRIBE_MODEL_ID, TRANSCRIBE_FALLBACK_MODEL_ID];
    let transcript = '';
    let usedModel = TRANSCRIBE_MODEL_ID;
    let lastError = null;

    for (let i = 0; i < candidateModels.length; i += 1) {
      const modelId = candidateModels[i];
      try {
        transcript = await runWithRotatedGeminiKeys(
          env,
          async ({ apiKey }) => {
            const ai = createGeminiClient(apiKey);
            const response = await ai.models.generateContent({
              model: modelId,
              contents: {
                parts: [
                  { inlineData: { mimeType, data: audioBase64 } },
                  { text: 'Transcribe the spoken audio accurately in its original language. Return only the transcription text without extra commentary.' }
                ]
              }
            });
            return typeof response?.text === 'string' ? response.text.trim() : '';
          },
          { model: modelId }
        );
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

    return json({ text: transcript, model: usedModel });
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
        ? 'خدمة تفريغ الصوت تواجه ضغطًا مؤقتًا، أعد المحاولة بعد قليل.'
        : 'نواجه ضغطًا بسيطًا، تعذر تفريغ الصوت الآن.'
    }, status);
  }
}
