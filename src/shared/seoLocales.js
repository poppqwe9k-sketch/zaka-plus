export const CANONICAL_ORIGIN = 'https://zaka-plus-web.poppqwe9k.workers.dev';
export const GLOBAL_BRAND_NAME = 'Plus AI';

export const MAJOR_SEO_LOCALES = [
  'en',
  'ar',
  'es',
  'fr',
  'de',
  'tr',
  'hi',
  'sw',
  'pt',
  'ru',
  'zh',
  'ja',
  'ko',
  'it',
  'id',
  'ur',
  'fa'
];

export const ALL_LOCALE_DIRECTIONS = {
  ar: 'rtl',
  en: 'ltr',
  fr: 'ltr',
  es: 'ltr',
  de: 'ltr',
  tr: 'ltr',
  fa: 'rtl',
  ur: 'rtl',
  he: 'rtl',
  ru: 'ltr',
  zh: 'ltr',
  ja: 'ltr',
  ko: 'ltr',
  hi: 'ltr',
  it: 'ltr',
  pt: 'ltr',
  nl: 'ltr',
  pl: 'ltr',
  uk: 'ltr',
  sv: 'ltr',
  no: 'ltr',
  da: 'ltr',
  fi: 'ltr',
  el: 'ltr',
  cs: 'ltr',
  ro: 'ltr',
  hu: 'ltr',
  id: 'ltr',
  ms: 'ltr',
  th: 'ltr',
  vi: 'ltr',
  bn: 'ltr',
  ta: 'ltr',
  te: 'ltr',
  mr: 'ltr',
  sw: 'ltr',
  am: 'ltr',
  az: 'ltr',
  uz: 'ltr',
  fil: 'ltr'
};

export const SUPPORTED_LOCALE_CODES = Object.keys(ALL_LOCALE_DIRECTIONS);
const SUPPORTED_LOCALE_SET = new Set(SUPPORTED_LOCALE_CODES);

const LANGUAGE_SUBTAG_ALIASES = {
  iw: 'he',
  in: 'id',
  nb: 'no',
  nn: 'no',
  tl: 'fil',
  cmn: 'zh',
  yue: 'zh',
  prs: 'fa',
  zsm: 'ms',
  swh: 'sw'
};

