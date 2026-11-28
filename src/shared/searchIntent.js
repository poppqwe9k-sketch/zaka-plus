const MAX_EXTRACTED_URLS = 20;

const TRIVIAL_GREETING_PATTERN = /^(?:مرحبا+|مرحبًا|أهلا+|اهلا+|اهلاً|أهلاً(?:\s+بك|\s+وسهلا)?|السلام\s+عليكم(?:\s+ورحمة\s+الله(?:\s+وبركاته)?)?|صباح\s+الخير|مساء\s+الخير|شلونك|كيف\s*حالك|شخبارك|أخبارك|هلا|هلو|يسعد\s*(?:صباحك|مساءك|أوقاتك)|شكرا+|شكراً(?:\s+جزيلا)?|مشكور|يعطيك\s+العافية|تسلم|تمام|أوكي|اوكي|حسناً|طيب|نعم|لا|مع\s+السلامة|باي|hi+|hello+|hey+|good\s*(?:morning|afternoon|evening)|how\s+are\s+you\??|thanks?(?:\s+you)?|ok(?:ay)?|yes|no|bye|test|اختبار)\s*[!?.،؟]*$/i;

const PURE_MATH_PATTERN = /^(?:احسب|compute|calculate|what\s+is)?\s*[\d\s+\-*/().%^=؟?]+$/i;

const PURE_LOCAL_TEXT_TRANSFORM_PATTERN = /^(?:ترجم(?:\s+لي|\s+هذا)?|translate(?:\s+this)?|لخّ?ص(?:\s+لي|\s+هذا\s+النص)?|summarize(?:\s+this)?|أعد\s+صياغة|صحّ?ح(?:\s+الإملاء|\s+القواعد)?|proofread|rewrite|paraphrase)\s*[:\-؟?]?\s+/i;

const EXPLICIT_SEARCH_KEYWORDS = /(?:ابحث|ابحثي|دور\s+لي|دور\s+على|بحث\s+جوجل|في\s+جوجل|في\s+غوغل|على\s+جوجل|على\s+الويب|في\s+الويب|من\s+الإنترنت|من\s+الانترنت|من\s+النت|مصادر|روابط|رابط|أحدث|احدث|آخر\s+الأخبار|اخر\s+الاخبار|أخبار|اخبار|عاجل|اليوم|الآن|الان|حالياً|حاليا|ترند|الترند|مباشر|بث\s+مباشر|نتيجة|نتائج|مباراة|مباريات|الدوري|كأس|جدول\s+الترتيب|سعر|أسعار|اسعار|صرف|الدولار|الذهب|بيتكوين|العملات|الطقس|طقس|درجة\s+الحرارة|الجو|مواصفات|مراجعة|تقييمات|مقارنة|إصدار|تحديث|نسخة|\bsearch\b|\bgoogle\b|\blook\s+up\b|\bfind\s+online\b|\blatest\b|\brecent\b|\btoday\b|\bnow\b|\bcurrent(?:ly)?\b|\bnews\b|\bbreaking\b|\btrending\b|\bscore\b|\bscores\b|\bmatch\b|\bstandings\b|\bprice\b|\bprices\b|\bweather\b|\bforecast\b|\bspecs\b|\breview\b|\breviews\b|\brelease\s+date\b|\bversion\b|\bupdate\b|\bsources?\b|\blinks?\b)/i;

const YOUTUBE_KEYWORDS = /(?:يوتيوب|يوتوب|فيديو|فيديوهات|مقطع|مقاطع|كليب|شورتس|بودكاست|قناة\s+يوتيوب|شرح\s+فيديو|رابط\s+فيديو|\byoutube\b|\byoutu\.be\b|\bvideos?\b|\bwatch\b|\bvlog\b|\bpodcast\b|\btrailer\b|\bshorts\b|\bchannel\b)/i;

const SOCIAL_KEYWORDS = /(?:تويتر|منصة\s*إكس|منصة\s*اكس|منصه\s*اكس|تغريدة|تغريدات|انستغرام|إنستغرام|انستقرام|تيك\s*توك|تيكتوك|فيسبوك|الفيسبوك|ريديت|تيليجرام|تليجرام|تلغرام|سناب\s*شات|ثريدز|لينكدإن|لينكدان|سوشيال\s*ميديا|التواصل\s*الاجتماعي|منشور|منشورات|هاشتاق|هاشتاج|\btwitter\b|\bx\.com\b|\btweets?\b|\binstagram\b|\btiktok\b|\bfacebook\b|\breddit\b|\btelegram\b|\bt\.me\b|\bsnapchat\b|\bthreads\b|\blinkedin\b|\bsocial\s*media\b|\bhashtag\b)/i;

const MAPS_KEYWORDS = /(?:خرائط|خريطة|أقرب|اقرب|موقعي|عنوان|مطعم|مطاعم|مقهى|كافيه|فندق|فنادق|مستشفى|صيدلية|مول|الاتجاهات|\bmaps?\b|\bnear\s*me\b|\bnearest\b|\bdirections\b|\brestaurants?\b|\bhotels?\b|\bcafes?\b)/i;

