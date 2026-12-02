// Offline mode: a small model that runs fully on the user's device (WebLLM + WebGPU).
// The model is downloaded once, kept in the browser cache, and used only when there is no internet.

// Many phone GPUs don't support 16-bit shaders (shader-f16), so we pick a model the device can run.
const MODEL_F16 = 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC';
const MODEL_F32 = 'Qwen2.5-0.5B-Instruct-q4f32_1-MLC';
const OFFLINE_ENABLED_KEY = 'zaka-plus-offline-model-enabled';
const OFFLINE_MODEL_KEY = 'zaka-plus-offline-model-id';

let lastOfflineError = '';
export function getLastOfflineError() {
  return lastOfflineError;
}

async function pickModelId() {
  try {
    const saved = localStorage.getItem(OFFLINE_MODEL_KEY);
    if (saved === MODEL_F16 || saved === MODEL_F32) return saved;
  } catch {
    // ignore
  }
  let modelId = MODEL_F32;
  try {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error('no-gpu-adapter');
    if (adapter.features && adapter.features.has('shader-f16')) modelId = MODEL_F16;
  } catch (err) {
    if (err?.message === 'no-gpu-adapter') throw err;
  }
  return modelId;
}

function rememberModelId(modelId) {
  try {
    localStorage.setItem(OFFLINE_MODEL_KEY, modelId);
  } catch {
    // ignore
  }
}

let enginePromise = null;
let webllmModulePromise = null;

// Loaded from a CDN (not bundled) so the project's lockfile stays unchanged.
// The service worker caches these files after the first load, so they also work offline.
const WEBLLM_URLS = [
  'https://cdn.jsdelivr.net/npm/@mlc-ai/web-llm@0.2.79/+esm',
  'https://esm.sh/@mlc-ai/web-llm@0.2.79'
];

function loadWebLLM() {
  if (!webllmModulePromise) {
    webllmModulePromise = (async () => {
      let lastErr = null;
      for (const url of WEBLLM_URLS) {
        try {
          return await import(/* @vite-ignore */ url);
        } catch (err) {
          lastErr = err;
        }
      }
      throw new Error(`library: ${lastErr?.message || lastErr}`);
    })().catch((err) => {
      webllmModulePromise = null;
      throw err;
    });
  }
  return webllmModulePromise;
}

// Download sources. If the default servers (Hugging Face / GitHub) are blocked or
// unreachable, we try mirrors.
const OFFLINE_SOURCE_KEY = 'zaka-plus-offline-model-source';
const SOURCES = ['default', 'mirror'];

function buildAppConfig(webllm, source) {
  const base = webllm.prebuiltAppConfig;
  if (source !== 'mirror') return base;
  return {
    ...base,
    model_list: base.model_list.map((m) => ({
      ...m,
      model: String(m.model).replace('https://huggingface.co/', 'https://hf-mirror.com/'),
      model_lib: String(m.model_lib).replace(
        'https://raw.githubusercontent.com/mlc-ai/binary-mlc-llm-libs/main/',
        'https://cdn.jsdelivr.net/gh/mlc-ai/binary-mlc-llm-libs@main/'
      )
    }))
  };
}

function getSavedSource() {
  try {
    const saved = localStorage.getItem(OFFLINE_SOURCE_KEY);
    return SOURCES.includes(saved) ? saved : 'default';
  } catch {
    return 'default';
  }
}

function setSavedSource(source) {
  try {
    if (source) localStorage.setItem(OFFLINE_SOURCE_KEY, source);
    else localStorage.removeItem(OFFLINE_SOURCE_KEY);
  } catch {
    // ignore
  }
}

export const OFFLINE_TEXT = {
  ar: {
    sectionTitle: 'الوضع بدون إنترنت',
    desc: 'نزّل نموذجاً صغيراً (بين 300 ميغا و1 غيغا حسب جهازك) يشتغل على جهازك حتى تكدر تسولف بدون إنترنت. أضعف من النموذج الأونلاين.',
    download: 'تحميل النموذج',
    downloading: 'جاري التحميل…',
    ready: 'جاهز ✓ يشتغل تلقائياً عند انقطاع النت',
    remove: 'حذف النموذج',
    unsupported: 'جهازك أو متصفحك لا يدعم WebGPU، لذلك الوضع بدون إنترنت غير متاح.',
    failed: 'فشل تحميل النموذج. تأكد من الإنترنت والمساحة وحاول مرة ثانية.',
    notReady: 'لا يوجد إنترنت. نزّل نموذج الوضع بدون إنترنت من الإعدادات حتى تكدر تسولف بدون نت.',
    badge: '📴 رد من النموذج المحلي (بدون إنترنت)',
    systemPrompt: 'أنت مساعد ذكي اسمك "ذكاء بلس" (Thaka Plus). مهمتك مساعدة المستخدمين والإجابة على أسئلتهم وإنجاز مهامهم بدقة واحترافية. عند سؤالك عن هويتك، أجب بأنك "ذكاء بلس". تعمل الآن بدون إنترنت على جهاز المستخدم، فأجب باللغة التي يكتب بها المستخدم وبإيجاز ووضوح.'
  },
  en: {
    sectionTitle: 'Offline mode',
    desc: 'Download a small model (300 MB to 1 GB depending on your device) that runs on your device so you can chat without internet. Weaker than the online model.',
    download: 'Download model',
    downloading: 'Downloading…',
    ready: 'Ready ✓ used automatically when you are offline',
    remove: 'Remove model',
    unsupported: 'Your device or browser does not support WebGPU, so offline mode is not available.',
    failed: 'Model download failed. Check your connection and storage, then try again.',
    notReady: 'You are offline. Download the offline model from Settings to chat without internet.',
    badge: '📴 Reply from the on-device model (offline)',
    systemPrompt: 'You are an intelligent assistant named "ذكاء بلس" (Thaka Plus). Your mission is to help users, answer their questions, and complete their tasks accurately and professionally. When asked about your identity, answer that you are "ذكاء بلس" (Thaka Plus). You are currently running offline on the user\'s device; reply in the user\'s language, briefly and clearly.'
  }
};

