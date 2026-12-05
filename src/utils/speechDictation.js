export const SPEECH_LOCALE_BY_LANG = {
  ar: 'ar-SA',
  en: 'en-US',
  fr: 'fr-FR',
  es: 'es-ES',
  de: 'de-DE',
  tr: 'tr-TR',
  fa: 'fa-IR',
  ur: 'ur-PK',
  he: 'he-IL',
  ru: 'ru-RU',
  zh: 'zh-CN',
  ja: 'ja-JP',
  ko: 'ko-KR',
  hi: 'hi-IN',
  it: 'it-IT',
  pt: 'pt-BR',
  nl: 'nl-NL',
  pl: 'pl-PL',
  uk: 'uk-UA',
  sv: 'sv-SE',
  no: 'nb-NO',
  da: 'da-DK',
  fi: 'fi-FI',
  el: 'el-GR',
  cs: 'cs-CZ',
  ro: 'ro-RO',
  hu: 'hu-HU',
  id: 'id-ID',
  ms: 'ms-MY',
  th: 'th-TH',
  vi: 'vi-VN',
  bn: 'bn-BD',
  ta: 'ta-IN',
  te: 'te-IN',
  mr: 'mr-IN',
  sw: 'sw-KE',
  am: 'am-ET',
  az: 'az-AZ',
  uz: 'uz-UZ',
  fil: 'fil-PH'
};

export function resolveSpeechLocale(langCode) {
  if (typeof langCode !== 'string' || !langCode.trim()) {
    return 'en-US';
  }
  const normalized = langCode.trim().toLowerCase();
  const base = normalized.split('-')[0];
  return SPEECH_LOCALE_BY_LANG[normalized] || SPEECH_LOCALE_BY_LANG[base] || langCode;
}

const VALID_SPEECH_LANGS = new Set(Object.keys(SPEECH_LOCALE_BY_LANG));

export function normalizeDetectedLangCode(rawCode = '', fallbackLang = 'en') {
  const safeFallback = VALID_SPEECH_LANGS.has(fallbackLang) ? fallbackLang : 'en';
  if (typeof rawCode !== 'string' || !rawCode.trim()) return safeFallback;
  const cleaned = rawCode.trim().toLowerCase().replace(/_/g, '-');
  if (VALID_SPEECH_LANGS.has(cleaned)) return cleaned;
  const base = cleaned.split('-')[0];
  if (base === 'iw') return 'he';
  if (base === 'nb' || base === 'nn') return 'no';
  if (base === 'tl') return 'fil';
  return VALID_SPEECH_LANGS.has(base) ? base : safeFallback;
}