const QUESTION_OR_ENTITY_PATTERN = /[؟?]|^(?:ما|من|أين|اين|متى|كم|كيف|لماذا|هل|أي|اي|أفضل|افضل|أشهر|اشهر|تعرف\s+على|معلومات\s+عن|حدثني\s+عن|تكلم\s+عن|اشرح\s+لي|من\s+هو|من\s+هي|what|who|where|when|how|why|which|best|top|tell\s+me\s+about|info\s+about)\b/i;

export function extractUrlsFromText(text = '') {
  if (typeof text !== 'string' || !text.trim()) return [];
  const matches = text.match(/https?:\/\/[^\s<>"'`\])]+/gi) || [];
  const seen = new Set();
  const urls = [];

  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;:!?؟،)\]]+$/g, '');
    try {
      const parsed = new URL(cleaned);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      const normalized = parsed.toString();
      if (seen.has(normalized)) continue;
      seen.add(normalized);
      urls.push(normalized);
      if (urls.length >= MAX_EXTRACTED_URLS) break;
    } catch {
      continue;
    }
  }

  return urls;
}

export function detectSearchPlatforms(text = '', options = {}) {
  const raw = typeof text === 'string' ? text.trim() : '';
  const platforms = new Set();

  if (YOUTUBE_KEYWORDS.test(raw)) platforms.add('youtube');
  if (SOCIAL_KEYWORDS.test(raw)) platforms.add('social');
  if (options?.hasMapsContext || MAPS_KEYWORDS.test(raw)) platforms.add('maps');
  if (platforms.size === 0 || EXPLICIT_SEARCH_KEYWORDS.test(raw) || extractUrlsFromText(raw).length > 0) {
    platforms.add('web');
  }

  return Array.from(platforms);
}

export function analyzeMultiPlatformSearchIntent(messages = [], options = {}) {
  const deepThinking = Boolean(options?.deepThinking);
  const hasMapsContext = Boolean(options?.hasMapsContext);
  const isCurrentLocationOnly = Boolean(options?.isCurrentLocationOnly);
  const hasAttachments = Boolean(options?.hasAttachments);

  let latestUserText = '';
  if (Array.isArray(messages)) {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (messages[i]?.role === 'user' && typeof messages[i]?.content === 'string') {
        latestUserText = messages[i].content.trim();
        break;
      }
    }
  }

  const urls = extractUrlsFromText(latestUserText);
  const platforms = detectSearchPlatforms(latestUserText, { hasMapsContext });

  if (deepThinking) {
    return {
      useGoogleSearch: true,
      useUrlContext: urls.length > 0,
      urls,
      platforms: platforms.length > 0 ? platforms : ['web'],
      reason: 'deep_thinking'
    };
  }

  if (urls.length > 0) {
    return {
      useGoogleSearch: true,
      useUrlContext: true,
      urls,
      platforms,
      reason: 'urls_present'
    };
  }

  if (!latestUserText || latestUserText === '📎') {
    return {
      useGoogleSearch: false,
      useUrlContext: false,
      urls: [],
      platforms: [],
      reason: 'empty_or_attachment_only'
    };
  }

  if (TRIVIAL_GREETING_PATTERN.test(latestUserText)) {
    return {
      useGoogleSearch: false,
      useUrlContext: false,
      urls: [],
      platforms: [],
      reason: 'greeting'
    };
  }

  if (isCurrentLocationOnly && hasMapsContext && !YOUTUBE_KEYWORDS.test(latestUserText) && !SOCIAL_KEYWORDS.test(latestUserText)) {
    return {
      useGoogleSearch: false,
      useUrlContext: false,
      urls: [],
      platforms: ['maps'],
      reason: 'current_location_maps_only'
    };
  }

  if (YOUTUBE_KEYWORDS.test(latestUserText) || SOCIAL_KEYWORDS.test(latestUserText) || EXPLICIT_SEARCH_KEYWORDS.test(latestUserText)) {
    return {
      useGoogleSearch: true,
      useUrlContext: false,
      urls: [],
      platforms,
      reason: 'multi_platform_keyword'
    };
  }

  if (PURE_MATH_PATTERN.test(latestUserText)) {
    return {
      useGoogleSearch: false,
      useUrlContext: false,
      urls: [],
      platforms: [],
      reason: 'pure_math'
    };
  }

  if (PURE_LOCAL_TEXT_TRANSFORM_PATTERN.test(latestUserText) && latestUserText.length > 25) {
    return {
      useGoogleSearch: false,
      useUrlContext: false,
      urls: [],
      platforms: [],
      reason: 'local_text_transform'
    };
  }

  if (!hasAttachments && (QUESTION_OR_ENTITY_PATTERN.test(latestUserText) || hasMapsContext)) {
    return {
      useGoogleSearch: true,
      useUrlContext: false,
      urls: [],
      platforms,
      reason: hasMapsContext ? 'maps_plus_web_enrichment' : 'informational_query'
    };
  }

  return {
    useGoogleSearch: false,
    useUrlContext: false,
    urls: [],
    platforms: [],
    reason: 'general_non_search'
  };
}

