import {
  USER_KEY_INVALID_ERROR_MESSAGE,
  createGeminiClient,
  extractKeysFromRawValue,
  getErrorStatus,
  getGeminiApiKeys,
  isAuthKeyError,
  isKeyRotationEligibleError,
  isQuotaExhaustedError,
  isUsingUserGeminiKey,
  markGeminiKeyCooldown,
  rememberSuccessfulGeminiKey,
  sanitizeSecretFromErrorMessage,
  withUserGeminiKey
} from '../lib/geminiKeys.js';
import {
  DEFAULT_IMAGE_TO_VIDEO_PROMPT,
  VIDEO_MODEL_ID,
  buildVideoInteractionInput,
  extractVideoFromInteraction,
  isValidInteractionId,
  normalizeIncomingVideoImage,
  normalizeVideoAspectRatio,
  normalizeVideoDuration
} from '../../src/shared/videoGeneration.js';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-User-Gemini-Key'
};

const VIDEO_NO_KEY_MESSAGE = 'تعذر تشغيل توليد الفيديو حالياً، أعد المحاولة بعد قليل.';
const VIDEO_BILLING_REQUIRED_MESSAGE = 'تعذر توليد الفيديو: خدمة توليد الفيديو تتطلب مفتاح API بفوترة مدفوعة مفعّلة.';

function sanitizeVideoErrorMessage(rawMessage, fallbackMessage = 'تعذر إتمام طلب توليد الفيديو حالياً.') {
  const clean = sanitizeSecretFromErrorMessage(typeof rawMessage === 'string' ? rawMessage : String(rawMessage || '')).trim();
  if (
    !clean
    || clean.startsWith('{')
    || clean.startsWith('[')
    || /googleapis\.com|RESOURCE_EXHAUSTED|Quota exceeded|RATE_LIMIT_EXCEEDED|project_number|API\s*Key\s*Invalid|Internal\s*Server\s*Error|Error\s*\d{3}|generateContent|gemini-/i.test(clean)
  ) {
    return fallbackMessage;
  }
  return clean;
}

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8'
    }
  });
}

export function getPrioritizedVideoApiKeys(env) {
  if (isUsingUserGeminiKey(env)) {
    return getGeminiApiKeys(env);
  }
  const hasExplicitEnv = env !== undefined && env !== null;
  const source = hasExplicitEnv && typeof env === 'object'
    ? env
    : (typeof process !== 'undefined' && process.env ? process.env : {});
  const procEnv = !hasExplicitEnv && typeof process !== 'undefined' && process.env ? process.env : {};

  const paidPrimaryKeys = [
    ...extractKeysFromRawValue(source.GEMINI_API_KEY),
    ...extractKeysFromRawValue(procEnv.GEMINI_API_KEY)
  ];
  const fallbackKeys = getGeminiApiKeys(env);

  const ordered = [];
  const seen = new Set();
  for (const key of [...paidPrimaryKeys, ...fallbackKeys]) {
    if (!key || seen.has(key)) continue;
    seen.add(key);
    ordered.push(key);
  }
  return ordered;
}

function formatVideoApiError(error) {
  const status = getErrorStatus(error);
  const msg = sanitizeSecretFromErrorMessage(error instanceof Error ? error.message : String(error || ''));
  const lower = msg.toLowerCase();

  if (
    status === 401
    || status === 403
    || status === 429
    || isAuthKeyError(error)
    || isQuotaExhaustedError(error)
    || lower.includes('billing')
    || lower.includes('paid')
    || lower.includes('permission_denied')
  ) {
    return {
      status: status === 401 || status === 403 ? status : (status === 429 ? 429 : 403),
      errorCode: 'PAID_API_KEY_REQUIRED',
      message: VIDEO_BILLING_REQUIRED_MESSAGE
    };
  }

  return {
    status: status || 502,
    errorCode: 'VIDEO_GENERATION_FAILED',
    message: sanitizeVideoErrorMessage(msg, 'تعذر إتمام طلب توليد الفيديو حالياً.')
  };
}