export const SEO_COPY_BY_LOCALE = {
  en: {
    title: 'Plus AI — Fast Multilingual AI Assistant',
    description: 'Plus AI is a fast multilingual AI assistant in 40 languages for chat, voice calls, image & PDF analysis, web research, and smart coding.',
    ogLocale: 'en_US'
  },
  ar: {
    title: 'Plus AI — مساعد ذكاء اصطناعي فائق السرعة بـ 40 لغة',
    description: 'Plus AI مساعد ذكاء اصطناعي متكامل للدردشة السريعة، المكالمات الصوتية، تحليل الصور وملفات PDF، البحث الحي، وإنشاء الصور والبرمجة.',
    ogLocale: 'ar_SA'
  },
  es: {
    title: 'Plus AI — Asistente de IA rápido y multilingüe',
    description: 'Plus AI es tu asistente inteligente en 40 idiomas para chat rápido, llamadas de voz, análisis de imágenes y PDF, búsqueda web y programación.',
    ogLocale: 'es_ES'
  },
  fr: {
    title: 'Plus AI — Assistant IA rapide et multilingue',
    description: 'Plus AI est un assistant IA rapide en 40 langues pour discuter, appeler à la voix, analyser des images et PDF, rechercher sur le web et coder.',
    ogLocale: 'fr_FR'
  },
  de: {
    title: 'Plus AI — Schneller mehrsprachiger KI-Assistent',
    description: 'Plus AI ist Ihr intelligenter KI-Assistent in 40 Sprachen für Chat, Sprachanrufe, Bild- & PDF-Analyse, Websuche und Coding.',
    ogLocale: 'de_DE'
  },
  tr: {
    title: 'Plus AI — Hızlı Çok Dilli Yapay Zekâ Asistanı',
    description: 'Plus AI; 40 dilde hızlı sohbet, sesli görüşme, görsel ve PDF analizi, canlı web araması ve akıllı kodlama sunan yapay zekâ asistanıdır.',
    ogLocale: 'tr_TR'
  },
  hi: {
    title: 'Plus AI — तेज़ बहुभाषी AI सहायक',
    description: 'Plus AI 40 भाषाओं में चैट, वॉइस कॉल, इमेज और PDF विश्लेषण, लाइव वेब खोज और स्मार्ट कोडिंग के लिए आपका तेज़ AI सहायक है।',
    ogLocale: 'hi_IN'
  },
  sw: {
    title: 'Plus AI — Msaidizi wa Haraka wa AI kwa Lugha 40',
    description: 'Plus AI ni msaidizi wa haraka wa AI katika lugha 40 kwa mazungumzo, simu za sauti, uchambuzi wa picha na PDF, utafutaji wa wavuti na uandishi wa msimbo.',
    ogLocale: 'sw_KE'
  },
  pt: {
    title: 'Plus AI — Assistente de IA Rápido e Multilíngue',
    description: 'Plus AI é um assistente de IA em 40 idiomas para conversas rápidas, chamadas de voz, análise de imagens e PDFs, pesquisa web e código.',
    ogLocale: 'pt_BR'
  },
  ru: {
    title: 'Plus AI — Быстрый многоязычный ИИ-ассистент',
    description: 'Plus AI — умный ИИ-ассистент на 40 языках для быстрого чата, голосовых звонков, анализа изображений и PDF, поиска в сети и программирования.',
    ogLocale: 'ru_RU'
  },
  zh: {
    title: 'Plus AI — 快速多语言 AI 助手',
    description: 'Plus AI 支持 40 种语言，提供快速对话、实时语音通话、图像与 PDF 分析、联网搜索和智能编程。',
    ogLocale: 'zh_CN'
  },
  ja: {
    title: 'Plus AI — 高速・多言語対応 AI アシスタント',
    description: 'Plus AI は 40 言語に対応した高速 AI アシスタント。チャット、音声通話、画像・PDF 解析、Web 検索、コーディングをサポート。',
    ogLocale: 'ja_JP'
  },
  ko: {
    title: 'Plus AI — 빠른 다국어 AI 어시스턴트',
    description: 'Plus AI는 40개 언어를 지원하는 빠른 AI 어시스턴트로 채팅, 음성 통화, 이미지 및 PDF 분석, 웹 검색, 코딩을 제공합니다.',
    ogLocale: 'ko_KR'
  },
  it: {
    title: 'Plus AI — Assistente IA Veloce e Multilingue',
    description: 'Plus AI è il tuo assistente IA in 40 lingue per chat veloci, chiamate vocali, analisi di immagini e PDF, ricerca web e programmazione.',
    ogLocale: 'it_IT'
  },
  id: {
    title: 'Plus AI — Asisten AI Cepat & Multibahasa',
    description: 'Plus AI adalah asisten AI cepat dalam 40 bahasa untuk obrolan, panggilan suara, analisis gambar & PDF, pencarian web, dan pengkodean cerdas.',
    ogLocale: 'id_ID'
  },
  ur: {
    title: 'Plus AI — تیز اور کثیر لسانی AI اسسٹنٹ',
    description: 'Plus AI 40 زبانوں میں تیز چیٹ، صوتی کال، تصویر اور PDF تجزیہ، ویب سرچ اور اسمارٹ کوڈنگ کے لیے آپ کا AI اسسٹنٹ ہے۔',
    ogLocale: 'ur_PK'
  },
  fa: {
    title: 'Plus AI — دستیار هوشمند سریع و چندزبانه',
    description: 'Plus AI دستیار هوش مصنوعی در ۴۰ زبان برای گفتگوی سریع، تماس صوتی، تحلیل تصویر و PDF، جستجوی وب و برنامه‌نویسی هوشمند است.',
    ogLocale: 'fa_IR'
  }
};

export function normalizeBrowserLangTag(rawTag) {
  if (typeof rawTag !== 'string' || !rawTag.trim()) return '';
  const cleaned = rawTag.trim().toLowerCase().replace(/_/g, '-');
  if (SUPPORTED_LOCALE_SET.has(cleaned)) return cleaned;
  const primary = cleaned.split('-')[0];
  const mapped = LANGUAGE_SUBTAG_ALIASES[primary] || primary;
  return SUPPORTED_LOCALE_SET.has(mapped) ? mapped : '';
}

