export const VIDEO_MODEL_ID = 'gemini-omni-1.2-flash';
export const VIDEO_POLL_INTERVAL_MS = 10000;
export const VIDEO_MAX_WAIT_MS = 10 * 60 * 1000;

export const VIDEO_ASPECT_RATIOS = ['16:9', '9:16'];
export const DEFAULT_VIDEO_ASPECT_RATIO = '16:9';

export const VIDEO_DURATION_OPTIONS = ['5s', '8s', '10s', '15s'];
export const DEFAULT_VIDEO_DURATION = '10s';

export const DEFAULT_IMAGE_TO_VIDEO_PROMPT = 'Animate this image with smooth, natural cinematic motion.';

const ALLOWED_VIDEO_IMAGE_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp'
]);

const VALID_INTERACTION_ID_RE = /^[A-Za-z0-9_.:-]{4,220}$/;

export function normalizeVideoAspectRatio(value) {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '9:16' || trimmed === '16:9') {
      return trimmed;
    }
  }
  return DEFAULT_VIDEO_ASPECT_RATIO;
}

export function normalizeVideoDuration(value) {
  if (typeof value === 'string') {
    const trimmed = value.trim().toLowerCase();
    if (VIDEO_DURATION_OPTIONS.includes(trimmed)) {
      return trimmed;
    }
    const numeric = /^(\d{1,2})s?$/.exec(trimmed);
    if (numeric) {
      const sec = Math.max(3, Math.min(15, Number(numeric[1])));
      return `${sec}s`;
    }
  } else if (typeof value === 'number' && Number.isFinite(value)) {
    const sec = Math.max(3, Math.min(15, Math.round(value)));
    return `${sec}s`;
  }
  return DEFAULT_VIDEO_DURATION;
}

export function isValidInteractionId(value) {
  return typeof value === 'string' && VALID_INTERACTION_ID_RE.test(value.trim());
}

export function parseDataUrlImage(dataUrl) {
  if (typeof dataUrl !== 'string') return null;
  const trimmed = dataUrl.trim();
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/.exec(trimmed);
  if (!match) return null;
  const mimeType = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  if (!ALLOWED_VIDEO_IMAGE_MIMES.has(mimeType)) return null;
  const data = match[2];
  if (!data || data.length < 16) return null;
  return { mimeType, data };
}

export function extractImageAttachmentForVideo(attachments = []) {
  if (!Array.isArray(attachments)) return null;
  for (const att of attachments) {
    if (!att || typeof att !== 'object') continue;
    const rawMime = typeof att.mimeType === 'string' ? att.mimeType.trim().toLowerCase() : '';
    const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
    if (typeof att.data === 'string' && att.data.startsWith('data:')) {
      const parsed = parseDataUrlImage(att.data);
      if (parsed) {
        return {
          ...parsed,
          name: typeof att.name === 'string' ? att.name.trim().slice(0, 140) : 'image'
        };
      }
    } else if (ALLOWED_VIDEO_IMAGE_MIMES.has(normalizedMime) && typeof att.data === 'string' && att.data.trim()) {
      return {
        mimeType: normalizedMime,
        data: att.data.trim(),
        name: typeof att.name === 'string' ? att.name.trim().slice(0, 140) : 'image'
      };
    }
  }
  return null;
}

export function normalizeIncomingVideoImage(rawImage) {
  if (!rawImage || typeof rawImage !== 'object') return null;
  if (typeof rawImage.data === 'string' && rawImage.data.startsWith('data:')) {
    return parseDataUrlImage(rawImage.data);
  }
  const rawMime = typeof rawImage.mimeType === 'string'
    ? rawImage.mimeType.trim().toLowerCase()
    : (typeof rawImage.mime_type === 'string' ? rawImage.mime_type.trim().toLowerCase() : '');
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  if (!ALLOWED_VIDEO_IMAGE_MIMES.has(mimeType)) return null;
  const data = typeof rawImage.data === 'string' ? rawImage.data.replace(/\s+/g, '') : '';
  if (!data || data.length < 16 || data.length > 20 * 1024 * 1024) return null;
  return { mimeType, data };
}

