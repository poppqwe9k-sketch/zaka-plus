export const INTL_LOCALE_BY_LANG = {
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

export function resolveIntlLocale(langCode = 'en') {
  if (typeof langCode !== 'string' || !langCode.trim()) {
    return 'en-US';
  }
  const normalized = langCode.trim().toLowerCase();
  const base = normalized.split('-')[0];
  return INTL_LOCALE_BY_LANG[normalized] || INTL_LOCALE_BY_LANG[base] || langCode.trim();
}

export function formatLocalizedNumber(value, langCode = 'en', options = {}) {
  const num = Number(value);
  if (!Number.isFinite(num)) return '0';
  const locale = resolveIntlLocale(langCode);
  try {
    return new Intl.NumberFormat(locale, options).format(num);
  } catch {
    return new Intl.NumberFormat('en-US', options).format(num);
  }
}

export function formatLocalizedDate(dateInput, langCode = 'en', options = {
  month: 'short',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit'
}) {
  if (dateInput === null || dateInput === undefined || dateInput === '') return '—';
  let dateObj;
  if (dateInput instanceof Date) {
    dateObj = dateInput;
  } else if (typeof dateInput?.toMillis === 'function') {
    dateObj = new Date(dateInput.toMillis());
  } else {
    const ms = Number(dateInput);
    dateObj = Number.isFinite(ms) && ms > 0 ? new Date(ms) : new Date(dateInput);
  }
  if (!(dateObj instanceof Date) || Number.isNaN(dateObj.getTime())) {
    return '—';
  }
  const locale = resolveIntlLocale(langCode);
  try {
    return new Intl.DateTimeFormat(locale, options).format(dateObj);
  } catch {
    return new Intl.DateTimeFormat('en-US', options).format(dateObj);
  }
}

export function formatDurationSeconds(seconds, langCode = 'en') {
  const safe = Math.max(0, Math.floor(Number(seconds) || 0));
  const locale = resolveIntlLocale(langCode);
  try {
    return new Intl.NumberFormat(locale, {
      style: 'unit',
      unit: 'second',
      unitDisplay: 'narrow'
    }).format(safe);
  } catch {
    return `${safe}s`;
  }
}