async function runWithPrioritizedVideoKeys(env, taskFn) {
  const keys = getPrioritizedVideoApiKeys(env);
  if (keys.length === 0) {
    const err = new Error(VIDEO_NO_KEY_MESSAGE);
    err.status = 502;
    err.noKeys = true;
    throw err;
  }

  let lastError = null;
  for (let i = 0; i < keys.length; i += 1) {
    const apiKey = keys[i];
    try {
      const result = await taskFn(apiKey);
      rememberSuccessfulGeminiKey(apiKey, VIDEO_MODEL_ID);
      return result;
    } catch (error) {
      lastError = error;
      const status = getErrorStatus(error);
      if (isKeyRotationEligibleError(error)) {
        markGeminiKeyCooldown(apiKey, error, VIDEO_MODEL_ID, Date.now());
      }
      if (i < keys.length - 1 && (status === 400 || status === 401 || status === 403 || status === 429 || status >= 500 || isAuthKeyError(error) || isQuotaExhaustedError(error))) {
        continue;
      }
      if (isUsingUserGeminiKey(env) && (isAuthKeyError(error) || isQuotaExhaustedError(error))) {
        const userKeyErr = new Error(USER_KEY_INVALID_ERROR_MESSAGE);
        userKeyErr.status = 400;
        userKeyErr.userKeyInvalid = true;
        throw userKeyErr;
      }
      throw error;
    }
  }
  throw lastError || new Error(VIDEO_BILLING_REQUIRED_MESSAGE);
}