export function buildVideoInteractionInput({ prompt = '', image = null } = {}) {
  const cleanPrompt = typeof prompt === 'string' ? prompt.trim() : '';
  const cleanImage = normalizeIncomingVideoImage(image);
  if (cleanImage) {
    return [
      {
        type: 'image',
        mime_type: cleanImage.mimeType,
        data: cleanImage.data
      },
      {
        type: 'text',
        text: cleanPrompt || DEFAULT_IMAGE_TO_VIDEO_PROMPT
      }
    ];
  }
  return cleanPrompt;
}

export function extractVideoFromInteraction(interaction) {
  if (!interaction || typeof interaction !== 'object') return null;

  const direct = interaction.output_video;
  if (direct && typeof direct === 'object') {
    const data = typeof direct.data === 'string' && direct.data.trim() ? direct.data.trim() : '';
    const uri = typeof direct.uri === 'string' && direct.uri.trim() ? direct.uri.trim() : '';
    if (data || uri) {
      return {
        data,
        uri,
        mimeType: typeof direct.mime_type === 'string' && direct.mime_type.trim()
          ? direct.mime_type.trim()
          : 'video/mp4'
      };
    }
  }

  const steps = Array.isArray(interaction.steps) ? interaction.steps : [];
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    const step = steps[i];
    if (!step || step.type !== 'model_output' || !Array.isArray(step.content)) continue;
    const videoContent = step.content.find((item) => item?.type === 'video' && (item.data || item.uri));
    if (videoContent) {
      return {
        data: typeof videoContent.data === 'string' ? videoContent.data.trim() : '',
        uri: typeof videoContent.uri === 'string' ? videoContent.uri.trim() : '',
        mimeType: typeof videoContent.mime_type === 'string' && videoContent.mime_type.trim()
          ? videoContent.mime_type.trim()
          : 'video/mp4'
      };
    }
  }

  return null;
}

export function formatVideoElapsedTime(elapsedMs = 0) {
  const totalSec = Math.max(0, Math.floor((Number(elapsedMs) || 0) / 1000));
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function sanitizeVideoTask(rawTask, { forFirestore = false } = {}) {
  if (!rawTask || typeof rawTask !== 'object') return null;

  const status = rawTask.status === 'submitting'
    || rawTask.status === 'polling'
    || rawTask.status === 'completed'
    || rawTask.status === 'failed'
    || rawTask.status === 'cancelled'
    ? rawTask.status
    : 'completed';

  const interactionId = isValidInteractionId(rawTask.interactionId)
    ? rawTask.interactionId.trim()
    : '';

  const prompt = typeof rawTask.prompt === 'string' ? rawTask.prompt.trim().slice(0, 2000) : '';
  const aspectRatio = normalizeVideoAspectRatio(rawTask.aspectRatio);
  const duration = normalizeVideoDuration(rawTask.duration);
  const mimeType = typeof rawTask.mimeType === 'string' && rawTask.mimeType.startsWith('video/')
    ? rawTask.mimeType.slice(0, 60)
    : 'video/mp4';

  const sanitized = {
    interactionId,
    prompt,
    aspectRatio,
    duration,
    status: forFirestore && (status === 'submitting' || status === 'polling') ? 'cancelled' : status,
    model: typeof rawTask.model === 'string' && rawTask.model.trim()
      ? rawTask.model.trim().slice(0, 80)
      : VIDEO_MODEL_ID,
    mimeType,
    hasImageInput: Boolean(rawTask.hasImageInput),
    pollCount: Number.isFinite(Number(rawTask.pollCount)) ? Math.max(0, Math.floor(Number(rawTask.pollCount))) : 0,
    createdAt: Number.isFinite(Number(rawTask.createdAt)) ? Math.max(0, Math.floor(Number(rawTask.createdAt))) : Date.now(),
    ...(Number.isFinite(Number(rawTask.completedAt))
      ? { completedAt: Math.max(0, Math.floor(Number(rawTask.completedAt))) }
      : {}),
    ...(typeof rawTask.errorMessage === 'string' && rawTask.errorMessage.trim()
      ? { errorMessage: rawTask.errorMessage.trim().slice(0, 600) }
      : {})
  };

  if (!forFirestore && typeof rawTask.videoUrl === 'string' && rawTask.videoUrl.trim()) {
    const url = rawTask.videoUrl.trim();
    if (url.startsWith('/api/video') || url.startsWith('blob:') || url.startsWith('https://')) {
      sanitized.videoUrl = url;
    }
  }

  return sanitized;
}
