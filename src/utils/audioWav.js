export const TTS_PRESET_VOICES = [
  { id: 'Kore', labelAr: 'كوري — متزن وواضح', labelEn: 'Kore — Balanced & Clear' },
  { id: 'Puck', labelAr: 'باك — حيوي ومشرق', labelEn: 'Puck — Bright & Lively' },
  { id: 'Charon', labelAr: 'كارون — عميق وهادئ', labelEn: 'Charon — Deep & Calm' },
  { id: 'Fenrir', labelAr: 'فنرير — قوي وحازم', labelEn: 'Fenrir — Bold & Crisp' },
  { id: 'Zephyr', labelAr: 'زفير — لطيف وسلس', labelEn: 'Zephyr — Warm & Smooth' }
];

export const DEFAULT_TTS_VOICE = 'Kore';
export const DEFAULT_SECOND_TTS_VOICE = 'Puck';
export const DEFAULT_TTS_SAMPLE_RATE = 24000;
export const TTS_VOICE_STORAGE_KEY = 'plus-ai-tts-voice-v1';
export const TTS_SECOND_VOICE_STORAGE_KEY = 'plus-ai-tts-second-voice-v1';
export const TTS_VOICE_CHANGE_EVENT = 'plus-ai-tts-voice-change';
const APP_SETTINGS_KEY_REF = 'plus-ai-settings-v2';
const ALLOWED_TTS_VOICE_IDS = new Set(TTS_PRESET_VOICES.map((voice) => voice.id));

export function isValidTtsVoice(voiceId) {
  return typeof voiceId === 'string' && ALLOWED_TTS_VOICE_IDS.has(voiceId);
}

export function normalizeTtsVoiceId(voiceId, fallback = DEFAULT_TTS_VOICE) {
  if (isValidTtsVoice(voiceId)) return voiceId;
  return isValidTtsVoice(fallback) ? fallback : DEFAULT_TTS_VOICE;
}

export function pickDistinctSecondVoice(primaryVoice = DEFAULT_TTS_VOICE) {
  if (primaryVoice === DEFAULT_SECOND_TTS_VOICE) {
    return DEFAULT_TTS_VOICE;
  }
  return DEFAULT_SECOND_TTS_VOICE;
}

function getSafeStorage(storage) {
  if (storage && typeof storage.getItem === 'function' && typeof storage.setItem === 'function') {
    return storage;
  }
  try {
    if (typeof localStorage !== 'undefined' && typeof localStorage.getItem === 'function') {
      return localStorage;
    }
  } catch {
    // Ignore storage access errors in restricted contexts.
  }
  return null;
}

function syncVoiceIntoAppSettings(targetStorage, patch) {
  if (!targetStorage || !patch) return;
  try {
    const rawSettings = targetStorage.getItem(APP_SETTINGS_KEY_REF);
    if (!rawSettings) return;
    const parsed = JSON.parse(rawSettings);
    if (!parsed || typeof parsed !== 'object') return;
    targetStorage.setItem(APP_SETTINGS_KEY_REF, JSON.stringify({ ...parsed, ...patch }));
  } catch {
    // Ignore settings sync errors.
  }
}

export function loadSavedTtsVoice(storage = null) {
  const targetStorage = getSafeStorage(storage);
  if (!targetStorage) return DEFAULT_TTS_VOICE;
  try {
    const stored = targetStorage.getItem(TTS_VOICE_STORAGE_KEY);
    if (isValidTtsVoice(stored)) {
      return stored;
    }
    const rawSettings = targetStorage.getItem(APP_SETTINGS_KEY_REF);
    if (rawSettings) {
      const parsed = JSON.parse(rawSettings);
      if (isValidTtsVoice(parsed?.ttsVoice)) {
        targetStorage.setItem(TTS_VOICE_STORAGE_KEY, parsed.ttsVoice);
        return parsed.ttsVoice;
      }
    }
  } catch {
    // Ignore storage read errors.
  }
  return DEFAULT_TTS_VOICE;
}

export function saveTtsVoice(voiceId, storage = null) {
  const normalized = normalizeTtsVoiceId(voiceId, DEFAULT_TTS_VOICE);
  const targetStorage = getSafeStorage(storage);
  if (targetStorage) {
    try {
      targetStorage.setItem(TTS_VOICE_STORAGE_KEY, normalized);
      syncVoiceIntoAppSettings(targetStorage, { ttsVoice: normalized });
    } catch {
      // Ignore storage write errors.
    }
  }
  return normalized;
}

