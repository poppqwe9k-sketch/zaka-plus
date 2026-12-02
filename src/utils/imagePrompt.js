export const IMAGE_REQUEST_PATTERN = /(?:^|\s)(?:ارسم(?:لي|\s+لي)?|صمم(?:\s+لي)?\s+صورة|ولد(?:\s+لي)?\s+صورة|أنشئ(?:\s+لي)?\s+صورة|انشئ(?:\s+لي)?\s+صورة|اصنع(?:\s+لي)?\s+صورة|(?:أعطني|اعطني|أريد|اريد|هات)\s+صورة|(?:توليد|إنشاء|انشاء)\s+صورة|generate\s+(?:an?\s+)?image|create\s+(?:an?\s+)?image|draw\s+(?:me\s+)?(?:an?\s+)?(?:image|picture))(?:\s|$)|^صورة(?:\s+لي|\s+ل)?\s+/i;

const MYMEMORY_TRANSLATE_URL = 'https://api.mymemory.translated.net/get';

export const IMAGE_STYLE_OPTIONS = [
  { id: 'auto', labelAr: 'تلقائي (Flux)', labelEn: 'Auto (Flux)', suffix: ', wide angle shot, high quality, detailed' },
  { id: 'vision', labelAr: 'واقعي (Vision)', labelEn: 'Vision XL', suffix: ', photorealistic, ultra detailed, 8k uhd, sharp focus, studio lighting, Leonardo Vision XL style' },
  { id: 'kino', labelAr: 'سينمائي (Kino)', labelEn: 'Kino XL', suffix: ', cinematic film still, dramatic lighting, anamorphic lens, rich color grading, Leonardo Kino XL style' },
  { id: 'anime', labelAr: 'أنمي (Anime)', labelEn: 'Anime XL', suffix: ', vibrant anime illustration, clean lineart, cel shaded, highly detailed background, Leonardo Anime XL style' },
  { id: '3d', labelAr: 'ثلاثي الأبعاد 3D', labelEn: '3D Render', suffix: ', 3d octane render, volumetric lighting, smooth materials, ultra detailed' },
  { id: 'art', labelAr: 'فن رقمي', labelEn: 'Digital Art', suffix: ', masterpiece digital painting, concept art, intricate brushstrokes, rich atmosphere' }
];

export const IMAGE_SIZE_OPTIONS = [
  { id: '1:1', labelAr: 'مربع 1:1', labelEn: 'Square 1:1', width: 768, height: 768 },
  { id: '16:9', labelAr: 'أفقي 16:9', labelEn: 'Wide 16:9', width: 1024, height: 576 },
  { id: '9:16', labelAr: 'عمودي 9:16', labelEn: 'Tall 9:16', width: 576, height: 1024 }
];

function findImageStyle(styleId) {
  return IMAGE_STYLE_OPTIONS.find((item) => item.id === styleId) || IMAGE_STYLE_OPTIONS[0];
}

function findImageSize(aspectRatio) {
  return IMAGE_SIZE_OPTIONS.find((item) => item.id === aspectRatio) || IMAGE_SIZE_OPTIONS[0];
}

export function isImageGenerationRequest(text) {
  return typeof text === 'string' && IMAGE_REQUEST_PATTERN.test(text.trim());
}

export function buildPollinationsImageUrl(englishPrompt, {
  width = 768,
  height = 768,
  model = 'flux',
  nologo = true,
  seed = Math.floor(Math.random() * 100000)
} = {}) {
  const cleanPrompt = typeof englishPrompt === 'string' ? englishPrompt.trim() : '';
  const safeSeed = Number.isFinite(Number(seed)) ? Math.floor(Number(seed)) : Math.floor(Math.random() * 100000);
  return `https://image.pollinations.ai/prompt/${encodeURIComponent(cleanPrompt)}?width=${width}&height=${height}&model=${encodeURIComponent(model)}&nologo=${nologo ? 'true' : 'false'}&seed=${safeSeed}`;
}

export async function translateArabicPromptFree(prompt, fetchImpl = fetch, styleId = 'auto') {
  const cleanPrompt = typeof prompt === 'string' ? prompt.trim() : '';
  if (!cleanPrompt) return '';

  const hasArabic = /[\u0600-\u06FF]/.test(cleanPrompt);
  let translatedText = cleanPrompt;

  if (hasArabic) {
    try {
      const response = await fetchImpl(
        `${MYMEMORY_TRANSLATE_URL}?q=${encodeURIComponent(cleanPrompt)}&langpair=ar|en`,
        { method: 'GET' }
      );
      if (response.ok) {
        const data = await response.json().catch(() => null);
        const candidate = typeof data?.responseData?.translatedText === 'string'
          ? data.responseData.translatedText.trim()
          : '';
        if (candidate) translatedText = candidate;
      }
    } catch {
      // Fall back to original text if translation fails.
    }
  }

  const styleMeta = findImageStyle(styleId);
  return `${translatedText.replace(/[.،!]+$/u, '').trim()}${styleMeta.suffix}`;
}

export async function generateImageViaApi(prompt, optionsOrFetch = {}, maybeFetch = fetch) {
  const cleanPrompt = typeof prompt === 'string' ? prompt.trim() : '';
  if (!cleanPrompt) {
    throw new Error('يرجى كتابة وصف واضح للصورة.');
  }

  const isFetchArg = typeof optionsOrFetch === 'function';
  const options = isFetchArg ? {} : (optionsOrFetch && typeof optionsOrFetch === 'object' ? optionsOrFetch : {});
  const fetchImpl = isFetchArg ? optionsOrFetch : maybeFetch;

  const style = typeof options.style === 'string' ? options.style : 'auto';
  const aspectRatio = typeof options.aspectRatio === 'string' ? options.aspectRatio : '1:1';
  const sizeMeta = findImageSize(aspectRatio);
  const customSeed = Number.isFinite(Number(options.seed)) ? Math.floor(Number(options.seed)) : undefined;

  const requestBody = {
    prompt: cleanPrompt,
    ...(style !== 'auto' ? { style } : {}),
    ...(aspectRatio !== '1:1' ? { aspectRatio } : {}),
    ...(customSeed !== undefined ? { seed: customSeed } : {})
  };

  try {
    const response = await fetchImpl('/api/image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });

    const data = await response.json().catch(() => ({}));
    if (response.ok && typeof data?.imageUrl === 'string' && data.imageUrl) {
      return {
        imageUrl: data.imageUrl,
        englishPrompt: data.englishPrompt || cleanPrompt,
        seed: data.seed ?? (customSeed ?? Math.floor(Math.random() * 100000)),
        model: data.model || 'flux',
        provider: data.provider || 'pollinations',
        style: data.style || style,
        width: data.width || sizeMeta.width,
        height: data.height || sizeMeta.height,
        promptModel: typeof data.promptModel === 'string' ? data.promptModel : null,
        promptChars: Number.isFinite(Number(data.promptChars)) ? Math.max(0, Math.floor(Number(data.promptChars))) : 0
      };
    }
  } catch {
    // Fall back to direct free MyMemory + Pollinations flow.
  }

  const englishPrompt = await translateArabicPromptFree(cleanPrompt, fetchImpl, style);
  const seed = customSeed ?? Math.floor(Math.random() * 100000);
  return {
    imageUrl: buildPollinationsImageUrl(englishPrompt, {
      width: sizeMeta.width,
      height: sizeMeta.height,
      model: 'flux',
      seed
    }),
    englishPrompt,
    seed,
    model: 'flux',
    provider: 'pollinations',
    style,
    width: sizeMeta.width,
    height: sizeMeta.height
  };
}