export function detectSpokenTextLanguage(text = '', fallbackLang = 'en') {
  const safeFallback = normalizeDetectedLangCode(fallbackLang, 'en');
  if (typeof text !== 'string' || !text.trim()) {
    return safeFallback;
  }
  const sample = text.trim();

  // Distinct Unicode scripts first.
  if (/[\u0900-\u097F]/.test(sample)) {
    return safeFallback === 'mr' ? 'mr' : 'hi';
  }
  if (/[\u0980-\u09FF]/.test(sample)) return 'bn';
  if (/[\u0B80-\u0BFF]/.test(sample)) return 'ta';
  if (/[\u0C00-\u0C7F]/.test(sample)) return 'te';
  if (/[\u0E00-\u0E7F]/.test(sample)) return 'th';
  if (/[\u1200-\u137F]/.test(sample)) return 'am';
  if (/[\u0590-\u05FF]/.test(sample)) return 'he';
  if (/[\u0600-\u06FF\u0750-\u077F]/.test(sample)) {
    if (/[ٹڈڑںےھہ]/.test(sample)) return 'ur';
    if (/[پچژگ]/.test(sample)) return 'fa';
    if (safeFallback === 'fa' || safeFallback === 'ur') return safeFallback;
    return 'ar';
  }
  if (/[\uAC00-\uD7AF\u1100-\u11FF]/.test(sample)) return 'ko';
  if (/[\u3040-\u30FF]/.test(sample)) return 'ja';
  if (/[\u4E00-\u9FFF]/.test(sample)) return safeFallback === 'ja' ? 'ja' : 'zh';
  if (/[\u0400-\u04FF]/.test(sample)) {
    if (/[іїєґІЇЄҐ]/.test(sample)) return 'uk';
    return safeFallback === 'uk' ? 'uk' : 'ru';
  }
  if (/[\u0370-\u03FF]/.test(sample)) return 'el';

  // Latin-script language heuristics.
  const lower = sample.toLowerCase();
  if (/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(sample)) return 'vi';
  if (/[ğşıĞİŞ]/.test(sample) || /\b(merhaba|nasılsın|teşekkür|teşekkürler|evet|hayır|nedir|nasıl|yardım|lütfen)\b/i.test(lower)) {
    return 'tr';
  }
  if (/\b(habari|asante|karibu|tafadhali|ndiyo|hapana|samahani|mambo|vipi|kiswahili|rafiki|ninahitaji|msaada)\b/i.test(lower)) {
    return 'sw';
  }
  if (/[¿¡ñ]/.test(sample) || /\b(hola|gracias|por favor|buenos días|buenas tardes|cómo|estás|necesito|ayuda|español)\b/i.test(lower)) {
    return 'es';
  }
  if (/\b(bonjour|salut|merci|s'il vous plaît|comment|pouvez-vous|je voudrais|avec|pourquoi|français)\b/i.test(lower) || /[œæ]/i.test(sample)) {
    return 'fr';
  }
  if (/[ß]/.test(sample) || /\b(hallo|danke|bitte|guten tag|wie geht|ich brauche|warum|hilfe|deutsch)\b/i.test(lower)) {
    return 'de';
  }
  if (/[ãõ]/.test(sample) || /\b(olá|obrigado|obrigada|tudo bem|por favor|você|português)\b/i.test(lower)) {
    return 'pt';
  }
  if (/\b(ciao|grazie|per favore|buongiorno|come stai|italiano)\b/i.test(lower)) {
    return 'it';
  }
  if (/\b(terima kasih|selamat|apa kabar|bagaimana|tolong|saya)\b/i.test(lower)) {
    return safeFallback === 'ms' ? 'ms' : 'id';
  }
  if (/\b(salam|necəsən|təşəkkür|bəli|xeyr)\b/i.test(lower) || /[əƏ]/.test(sample)) {
    return 'az';
  }
  if (/\b(hello|hi|hey|please|thank you|thanks|what|how|why|can you|help me|explain|tell me)\b/i.test(lower)) {
    return 'en';
  }

  return safeFallback;
}

export function getSpeechRecognitionConstructor(globalObj = typeof window !== 'undefined' ? window : null) {
  if (!globalObj || typeof globalObj !== 'object') return null;
  const ctor = globalObj.SpeechRecognition || globalObj.webkitSpeechRecognition;
  return typeof ctor === 'function' ? ctor : null;
}

export function extractSpeechTranscript(results) {
  if (!results || typeof results.length !== 'number') {
    return { finalText: '', interimText: '' };
  }

  const finalParts = [];
  const interimParts = [];

  for (let i = 0; i < results.length; i += 1) {
    const result = results[i];
    if (!result || typeof result.length !== 'number' || result.length === 0) continue;
    const alt = result[0];
    const transcript = typeof alt?.transcript === 'string' ? alt.transcript.trim() : '';
    if (!transcript) continue;
    if (result.isFinal) {
      finalParts.push(transcript);
    } else {
      interimParts.push(transcript);
    }
  }

  return {
    finalText: finalParts.join(' ').trim(),
    interimText: interimParts.join(' ').trim()
  };
}

export function mergeDictatedText(baseText = '', finalText = '', interimText = '') {
  const cleanBase = typeof baseText === 'string' ? baseText.trimEnd() : '';
  const spoken = [
    typeof finalText === 'string' ? finalText.trim() : '',
    typeof interimText === 'string' ? interimText.trim() : ''
  ]
    .filter(Boolean)
    .join(' ')
    .trim();

  if (!cleanBase) return spoken;
  if (!spoken) return cleanBase;
  return `${cleanBase} ${spoken}`;
}

export function mapSpeechErrorToKey(errorCode) {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'voicePermissionError';
    case 'audio-capture':
      return 'voiceNoMicError';
    case 'no-speech':
      return 'voiceNoSpeechError';
    case 'network':
      return 'voiceNetworkError';
    case 'aborted':
      return '';
    default:
      return 'voiceGenericError';
  }
}