export function loadSavedSecondTtsVoice(primaryVoice = DEFAULT_TTS_VOICE, storage = null) {
  const safePrimary = normalizeTtsVoiceId(primaryVoice, DEFAULT_TTS_VOICE);
  const targetStorage = getSafeStorage(storage);
  if (targetStorage) {
    try {
      const stored = targetStorage.getItem(TTS_SECOND_VOICE_STORAGE_KEY);
      if (isValidTtsVoice(stored) && stored !== safePrimary) {
        return stored;
      }
      const rawSettings = targetStorage.getItem(APP_SETTINGS_KEY_REF);
      if (rawSettings) {
        const parsed = JSON.parse(rawSettings);
        if (isValidTtsVoice(parsed?.ttsSecondVoice) && parsed.ttsSecondVoice !== safePrimary) {
          targetStorage.setItem(TTS_SECOND_VOICE_STORAGE_KEY, parsed.ttsSecondVoice);
          return parsed.ttsSecondVoice;
        }
      }
    } catch {
      // Ignore storage read errors.
    }
  }
  return pickDistinctSecondVoice(safePrimary);
}

export function saveSecondTtsVoice(voiceId, storage = null) {
  const normalized = normalizeTtsVoiceId(voiceId, DEFAULT_SECOND_TTS_VOICE);
  const targetStorage = getSafeStorage(storage);
  if (targetStorage) {
    try {
      targetStorage.setItem(TTS_SECOND_VOICE_STORAGE_KEY, normalized);
      syncVoiceIntoAppSettings(targetStorage, { ttsSecondVoice: normalized });
    } catch {
      // Ignore storage write errors.
    }
  }
  return normalized;
}

export function parseSampleRateFromMimeType(mimeType = '', fallbackRate = DEFAULT_TTS_SAMPLE_RATE) {
  if (typeof mimeType !== 'string' || !mimeType) return fallbackRate;
  const match = mimeType.match(/rate=(\d+)/i);
  if (!match) return fallbackRate;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 192000 ? parsed : fallbackRate;
}

export function decodeBase64ToBytes(base64 = '') {
  if (typeof base64 !== 'string' || !base64.trim()) return new Uint8Array(0);
  const cleaned = base64.replace(/\s+/g, '');
  if (typeof atob === 'function') {
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(cleaned, 'base64'));
}

export function encodeBytesToBase64(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length === 0) return '';
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function isWavBuffer(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 44) return false;
  return (
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 // RIFF
    && bytes[8] === 0x57 && bytes[9] === 0x41 && bytes[10] === 0x56 && bytes[11] === 0x45 // WAVE
  );
}

export function stripWavHeader(bytes) {
  if (!isWavBuffer(bytes)) return bytes;
  let offset = 12;
  while (offset + 8 <= bytes.length) {
    const chunkId = String.fromCharCode(
      bytes[offset],
      bytes[offset + 1],
      bytes[offset + 2],
      bytes[offset + 3]
    );
    const view = new DataView(bytes.buffer, bytes.byteOffset + offset + 4, 4);
    const chunkSize = view.getUint32(0, true);
    const dataStart = offset + 8;
    if (chunkId === 'data') {
      const end = Math.min(bytes.length, dataStart + chunkSize);
      return bytes.subarray(dataStart, end);
    }
    offset = dataStart + chunkSize + (chunkSize % 2);
  }
  return bytes.subarray(44);
}

export function encodePcm16ToWavBytes(
  pcmBytes,
  { sampleRate = DEFAULT_TTS_SAMPLE_RATE, channels = 1, bitsPerSample = 16 } = {}
) {
  const safePcm = pcmBytes instanceof Uint8Array ? pcmBytes : new Uint8Array(0);
  const safeRate = Number.isFinite(sampleRate) && sampleRate > 0 ? Math.floor(sampleRate) : DEFAULT_TTS_SAMPLE_RATE;
  const safeChannels = channels === 2 ? 2 : 1;
  const safeBits = bitsPerSample === 8 ? 8 : 16;
  const byteRate = safeRate * safeChannels * (safeBits / 8);
  const blockAlign = safeChannels * (safeBits / 8);
  const dataLength = safePcm.byteLength;

  const wav = new Uint8Array(44 + dataLength);
  const view = new DataView(wav.buffer);

  // RIFF chunk descriptor
  wav.set([0x52, 0x49, 0x46, 0x46], 0); // "RIFF"
  view.setUint32(4, 36 + dataLength, true);
  wav.set([0x57, 0x41, 0x56, 0x45], 8); // "WAVE"

  // fmt sub-chunk
  wav.set([0x66, 0x6d, 0x74, 0x20], 12); // "fmt "
  view.setUint32(16, 16, true); // PCM subchunk size
  view.setUint16(20, 1, true); // AudioFormat = 1 (PCM)
  view.setUint16(22, safeChannels, true);
  view.setUint32(24, safeRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, safeBits, true);

  // data sub-chunk
  wav.set([0x64, 0x61, 0x74, 0x61], 36); // "data"
  view.setUint32(40, dataLength, true);
  wav.set(safePcm, 44);

  return wav;
}