export function getOfflineText(langCode) {
  return OFFLINE_TEXT[langCode] || OFFLINE_TEXT.en;
}

export function isWebGPUSupported() {
  return typeof navigator !== 'undefined' && 'gpu' in navigator;
}

export function isOfflineModelEnabled() {
  try {
    return localStorage.getItem(OFFLINE_ENABLED_KEY) === '1';
  } catch {
    return false;
  }
}

function setOfflineModelEnabled(enabled) {
  try {
    if (enabled) localStorage.setItem(OFFLINE_ENABLED_KEY, '1');
    else localStorage.removeItem(OFFLINE_ENABLED_KEY);
  } catch {
    // storage unavailable: ignore
  }
}

export async function isOfflineModelDownloaded() {
  if (!isWebGPUSupported()) return false;
  try {
    const webllm = await loadWebLLM();
    return await webllm.hasModelInCache(await pickModelId(), buildAppConfig(webllm, getSavedSource()));
  } catch {
    return false;
  }
}

/** Downloads (first time) or loads from cache, then keeps the engine in memory. */
export function loadOfflineEngine(onProgress) {
  if (!isWebGPUSupported()) {
    return Promise.reject(new Error('webgpu-unsupported'));
  }
  if (!enginePromise) {
    lastOfflineError = '';
    enginePromise = (async () => {
      const webllm = await loadWebLLM();
      const modelId = await pickModelId();
      const saved = getSavedSource();
      const order = [saved, ...SOURCES.filter((src) => src !== saved)];
      const errors = [];
      for (const source of order) {
        try {
          const engine = await webllm.CreateMLCEngine(modelId, {
            appConfig: buildAppConfig(webllm, source),
            initProgressCallback: (report) => {
              if (typeof onProgress === 'function') {
                onProgress(Math.round((report?.progress || 0) * 100));
              }
            }
          });
          setSavedSource(source);
          rememberModelId(modelId);
          setOfflineModelEnabled(true);
          return engine;
        } catch (err) {
          errors.push(`${source}: ${err?.message || err}`);
        }
      }
      throw new Error(errors.join(' | '));
    })().catch((err) => {
      enginePromise = null;
      lastOfflineError = String(err?.message || err || '').slice(0, 300);
      throw err;
    });
  }
  return enginePromise;
}

export async function deleteOfflineModel() {
  setOfflineModelEnabled(false);
  if (enginePromise) {
    try {
      const engine = await enginePromise;
      await engine.unload();
    } catch {
      // ignore
    }
    enginePromise = null;
  }
  try {
    const webllm = await loadWebLLM();
    await webllm.deleteModelAllInfoInCache(await pickModelId(), buildAppConfig(webllm, getSavedSource()));
  } catch {
    // ignore
  }
  try {
    localStorage.removeItem(OFFLINE_MODEL_KEY);
  } catch {
    // ignore
  }
  setSavedSource('');
}

/**
 * Generates a reply on-device.
 * history: [{ role: 'user' | 'assistant', content: string }]
 * onToken: called with the full text so far, for live streaming in the UI.
 */
export async function generateOfflineReply(history, { langCode, onToken } = {}) {
  const engine = await loadOfflineEngine();
  const text = getOfflineText(langCode);
  const messages = [
    { role: 'system', content: text.systemPrompt },
    ...history
      .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
      .slice(-8)
      .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }))
  ];

  const stream = await engine.chat.completions.create({
    messages,
    stream: true,
    temperature: 0.7,
    max_tokens: 768
  });

  let reply = '';
  for await (const chunk of stream) {
    const delta = chunk?.choices?.[0]?.delta?.content || '';
    if (delta) {
      reply += delta;
      if (typeof onToken === 'function') onToken(reply);
    }
  }
  return reply.trim();
}