export function buildMultiPlatformSearchDirective(searchPlan) {
  if (!searchPlan?.useGoogleSearch) return '';
  const platforms = Array.isArray(searchPlan.platforms) ? searchPlan.platforms : ['web'];
  const focusHints = [];
  if (platforms.includes('youtube')) {
    focusHints.push('نتائج ومقاطع وقنوات يوتيوب (YouTube)');
  }
  if (platforms.includes('social')) {
    focusHints.push('منصات التواصل الاجتماعي مثل إكس (Twitter/X) وتيك توك وإنستغرام وفيسبوك وريديت وتيليجرام');
  }
  if (platforms.includes('maps')) {
    focusHints.push('بيانات خرائط Google الحية والأماكن والتقييمات');
  }
  if (platforms.includes('web') || focusHints.length === 0) {
    focusHints.push('نتائج بحث جوجل والويب الشامل والأخبار والمصادر الرسمية');
  }

  return `[توجيه البحث الذكي التلقائي عبر المنصات]:
- أداة البحث المباشر مفعلة لهذا السؤال. ابحث تلقائياً وبدقة في: ${focusHints.join('، ')}.
- قدّم إجابة حديثة ومباشرة ومنظمة بلغة المستخدم، واستند فقط إلى النتائج والروابط الحقيقية التي تظهر من البحث أو من سياق خرائط Google المرفق.
- يُمنع اختراع أي روابط أو أسماء قنوات أو تغريدات أو أماكن غير موجودة في نتائج البحث الفعلية.`;
}

export function classifySourcePlatform(rawUri = '', title = '') {
  const safeTitle = typeof title === 'string' ? title.trim() : '';
  const titleLower = safeTitle.toLowerCase();
  let host = '';
  let path = '';

  try {
    const parsed = new URL(String(rawUri || '').trim());
    host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    path = parsed.pathname.toLowerCase();
  } catch {
    host = '';
  }

  const combined = `${host} ${path} ${titleLower}`;

  if (
    host === 'youtu.be'
    || host.endsWith('youtube.com')
    || host.endsWith('youtube-nocookie.com')
    || titleLower === 'youtube'
    || /(?:^|\s|\|)(?:youtube|يوتيوب)(?:\s|$|\|)/i.test(safeTitle)
  ) {
    return { id: 'youtube', label: 'YouTube' };
  }

  if (
    host === 'x.com'
    || host.endsWith('.x.com')
    || host === 'twitter.com'
    || host.endsWith('.twitter.com')
    || host === 't.co'
    || /\b(?:twitter\.com|x\.com)\b/i.test(combined)
  ) {
    return { id: 'x', label: 'X' };
  }

  if (host.endsWith('tiktok.com') || /\btiktok\b|تيك\s*توك/i.test(titleLower)) {
    return { id: 'tiktok', label: 'TikTok' };
  }

  if (host.endsWith('instagram.com') || host === 'instagr.am' || /\binstagram\b|إنستغرام|انستغرام/i.test(titleLower)) {
    return { id: 'instagram', label: 'Instagram' };
  }

  if (host.endsWith('facebook.com') || host === 'fb.com' || host === 'fb.watch' || /\bfacebook\b|فيسبوك/i.test(titleLower)) {
    return { id: 'facebook', label: 'Facebook' };
  }

  if (host.endsWith('reddit.com') || host === 'redd.it' || /\breddit\b|ريديت/i.test(titleLower)) {
    return { id: 'reddit', label: 'Reddit' };
  }

  if (host === 't.me' || host.endsWith('telegram.me') || host.endsWith('telegram.org') || /\btelegram\b|تيليجرام|تليجرام/i.test(titleLower)) {
    return { id: 'telegram', label: 'Telegram' };
  }

  if (host.endsWith('linkedin.com') || /\blinkedin\b/i.test(titleLower)) {
    return { id: 'linkedin', label: 'LinkedIn' };
  }

  if (host.endsWith('threads.net')) {
    return { id: 'threads', label: 'Threads' };
  }

  if (host.endsWith('snapchat.com')) {
    return { id: 'snapchat', label: 'Snapchat' };
  }

  if (
    host === 'maps.google.com'
    || host === 'maps.app.goo.gl'
    || (host === 'google.com' && path.startsWith('/maps'))
    || (host === 'goo.gl' && path.startsWith('/maps'))
  ) {
    return { id: 'maps', label: 'Google Maps' };
  }

  if (host === 'vertexaisearch.cloud.google.com') {
    const cleanDomainFromTitle = safeTitle.match(/\b([a-z0-9-]+\.[a-z]{2,}(?:\.[a-z]{2,})?)\b/i)?.[1];
    return { id: 'web', label: cleanDomainFromTitle || 'Google Search' };
  }

  return { id: 'web', label: host || 'Web' };
}