export function convertAudioPayloadToWavBlob(audioBase64, mimeType = '', options = {}) {
  const decoded = decodeBase64ToBytes(audioBase64);
  if (decoded.length === 0) {
    throw new Error('Empty audio payload');
  }
  const normalizedMime = typeof mimeType === 'string' ? mimeType.trim().toLowerCase() : '';
  const isEncodedNonWav = (
    normalizedMime.startsWith('audio/mp3')
    || normalizedMime.startsWith('audio/mpeg')
    || normalizedMime.startsWith('audio/ogg')
    || normalizedMime.startsWith('audio/webm')
    || normalizedMime.startsWith('audio/aac')
  );
  if (isEncodedNonWav) {
    const cleanType = normalizedMime.split(';')[0] || 'audio/mpeg';
    return {
      blob: new Blob([decoded], { type: cleanType }),
      wavBytes: decoded,
      sampleRate: options.sampleRate || DEFAULT_TTS_SAMPLE_RATE,
      durationSeconds: 0,
      wasRawPcm: false,
      mimeType: cleanType
    };
  }

  const sampleRate = options.sampleRate || parseSampleRateFromMimeType(mimeType, DEFAULT_TTS_SAMPLE_RATE);
  const channels = options.channels || 1;
  const bitsPerSample = options.bitsPerSample || 16;

  const alreadyWav = isWavBuffer(decoded);
  const pcmPayload = alreadyWav ? stripWavHeader(decoded) : decoded;
  const wavBytes = alreadyWav
    ? decoded
    : encodePcm16ToWavBytes(decoded, { sampleRate, channels, bitsPerSample });
  const byteRate = sampleRate * channels * (bitsPerSample / 8);
  const durationSeconds = byteRate > 0 ? pcmPayload.byteLength / byteRate : 0;

  const blob = new Blob([wavBytes], { type: 'audio/wav' });
  return {
    blob,
    wavBytes,
    sampleRate,
    durationSeconds,
    wasRawPcm: !alreadyWav,
    mimeType: 'audio/wav'
  };
}

export function buildFallbackDialogueTurns(rawText = '') {
  const normalized = typeof rawText === 'string'
    ? rawText.replace(/\s+/g, ' ').trim()
    : '';
  if (!normalized) return [];

  const sentences = normalized
    .split(/(?<=[.!?؟])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);

  if (sentences.length <= 1) {
    const words = normalized.split(/\s+/);
    if (words.length >= 6) {
      const mid = Math.ceil(words.length / 2);
      return [
        { speaker: 'Speaker1', text: words.slice(0, mid).join(' ') },
        { speaker: 'Speaker2', text: words.slice(mid).join(' ') }
      ];
    }
    return [
      { speaker: 'Speaker1', text: normalized },
      { speaker: 'Speaker2', text: 'نعم، الفكرة واضحة ومفيدة جداً.' }
    ];
  }

  return sentences.slice(0, 14).map((line, index) => ({
    speaker: index % 2 === 0 ? 'Speaker1' : 'Speaker2',
    text: line
  }));
}

export function parseDialogueScriptLines(scriptText = '') {
  if (typeof scriptText !== 'string' || !scriptText.trim()) return [];
  const turns = [];
  for (const rawLine of scriptText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(/^(Speaker1|Speaker2|المتحدث\s*1|المتحدث\s*2)\s*[:：]\s*(.+)$/i);
    if (match) {
      const tag = match[1].toLowerCase();
      const speaker = tag.includes('2') ? 'Speaker2' : 'Speaker1';
      const content = match[2].trim();
      if (content) turns.push({ speaker, text: content });
    }
  }
  const hasS1 = turns.some((t) => t.speaker === 'Speaker1');
  const hasS2 = turns.some((t) => t.speaker === 'Speaker2');
  return hasS1 && hasS2 ? turns.slice(0, 16) : [];
}

export function formatFriendlyTtsError(rawError, fallbackMessage = 'تعذر توليد الصوت حالياً.') {
  if (typeof rawError !== 'string') return fallbackMessage;
  const trimmed = rawError.trim();
  if (!trimmed) return fallbackMessage;
  if (
    trimmed.startsWith('{')
    || trimmed.startsWith('[')
    || /googleapis\.com|RESOURCE_EXHAUSTED|Quota exceeded|RATE_LIMIT_EXCEEDED|project_number|API\s*Key\s*Invalid|Internal\s*Server\s*Error|Error\s*\d{3}|generateContent/i.test(trimmed)
  ) {
    return fallbackMessage;
  }
  return trimmed;
}