function decodeBase64ToBytes(base64) {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(base64, 'base64');
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function handleVideo(request, rawEnv, deps = {}) {
  const {
    createInteractionFn = null,
    getInteractionFn = null,
    fetchVideoUriFn = null
  } = deps;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  const env = withUserGeminiKey(request, rawEnv);

  if (request.method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch {
      return json({ ok: false, error: 'صيغة JSON في الطلب غير صالحة.' }, 400);
    }

    const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
    const image = normalizeIncomingVideoImage(body?.image);
    if (body?.image && !image) {
      return json({ ok: false, error: 'صيغة الصورة المرفقة غير مدعومة. استخدم PNG أو JPEG أو WebP.' }, 400);
    }
    if (!prompt && !image) {
      return json({ ok: false, error: 'يرجى كتابة وصف للفيديو أو إرفاق صورة لتحريكها.' }, 400);
    }
    if (prompt.length > 2000) {
      return json({ ok: false, error: 'وصف الفيديو طويل جداً (الحد الأقصى 2000 حرف).' }, 400);
    }

    const aspectRatio = normalizeVideoAspectRatio(body?.aspectRatio);
    const duration = normalizeVideoDuration(body?.duration);
    const interactionInput = buildVideoInteractionInput({
      prompt: prompt || DEFAULT_IMAGE_TO_VIDEO_PROMPT,
      image
    });

    const params = {
      model: VIDEO_MODEL_ID,
      input: interactionInput,
      background: true,
      store: true,
      response_format: {
        type: 'video',
        aspect_ratio: aspectRatio,
        duration
      }
    };

    try {
      let interaction;
      if (typeof createInteractionFn === 'function') {
        interaction = await createInteractionFn(params);
      } else {
        interaction = await runWithPrioritizedVideoKeys(env, async (apiKey) => {
          const ai = createGeminiClient(apiKey, { apiVersion: 'v1beta' });
          return ai.interactions.create(params);
        });
      }

      if (!interaction?.id) {
        return json({ ok: false, error: 'لم يُرجع الخادم معرف متابعة للعملية.' }, 502);
      }

      return json({
        ok: true,
        interactionId: interaction.id,
        status: interaction.status || 'in_progress',
        model: VIDEO_MODEL_ID,
        aspectRatio,
        duration
      }, 202);
    } catch (error) {
      if (error?.userKeyInvalid) {
        return json({ ok: false, errorCode: 'USER_KEY_INVALID', error: USER_KEY_INVALID_ERROR_MESSAGE }, 400);
      }
      if (error?.noKeys) {
        return json({ ok: false, errorCode: 'PAID_API_KEY_MISSING', error: VIDEO_NO_KEY_MESSAGE }, 502);
      }
      const formatted = formatVideoApiError(error);
      return json({ ok: false, errorCode: formatted.errorCode, error: formatted.message }, formatted.status);
    }
  }

  if (request.method === 'GET') {
    const url = new URL(request.url);
    const interactionId = url.searchParams.get('id')?.trim() || '';
    const wantsRaw = url.searchParams.get('raw') === '1';

    if (!isValidInteractionId(interactionId)) {
      return json({ ok: false, error: 'معرّف عملية الفيديو غير صالح.' }, 400);
    }

    try {
      let resultPayload;
      if (typeof getInteractionFn === 'function') {
        resultPayload = { interaction: await getInteractionFn(interactionId), apiKey: '' };
      } else {
        resultPayload = await runWithPrioritizedVideoKeys(env, async (apiKey) => {
          const ai = createGeminiClient(apiKey, { apiVersion: 'v1beta' });
          const interaction = await ai.interactions.get(interactionId);
          return { interaction, apiKey };
        });
      }

      const interaction = resultPayload?.interaction;
      const apiKey = resultPayload?.apiKey || '';
      const status = interaction?.status || 'in_progress';

      if (status === 'failed' || status === 'cancelled') {
        const rawErr = typeof interaction?.error === 'string'
          ? interaction.error
          : (typeof interaction?.error?.message === 'string' ? interaction.error.message : 'تعذر إكمال توليد الفيديو.');
        return json({
          ok: false,
          interactionId,
          status,
          error: sanitizeVideoErrorMessage(rawErr, 'تعذر إكمال توليد الفيديو.')
        }, 200);
      }

      if (status !== 'completed') {
        return json({
          ok: true,
          interactionId,
          status
        }, 200);
      }

      const videoPart = extractVideoFromInteraction(interaction);
      if (!videoPart) {
        return json({
          ok: false,
          interactionId,
          status: 'failed',
          error: 'اكتملت العملية بدون ملف فيديو قابل للتشغيل.'
        }, 502);
      }

      const mimeType = videoPart.mimeType || 'video/mp4';
      const videoUrl = `/api/video?id=${encodeURIComponent(interactionId)}&raw=1`;

      if (!wantsRaw) {
        return json({
          ok: true,
          interactionId,
          status: 'completed',
          mimeType,
          videoUrl
        }, 200);
      }

      if (videoPart.data) {
        const bytes = decodeBase64ToBytes(videoPart.data);
        return new Response(bytes, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': mimeType,
            'Content-Disposition': 'inline; filename="plus-ai-video.mp4"',
            'Cache-Control': 'private, max-age=3600'
          }
        });
      }

      if (videoPart.uri) {
        const fetchFn = typeof fetchVideoUriFn === 'function' ? fetchVideoUriFn : fetch;
        const upstream = await fetchFn(videoPart.uri, {
          headers: apiKey ? { 'x-goog-api-key': apiKey } : {}
        });
        if (!upstream.ok) {
          return json({ ok: false, error: 'تعذر تنزيل ملف الفيديو من الخادم المرجعي.' }, 502);
        }
        const upstreamBytes = await upstream.arrayBuffer();
        return new Response(upstreamBytes, {
          status: 200,
          headers: {
            ...CORS_HEADERS,
            'Content-Type': mimeType,
            'Content-Disposition': 'inline; filename="plus-ai-video.mp4"',
            'Cache-Control': 'private, max-age=3600'
          }
        });
      }

      return json({ ok: false, error: 'لم يتم العثور على بيانات الفيديو.' }, 502);
    } catch (error) {
      if (error?.userKeyInvalid) {
        return json({ ok: false, errorCode: 'USER_KEY_INVALID', error: USER_KEY_INVALID_ERROR_MESSAGE }, 400);
      }
      if (error?.noKeys) {
        return json({ ok: false, errorCode: 'PAID_API_KEY_MISSING', error: VIDEO_NO_KEY_MESSAGE }, 502);
      }
      const formatted = formatVideoApiError(error);
      return json({ ok: false, errorCode: formatted.errorCode, error: formatted.message }, formatted.status);
    }
  }

  return json({ ok: false, error: 'Method Not Allowed' }, 405);
}

export async function onRequest({ request, env }) {
  return handleVideo(request, env);
}