export function detectBrowserLanguage(navigatorObj = typeof navigator !== 'undefined' ? navigator : null, fallback = 'en') {
  const safeFallback = SUPPORTED_LOCALE_SET.has(fallback) ? fallback : 'en';
  if (!navigatorObj || typeof navigatorObj !== 'object') {
    return safeFallback;
  }
  const candidates = [];
  if (Array.isArray(navigatorObj.languages)) {
    candidates.push(...navigatorObj.languages);
  }
  if (typeof navigatorObj.language === 'string') {
    candidates.push(navigatorObj.language);
  }
  if (typeof navigatorObj.userLanguage === 'string') {
    candidates.push(navigatorObj.userLanguage);
  }
  for (const tag of candidates) {
    const matched = normalizeBrowserLangTag(tag);
    if (matched) return matched;
  }
  return safeFallback;
}

export function detectAcceptLanguage(headerValue = '', fallback = 'en') {
  const safeFallback = SUPPORTED_LOCALE_SET.has(fallback) ? fallback : 'en';
  if (typeof headerValue !== 'string' || !headerValue.trim()) {
    return safeFallback;
  }
  const weighted = headerValue
    .split(',')
    .map((part, index) => {
      const [tagPart, ...params] = part.trim().split(';');
      let q = 1;
      for (const param of params) {
        const m = param.trim().match(/^q\s*=\s*([0-9.]+)$/i);
        if (m) {
          const parsedQ = Number(m[1]);
          if (Number.isFinite(parsedQ)) q = parsedQ;
        }
      }
      return { tag: tagPart.trim(), q, index };
    })
    .filter((entry) => entry.tag && entry.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);

  for (const entry of weighted) {
    const matched = normalizeBrowserLangTag(entry.tag);
    if (matched) return matched;
  }
  return safeFallback;
}

export function normalizeBaseLegalPath(rawPath = '/') {
  const clean = typeof rawPath === 'string' && rawPath.trim() ? rawPath.trim() : '/';
  if (clean === '/privacy' || clean === '/privacy-policy' || clean === '/privacy.html') {
    return '/privacy.html';
  }
  if (clean === '/terms' || clean === '/terms-of-service' || clean === '/terms.html') {
    return '/terms.html';
  }
  return clean;
}

export function parseLocaleFromPathname(pathname = '/') {
  const raw = typeof pathname === 'string' && pathname.trim() ? pathname.trim() : '/';
  const normalizedPath = raw.startsWith('/') ? raw : `/${raw}`;
  const segments = normalizedPath.split('/').filter(Boolean);
  if (segments.length === 0) {
    return { langCode: null, basePath: '/', hasLocalePrefix: false };
  }
  const firstCandidate = segments[0].toLowerCase();
  if (SUPPORTED_LOCALE_SET.has(firstCandidate)) {
    const rest = segments.length > 1 ? `/${segments.slice(1).join('/')}` : '/';
    return {
      langCode: firstCandidate,
      basePath: normalizeBaseLegalPath(rest),
      hasLocalePrefix: true
    };
  }
  return {
    langCode: null,
    basePath: normalizeBaseLegalPath(normalizedPath),
    hasLocalePrefix: false
  };
}

export function buildLocalePath(langCode = 'en', basePath = '/') {
  const normalizedLang = normalizeBrowserLangTag(langCode) || 'en';
  const normalizedBase = basePath === '/' ? '' : (basePath.startsWith('/') ? basePath : `/${basePath}`);
  return `/${normalizedLang}${normalizedBase}`;
}

export function buildHreflangLinks(basePath = '/', origin = CANONICAL_ORIGIN) {
  const cleanOrigin = (typeof origin === 'string' && origin.trim() ? origin.trim() : CANONICAL_ORIGIN).replace(/\/+$/, '');
  const cleanBase = basePath === '/' ? '' : (basePath.startsWith('/') ? basePath : `/${basePath}`);
  const links = [
    {
      hreflang: 'x-default',
      href: `${cleanOrigin}${cleanBase || '/'}`
    }
  ];
  for (const code of MAJOR_SEO_LOCALES) {
    links.push({
      hreflang: code,
      href: `${cleanOrigin}/${code}${cleanBase}`
    });
  }
  return links;
}

