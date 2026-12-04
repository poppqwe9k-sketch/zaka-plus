import {
  createGeminiClient,
  getGeminiApiKeys,
  runWithRotatedGeminiKeys,
  sanitizeSecretFromErrorMessage,
  withUserGeminiKey
} from '../lib/geminiKeys.js';

export const POLLINATIONS_IMAGE_BASE = 'https://image.pollinations.ai/prompt';
export const MYMEMORY_TRANSLATE_URL = 'https://api.mymemory.translated.net/get';
export const LEONARDO_GENERATIONS_URL = 'https://cloud.leonardo.ai/api/rest/v1/generations';
export const DEFAULT_IMAGE_MODEL = 'flux';
export const PROMPT_QUALITY_SUFFIX = ', wide angle shot, high quality, detailed';
const IMAGE_PROMPT_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite'];
const UNAVAILABLE_IMAGE_MODELS = new Set();

export const IMAGE_STYLE_SUFFICES = {
  auto: PROMPT_QUALITY_SUFFIX,
  vision: ', photorealistic, ultra detailed, 8k uhd, sharp focus, studio lighting, Leonardo Vision XL style',
  kino: ', cinematic film still, dramatic lighting, anamorphic lens, rich color grading, Leonardo Kino XL style',
  anime: ', vibrant anime illustration, clean lineart, cel shaded, highly detailed background, Leonardo Anime XL style',
  '3d': ', 3d octane render, volumetric lighting, smooth materials, ultra detailed',
  art: ', masterpiece digital painting, concept art, intricate brushstrokes, rich atmosphere'
};

export const IMAGE_SIZE_PRESETS = {
  '1:1': { width: 768, height: 768 },
  '16:9': { width: 1024, height: 576 },
  '9:16': { width: 576, height: 1024 }
};

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, X-User-Gemini-Key',
  'Access-Control-Max-Age': '86400',
  'Cache-Control': 'no-store'
};

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json; charset=utf-8' }
  });
}

export function resolveImageDimensions(aspectRatio = '1:1') {
  return IMAGE_SIZE_PRESETS[aspectRatio] || IMAGE_SIZE_PRESETS['1:1'];
}

export function buildPollinationsUrl(englishPrompt, {
  width = 768,
  height = 768,
  model = DEFAULT_IMAGE_MODEL,
  nologo = true,
  seed = Math.floor(Math.random() * 100000)
} = {}) {
  const cleanPrompt = typeof englishPrompt === 'string' ? englishPrompt.trim() : '';
  const encodedPrompt = encodeURIComponent(cleanPrompt);
  const safeSeed = Number.isFinite(Number(seed)) ? Math.floor(Number(seed)) : Math.floor(Math.random() * 100000);
  return `${POLLINATIONS_IMAGE_BASE}/${encodedPrompt}?width=${width}&height=${height}&model=${encodeURIComponent(model)}&nologo=${nologo ? 'true' : 'false'}&seed=${safeSeed}`;
}

function appendQualitySuffix(promptText, style = 'auto') {
  const normalized = String(promptText || '').replace(/[.،!]+$/u, '').trim();
  if (!normalized) return '';
  const styleKey = typeof style === 'string' && IMAGE_STYLE_SUFFICES[style] ? style : 'auto';
  const suffix = IMAGE_STYLE_SUFFICES[styleKey];
  if (styleKey === 'auto' && normalized.toLowerCase().includes('wide angle shot')) {
    return normalized;
  }
  return `${normalized}${suffix}`;
}

export async function translatePromptWithMyMemory(userPrompt, fetchImpl = fetch, style = 'auto') {
  const cleanPrompt = typeof userPrompt === 'string' ? userPrompt.trim() : '';
  if (!cleanPrompt) return '';

  const hasArabic = /[\u0600-\u06FF]/.test(cleanPrompt);
  let translatedText = cleanPrompt;

  if (hasArabic) {
    try {
      const url = `${MYMEMORY_TRANSLATE_URL}?q=${encodeURIComponent(cleanPrompt)}&langpair=ar|en`;
      const response = await fetchImpl(url, { method: 'GET' });
      if (response.ok) {
        const data = await response.json().catch(() => null);
        const candidate = typeof data?.responseData?.translatedText === 'string'
          ? data.responseData.translatedText.trim()
          : '';
        if (candidate) {
          translatedText = candidate;
        }
      }
    } catch {
      // Fall back to original prompt if translation service fails.
    }
  }

  return appendQualitySuffix(translatedText, style);
}

