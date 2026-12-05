export function formatCallDuration(totalSeconds = 0) {
  const safe = Number.isFinite(totalSeconds) && totalSeconds > 0 ? Math.floor(totalSeconds) : 0;
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function prepareTextForSpeech(rawText = '') {
  if (typeof rawText !== 'string') return '';
  return rawText
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_~#>|]+/g, ' ')
    .replace(/^\s*[-+•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 2400);
}

export function buildVoiceSystemInstruction(baseInstruction = '', langCode = 'en') {
  const trimmed = typeof baseInstruction === 'string' ? baseInstruction.trim() : '';
  const normalizedLang = typeof langCode === 'string' && langCode.trim() ? langCode.trim().toLowerCase() : 'en';
  const voiceRule = normalizedLang === 'ar'
    ? 'أنت الآن في مكالمة صوتية مباشرة مع المستخدم. تعرّف تلقائياً على لغة المتحدث وأجب دائماً بنفس لغة كلامه (حتى لو بدّل اللغة أثناء المكالمة) بأسلوب طبيعي، ودي، ومباشر (جملتين إلى أربع جمل غالباً) وبدون رموز ماركداون أو قوائم أو روابط طويلة.'
    : `You are in a live voice call with the user (detected spoken language: "${normalizedLang}"). Automatically detect and reply strictly in the exact language the user just spoke—even if they switch languages mid-call. Respond naturally, warmly, and concisely (typically 2 to 4 spoken sentences) without markdown formatting, asterisks, bullet lists, or raw URLs.`;
  return trimmed ? `${trimmed}\n\n${voiceRule}` : voiceRule;
}

export function extractAudioBase64Payload(dataUrl = '') {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.match(/^data:(audio\/[a-z0-9.+-]+)(?:;[^,]*)?;base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) return null;
  return {
    mimeType: match[1].toLowerCase(),
    audioBase64: match[2]
  };
}

export function pickPreferredRecorderMimeType(isTypeSupportedFn) {
  if (typeof isTypeSupportedFn !== 'function') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg'
  ];
  for (const mime of candidates) {
    try {
      if (isTypeSupportedFn(mime)) return mime;
    } catch {
      // Ignore unsupported mime check errors.
    }
  }
  return '';
}

export function computeRmsEnergy(samples) {
  if (!samples || !samples.length) return 0;
  let sumSquares = 0;
  const isUint8 = samples instanceof Uint8Array;
  for (let i = 0; i < samples.length; i += 1) {
    const normalized = isUint8 ? (samples[i] - 128) / 128 : samples[i];
    sumSquares += normalized * normalized;
  }
  return Math.sqrt(sumSquares / samples.length);
}

export function shouldFallbackFromSpeechRecognition(errorCode = '') {
  const code = String(errorCode || '').trim().toLowerCase();
  return (
    code === 'not-allowed'
    || code === 'service-not-allowed'
    || code === 'audio-capture'
    || code === 'network'
    || code === 'language-not-supported'
  );
}

export function classifyVoiceMicError(err, isSecureContext = true) {
  if (!isSecureContext) return 'insecure';
  const name = String(err?.name || err?.message || '').toLowerCase();
  if (name.includes('notfound') || name.includes('devicesnotfound') || name.includes('requested device not found')) {
    return 'not-found';
  }
  if (name.includes('notallowed') || name.includes('permission') || name.includes('security')) {
    return 'permission-denied';
  }
  return 'unavailable';
}