export function getSeoMetaForLanguage(langCode = 'en', basePath = '/', origin = CANONICAL_ORIGIN, hasExplicitLocalePrefix = false) {
  const normalizedLang = normalizeBrowserLangTag(langCode) || 'en';
  const dir = ALL_LOCALE_DIRECTIONS[normalizedLang] || 'ltr';
  const copy = SEO_COPY_BY_LOCALE[normalizedLang] || SEO_COPY_BY_LOCALE.en;
  const cleanOrigin = (typeof origin === 'string' && origin.trim() ? origin.trim() : CANONICAL_ORIGIN).replace(/\/+$/, '');
  const cleanBase = basePath === '/' ? '' : (basePath.startsWith('/') ? basePath : `/${basePath}`);
  const canonicalPath = hasExplicitLocalePrefix ? `/${normalizedLang}${cleanBase}` : (cleanBase || '/');

  return {
    langCode: normalizedLang,
    dir,
    brand: GLOBAL_BRAND_NAME,
    title: copy.title,
    description: copy.description,
    ogLocale: copy.ogLocale,
    canonicalUrl: `${cleanOrigin}${canonicalPath}`,
    hreflangLinks: buildHreflangLinks(basePath, cleanOrigin)
  };
}

function escapeHtmlAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export function rewriteHtmlWithSeoMeta(html, {
  langCode = 'en',
  basePath = '/',
  origin = CANONICAL_ORIGIN,
  hasExplicitLocalePrefix = false
} = {}) {
  if (typeof html !== 'string' || !html) return html;
  const meta = getSeoMetaForLanguage(langCode, basePath, origin, hasExplicitLocalePrefix);
  const safeTitle = escapeHtmlText(meta.title);
  const safeTitleAttr = escapeHtmlAttr(meta.title);
  const safeDescAttr = escapeHtmlAttr(meta.description);
  const safeCanonicalAttr = escapeHtmlAttr(meta.canonicalUrl);
  const safeOgLocale = escapeHtmlAttr(meta.ogLocale);

  let nextHtml = html
    .replace(/<html\b[^>]*>/i, `<html lang="${escapeHtmlAttr(meta.langCode)}" dir="${meta.dir}">`)
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(/(<meta\b[^>]*name=["']description["'][^>]*content=["'])[^"']*(["'][^>]*>)/i, `$1${safeDescAttr}$2`)
    .replace(/(<meta\b[^>]*property=["']og:title["'][^>]*content=["'])[^"']*(["'][^>]*>)/i, `$1${safeTitleAttr}$2`)
    .replace(/(<meta\b[^>]*property=["']og:description["'][^>]*content=["'])[^"']*(["'][^>]*>)/i, `$1${safeDescAttr}$2`)
    .replace(/(<meta\b[^>]*property=["']og:url["'][^>]*content=["'])[^"']*(["'][^>]*>)/i, `$1${safeCanonicalAttr}$2`)
    .replace(/(<meta\b[^>]*property=["']og:locale["'][^>]*content=["'])[^"']*(["'][^>]*>)/i, `$1${safeOgLocale}$2`)
    .replace(/(<meta\b[^>]*name=["']twitter:title["'][^>]*content=["'])[^"']*(["'][^>]*>)/i, `$1${safeTitleAttr}$2`)
    .replace(/(<meta\b[^>]*name=["']twitter:description["'][^>]*content=["'])[^"']*(["'][^>]*>)/i, `$1${safeDescAttr}$2`)
    .replace(/(<link\b[^>]*rel=["']canonical["'][^>]*href=["'])[^"']*(["'][^>]*>)/i, `$1${safeCanonicalAttr}$2`);

  const alternateTags = meta.hreflangLinks
    .map((link) => `    <link rel="alternate" hreflang="${escapeHtmlAttr(link.hreflang)}" href="${escapeHtmlAttr(link.href)}" />`)
    .join('\n');

  if (/<link\b[^>]*rel=["']alternate["'][^>]*hreflang=/i.test(nextHtml)) {
    nextHtml = nextHtml.replace(/(?:\s*<link\b[^>]*rel=["']alternate["'][^>]*hreflang=["'][^"']+["'][^>]*\/?>)+/i, `\n${alternateTags}`);
  } else {
    nextHtml = nextHtml.replace(/<\/head>/i, `${alternateTags}\n  </head>`);
  }

  return nextHtml;
}