function isUnavailableImageModelError(error) {
  const status = typeof error?.status === 'number' ? error.status : 0;
  if (status === 404) return true;
  const msg = (error instanceof Error ? error.message : String(error || '')).toLowerCase();
  return msg.includes('no longer available') || msg.includes('not_found') || msg.includes('not found');
}

export async function translatePromptWithGemini(userPrompt, {
  env = (typeof process !== 'undefined' && process.env ? process.env : {}),
  generateFn = null,
  style = 'auto'
} = {}) {
  const cleanPrompt = typeof userPrompt === 'string' ? userPrompt.trim() : '';
  if (!cleanPrompt) return '';

  const keys = getGeminiApiKeys(env);
  if (keys.length === 0) return '';

  const isCustomGenerateFn = typeof generateFn === 'function';
  const candidates = isCustomGenerateFn
    ? IMAGE_PROMPT_MODELS
    : IMAGE_PROMPT_MODELS.filter((m) => !UNAVAILABLE_IMAGE_MODELS.has(m));
  const modelList = candidates.length ? candidates : IMAGE_PROMPT_MODELS;

  const systemInstruction = 'Translate and refine the user image request into ONE concise, vivid English text-to-image prompt. Preserve exact counts (e.g. "10 people"), subjects, and setting accurately. Output only the English prompt with no quotes or markdown.';

  for (const model of modelList) {
    try {
      const englishText = await runWithRotatedGeminiKeys(env, async ({ apiKey }) => {
        const invoke = isCustomGenerateFn
          ? () => generateFn({ model, prompt: cleanPrompt, apiKey, systemInstruction })
          : () => createGeminiClient(apiKey).models.generateContent({
              model,
              contents: [{ role: 'user', parts: [{ text: cleanPrompt }] }],
              config: { systemInstruction }
            });

        const response = isCustomGenerateFn
          ? await invoke()
          : await Promise.race([
              invoke(),
              new Promise((_, reject) => setTimeout(() => {
                const err = new Error('Image prompt translation timed out');
                err.status = 504;
                reject(err);
              }, 6000))
            ]);

        const text = typeof response?.text === 'string' ? response.text.trim() : '';
        if (!text) {
          throw new Error('Empty image prompt translation from Gemini');
        }
        return text.replace(/^["'`]+|["'`]+$/g, '').trim();
      }, { model });

      if (englishText) {
        return {
          promptModel: model,
          rawText: englishText,
          englishPrompt: appendQualitySuffix(englishText, style)
        };
      }
    } catch (error) {
      if (!isCustomGenerateFn && isUnavailableImageModelError(error)) {
        UNAVAILABLE_IMAGE_MODELS.add(model);
        continue;
      }
      continue;
    }
  }

  return null;
}

async function tryLeonardoGeneration({
  englishPrompt,
  width,
  height,
  env,
  fetchImpl = fetch
}) {
  const leonardoKey = typeof env?.LEONARDO_API_KEY === 'string' ? env.LEONARDO_API_KEY.trim() : '';
  if (!leonardoKey) return null;

  try {
    const createRes = await fetchImpl(LEONARDO_GENERATIONS_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${leonardoKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify({
        prompt: englishPrompt,
        width,
        height,
        num_images: 1,
        alchemy: true
      })
    });
    if (!createRes.ok) return null;
    const createData = await createRes.json().catch(() => null);
    const generationId = createData?.sdGenerationJob?.generationId;
    if (!generationId) return null;

    for (let attempt = 0; attempt < 12; attempt += 1) {
      await new Promise((r) => setTimeout(r, 1500));
      const pollRes = await fetchImpl(`${LEONARDO_GENERATIONS_URL}/${encodeURIComponent(generationId)}`, {
        headers: {
          Authorization: `Bearer ${leonardoKey}`,
          Accept: 'application/json'
        }
      });
      if (!pollRes.ok) continue;
      const pollData = await pollRes.json().catch(() => null);
      const gen = pollData?.generations_by_pk;
      const imageUrl = gen?.generated_images?.[0]?.url;
      if (imageUrl) {
        return { imageUrl, provider: 'leonardo', model: 'leonardo-phoenix' };
      }
      if (gen?.status === 'FAILED') return null;
    }
  } catch {
    return null;
  }
  return null;
}

export async function generatePollinationsImage({
  prompt,
  env = (typeof process !== 'undefined' && process.env ? process.env : {}),
  fetchImpl = fetch,
  translatePrompt,
  generateFn = null,
  seed = Math.floor(Math.random() * 100000),
  model = DEFAULT_IMAGE_MODEL,
  style = 'auto',
  aspectRatio = '1:1'
}) {
  const cleanInput = typeof prompt === 'string' ? prompt.trim() : '';
  if (!cleanInput) {
    const err = new Error('يرجى كتابة وصف واضح للصورة.');
    err.status = 400;
    throw err;
  }

  const normalizedStyle = typeof style === 'string' && IMAGE_STYLE_SUFFICES[style] ? style : 'auto';
  const { width, height } = resolveImageDimensions(aspectRatio);

  let englishPrompt = '';
  let promptModel = null;
  let promptChars = 0;
  if (typeof translatePrompt === 'function') {
    englishPrompt = (await translatePrompt(cleanInput, fetchImpl)) || '';
  } else {
    const geminiResult = await translatePromptWithGemini(cleanInput, {
      env,
      generateFn,
      style: normalizedStyle
    });
    if (geminiResult && geminiResult.englishPrompt) {
      englishPrompt = geminiResult.englishPrompt;
      promptModel = geminiResult.promptModel || null;
      promptChars = cleanInput.length + (geminiResult.rawText ? geminiResult.rawText.length : 0);
    }
    if (!englishPrompt) {
      englishPrompt = await translatePromptWithMyMemory(cleanInput, fetchImpl, normalizedStyle);
    }
  }

  englishPrompt = (englishPrompt || appendQualitySuffix(cleanInput, normalizedStyle)).trim();
  const safeSeed = Number.isFinite(Number(seed)) ? Math.floor(Number(seed)) : Math.floor(Math.random() * 100000);

  const leonardoResult = await tryLeonardoGeneration({
    englishPrompt,
    width,
    height,
    env,
    fetchImpl
  });

  if (leonardoResult?.imageUrl) {
    return {
      imageUrl: leonardoResult.imageUrl,
      englishPrompt,
      seed: safeSeed,
      model: leonardoResult.model,
      provider: 'leonardo',
      style: normalizedStyle,
      width,
      height,
      ...(promptModel ? { promptModel, promptChars } : {})
    };
  }

  const imageUrl = buildPollinationsUrl(englishPrompt, {
    width,
    height,
    model,
    nologo: true,
    seed: safeSeed
  });

  return {
    imageUrl,
    englishPrompt,
    seed: safeSeed,
    model,
    provider: 'pollinations',
    style: normalizedStyle,
    width,
    height,
    ...(promptModel ? { promptModel, promptChars } : {})
  };
}

export async function onRequestPost({
  request,
  env: rawEnv = (typeof process !== 'undefined' && process.env ? process.env : {}),
  fetchImpl = fetch,
  translatePrompt,
  generateFn = null,
  seed
}) {
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  const env = withUserGeminiKey(request, rawEnv);
  if (request.method !== 'POST') {
    return json({ error: 'يرجى استخدام POST لتوليد الصور.' }, 405);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'تعذر قراءة الطلب؛ يجب أن يكون JSON صالحاً.' }, 400);
  }

  const prompt = typeof body?.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt || prompt.length > 4000) {
    return json({ error: 'يرجى كتابة وصف مناسب للصورة.' }, 400);
  }

  const style = typeof body?.style === 'string' ? body.style.trim() : 'auto';
  const aspectRatio = typeof body?.aspectRatio === 'string' ? body.aspectRatio.trim() : '1:1';
  const requestSeed = seed ?? (Number.isFinite(Number(body?.seed)) ? Number(body?.seed) : undefined);

  try {
    const result = await generatePollinationsImage({
      prompt,
      env,
      fetchImpl,
      translatePrompt,
      generateFn,
      seed: requestSeed,
      style,
      aspectRatio
    });
    return json(result, 200);
  } catch (error) {
    const status = typeof error?.status === 'number' && error.status >= 400 ? error.status : 503;
    const rawMsg = error instanceof Error ? sanitizeSecretFromErrorMessage(error.message) : '';
    const isTechnical = !rawMsg || rawMsg.trim().startsWith('{') || /googleapis\.com|RESOURCE_EXHAUSTED|Quota exceeded|Error\s*\d{3}/i.test(rawMsg);
    return json(
      {
        error: isTechnical ? 'نواجه ضغطًا بسيطًا، تعذر توليد الصورة الآن.' : rawMsg
      },
      status >= 500 ? 503 : status
    );
  }
}
