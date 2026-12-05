import { CONNECTORS_CATALOG } from './connectorsCatalog.js';

export const LIVE_CONNECTOR_IDS = Object.freeze(CONNECTORS_CATALOG.map((item) => item.id));
export const PLATFORM_ACCOUNTS_STORAGE_KEY = 'plus-ai-connected-platforms-v1';

const TELEGRAM_TOKEN_PATTERN = /^\d{5,16}:[A-Za-z0-9_-]{20,120}$/;
const TELEGRAM_CHAT_ID_PATTERN = /^(?:-?\d{1,20}|@[A-Za-z][A-Za-z0-9_]{3,63})$/;
const GITHUB_TOKEN_PATTERN = /^(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})$/;

const GOOGLE_OAUTH_IDS = new Set([
  'gmail',
  'google-drive',
  'google-calendar',
  'google-sheets',
  'google-docs',
  'google-slides',
  'google-keep',
  'google-forms',
  'google-meet',
  'google-cloud'
]);

const PLATFORM_SPECS = Object.freeze({
  telegram: { mode: 'telegram', portalUrl: 'https://t.me/BotFather' },
  github: { mode: 'github', portalUrl: 'https://github.com/settings/tokens' },
  gmail: { mode: 'google_oauth', portalUrl: 'https://myaccount.google.com/permissions' },
  'google-drive': { mode: 'google_oauth', portalUrl: 'https://myaccount.google.com/permissions' },
  'google-calendar': { mode: 'google_oauth', portalUrl: 'https://calendar.google.com' },
  'google-sheets': { mode: 'google_oauth', portalUrl: 'https://sheets.google.com' },
  'google-docs': { mode: 'google_oauth', portalUrl: 'https://docs.google.com' },
  'google-slides': { mode: 'google_oauth', portalUrl: 'https://slides.google.com' },
  'google-keep': { mode: 'google_oauth', portalUrl: 'https://keep.google.com' },
  'google-forms': { mode: 'google_oauth', portalUrl: 'https://forms.google.com' },
  'google-meet': { mode: 'google_oauth', portalUrl: 'https://meet.google.com' },
  'google-cloud': { mode: 'google_oauth', portalUrl: 'https://console.cloud.google.com' },

  cloudflare: {
    mode: 'api_token',
    placeholder: 'Cloudflare API Token...',
    hintAr: 'أدخل Cloudflare API Token للتحقق الحي من حالة التوكن وربط حسابك:',
    hintEn: 'Enter your Cloudflare API Token to verify live against Cloudflare:',
    portalUrl: 'https://dash.cloudflare.com/profile/api-tokens'
  },
  discord: {
    mode: 'api_token',
    placeholder: 'Discord Bot Token أو Webhook URL...',
    hintAr: 'أدخل Discord Bot Token أو رابط Discord Webhook للربط المباشر:',
    hintEn: 'Enter a Discord Bot Token or Discord Webhook URL to connect live:',
    portalUrl: 'https://discord.com/developers/applications'
  },
  notion: {
    mode: 'api_token',
    placeholder: 'ntn_... أو secret_...',
    hintAr: 'أدخل Notion Integration Token للتحقق الحي من مساحة العمل:',
    hintEn: 'Enter your Notion Internal Integration Token to connect your workspace:',
    portalUrl: 'https://www.notion.so/my-integrations'
  },
  figma: {
    mode: 'api_token',
    placeholder: 'figd_...',
    hintAr: 'أدخل Figma Personal Access Token لربط حساب التصميم الخاص بك:',
    hintEn: 'Enter your Figma Personal Access Token to verify your account:',
    portalUrl: 'https://www.figma.com/developers/api#access-tokens'
  },
  gitlab: {
    mode: 'api_token',
    placeholder: 'glpat-...',
    hintAr: 'أدخل GitLab Personal Access Token لربط مستودعاتك:',
    hintEn: 'Enter your GitLab Personal Access Token to connect your account:',
    portalUrl: 'https://gitlab.com/-/user_settings/personal_access_tokens'
  },
  vercel: {
    mode: 'api_token',
    placeholder: 'Vercel Access Token...',
    hintAr: 'أدخل Vercel Access Token للتحقق الحي من حساب النشر:',
    hintEn: 'Enter your Vercel Access Token to link your deployment account:',
    portalUrl: 'https://vercel.com/account/tokens'
  },
  linear: {
    mode: 'api_token',
    placeholder: 'lin_api_...',
    hintAr: 'أدخل Linear Personal API Key للتحقق من مساحة العمل:',
    hintEn: 'Enter your Linear Personal API Key to verify your workspace:',
    portalUrl: 'https://linear.app/settings/api'
  },
  asana: {
    mode: 'api_token',
    placeholder: 'Asana Personal Access Token...',
    hintAr: 'أدخل Asana Personal Access Token للربط المباشر:',
    hintEn: 'Enter your Asana Personal Access Token to connect live:',
    portalUrl: 'https://app.asana.com/0/my-apps'
  },
  airtable: {
    mode: 'api_token',
    placeholder: 'pat...',
    hintAr: 'أدخل Airtable Personal Access Token لربط قواعدك:',
    hintEn: 'Enter your Airtable Personal Access Token to verify access:',
    portalUrl: 'https://airtable.com/create/tokens'
  },
  dropbox: {
    mode: 'api_token',
    placeholder: 'sl....',
    hintAr: 'أدخل Dropbox OAuth Access Token لربط حساب الملفات:',
    hintEn: 'Enter your Dropbox OAuth Access Token to connect your account:',
    portalUrl: 'https://www.dropbox.com/developers/apps'
  },
  hubspot: {
    mode: 'api_token',
    placeholder: 'pat-na1-...',
    hintAr: 'أدخل HubSpot Private App Token لربط نظام العملاء:',
    hintEn: 'Enter your HubSpot Private App Token to verify CRM access:',
    portalUrl: 'https://app.hubspot.com/'
  },
  stripe: {
    mode: 'api_token',
    placeholder: 'rk_live_... أو sk_test_...',
    hintAr: 'أدخل Stripe Restricted / Secret Key للتحقق الحي من الحساب:',
    hintEn: 'Enter your Stripe Restricted or Secret Key to verify your account:',
    portalUrl: 'https://dashboard.stripe.com/apikeys'
  },
  spotify: {
    mode: 'api_token',
    placeholder: 'Spotify OAuth Token...',
    hintAr: 'أدخل Spotify OAuth Access Token لربط حسابك:',
    hintEn: 'Enter your Spotify OAuth Access Token to connect your profile:',
    portalUrl: 'https://developer.spotify.com/dashboard'
  },
  whatsapp: {
    mode: 'api_token',
    placeholder: 'EAA... (WhatsApp Cloud Token)',
    hintAr: 'أدخل Meta WhatsApp Cloud API Token للربط مع منصة واتساب للأعمال:',
    hintEn: 'Enter your Meta WhatsApp Cloud API Token to verify connection:',
    portalUrl: 'https://developers.facebook.com/apps/'
  },
  instagram: {
    mode: 'api_token',
    placeholder: 'Instagram Graph Access Token...',
    hintAr: 'أدخل Instagram Graph API Token لربط حسابك:',
    hintEn: 'Enter your Instagram Graph API Access Token to verify profile:',
    portalUrl: 'https://developers.facebook.com/apps/'
  },
  x: {
    mode: 'api_token',
    placeholder: 'X API Bearer Token...',
    hintAr: 'أدخل X (Twitter) API v2 Token للتحقق الحي من الحساب:',
    hintEn: 'Enter your X (Twitter) API v2 User Token to connect:',
    portalUrl: 'https://developer.x.com/en/portal/dashboard'
  },
  zoom: {
    mode: 'api_token',
    placeholder: 'Zoom OAuth Access Token...',
    hintAr: 'أدخل Zoom OAuth Access Token لربط اجتماعاتك:',
    hintEn: 'Enter your Zoom OAuth Access Token to link your account:',
    portalUrl: 'https://marketplace.zoom.us/'
  },
  postman: {
    mode: 'api_token',
    placeholder: 'PMAK-...',
    hintAr: 'أدخل Postman API Key للتحقق الحي من حسابك:',
    hintEn: 'Enter your Postman API Key to verify your workspace:',
    portalUrl: 'https://web.postman.co/settings/me/api-keys'
  },

  trello: {
    mode: 'dual_field',
    secondaryLabelAr: 'مفتاح Trello API Key',
    secondaryLabelEn: 'Trello API Key',
    secondaryPlaceholder: '32-char API Key...',
    placeholder: 'Trello Token...',
    hintAr: 'أدخل Trello API Key والتوكن للتحقق من حسابك عبر Trello API:',
    hintEn: 'Enter your Trello API Key and Token to verify live:',
    portalUrl: 'https://trello.com/power-ups/admin'
  },
  jira: {
    mode: 'dual_field',
    secondaryLabelAr: 'نطاق Atlassian (مثال: team.atlassian.net)',
    secondaryLabelEn: 'Atlassian Domain (e.g. team.atlassian.net)',
    secondaryPlaceholder: 'your-team.atlassian.net',
    placeholder: 'email@domain.com:atlassian_api_token',
    hintAr: 'أدخل نطاق Jira ثم البريد:التوكن (email:api_token) للتحقق الحي:',
    hintEn: 'Enter your Jira domain and email:api_token to verify your account:',
    portalUrl: 'https://id.atlassian.com/manage-profile/security/api-tokens'
  },
  shopify: {
    mode: 'dual_field',
    secondaryLabelAr: 'نطاق المتجر (myshop.myshopify.com)',
    secondaryLabelEn: 'Store Domain (myshop.myshopify.com)',
    secondaryPlaceholder: 'myshop.myshopify.com',
    placeholder: 'shpat_... (Admin Access Token)',
    hintAr: 'أدخل نطاق متجر Shopify و Admin API Token للربط الفعلي:',
    hintEn: 'Enter your Shopify store domain and Admin API Token to connect:',
    portalUrl: 'https://admin.shopify.com/'
  },
  supabase: {
    mode: 'dual_field',
    secondaryLabelAr: 'رابط مشروع Supabase',
    secondaryLabelEn: 'Supabase Project URL',
    secondaryPlaceholder: 'https://xyzcompany.supabase.co',
    placeholder: 'Supabase Anon / Service Key...',
    hintAr: 'أدخل رابط مشروع Supabase ومفتاح API للتحقق الحي من قاعدة البيانات:',
    hintEn: 'Enter your Supabase project URL and API key to verify connection:',
    portalUrl: 'https://supabase.com/dashboard'
  },
  paypal: {
    mode: 'dual_field',
    secondaryLabelAr: 'PayPal Client ID',
    secondaryLabelEn: 'PayPal Client ID',
    secondaryPlaceholder: 'Client ID...',
    placeholder: 'PayPal Client Secret...',
    hintAr: 'أدخل PayPal Client ID و Client Secret للتحقق الحي من تطبيق الدفع:',
    hintEn: 'Enter your PayPal Client ID and Secret to verify live OAuth:',
    portalUrl: 'https://developer.paypal.com/dashboard/applications'
  },

  firebase: {
    mode: 'public_handle',
    placeholder: 'your-firebase-project-id',
    hintAr: 'أدخل معرف مشروع Firebase (Project ID) للتحقق والربط:',
    hintEn: 'Enter your Firebase Project ID to verify and connect:',
    portalUrl: 'https://console.firebase.google.com/'
  },
  youtube: {
    mode: 'public_handle',
    placeholder: 'https://youtube.com/@channel أو @handle',
    hintAr: 'أدخل رابط قناة أو فيديو YouTube (أو @handle) للتحقق الحي:',
    hintEn: 'Enter a YouTube channel (@handle) or video URL to link live:',
    portalUrl: 'https://www.youtube.com/'
  },
  reddit: {
    mode: 'public_handle',
    placeholder: 'اسم المستخدم في Reddit (بدون u/)',
    hintAr: 'أدخل اسم المستخدم في Reddit للتحقق من الحساب وربطه:',
    hintEn: 'Enter your Reddit username to verify and link your profile:',
    portalUrl: 'https://www.reddit.com/'
  },
  'stack-overflow': {
    mode: 'public_handle',
    placeholder: 'رقم معرف المستخدم (User ID مثال: 22656)',
    hintAr: 'أدخل رقم معرف حساب Stack Overflow للتحقق الحي من السمعة والملف:',
    hintEn: 'Enter your Stack Overflow numeric User ID to verify your profile:',
    portalUrl: 'https://stackoverflow.com/users'
  },
  docker: {
    mode: 'public_handle',
    placeholder: 'اسم مستخدم Docker Hub',
    hintAr: 'أدخل اسم مستخدم Docker Hub للتحقق الحي وربط الحساب:',
    hintEn: 'Enter your Docker Hub username to verify and connect:',
    portalUrl: 'https://hub.docker.com/'
  },
  replit: {
    mode: 'public_handle',
    placeholder: '@username في Replit',
    hintAr: 'أدخل اسم مستخدم Replit لربط حسابك البرمجي:',
    hintEn: 'Enter your Replit username to link your coding profile:',
    portalUrl: 'https://replit.com/'
  },

  wikipedia: {
    mode: 'service_link',
    hintAr: 'تحقق من الاتصال الحي بموسوعة Wikipedia وربطها بمحرك البحث داخل المحادثة:',
    hintEn: 'Verify live connection to Wikipedia REST API and enable inside chat:',
    portalUrl: 'https://www.wikipedia.org/'
  },
  'web-search': {
    mode: 'service_link',
    hintAr: 'اختبار وربط محرك البحث المباشر على الويب لجلب أحدث المصادر:',
    hintEn: 'Test and link live web search grounding for real-time sources:',
    portalUrl: 'https://www.google.com/'
  },
  'google-search': {
    mode: 'service_link',
    hintAr: 'ربط وتفعيل استعلامات البحث الفورية والمصادر الموثوقة في Plus AI:',
    hintEn: 'Connect and verify real-time search grounding in Plus AI:',
    portalUrl: 'https://www.google.com/'
  },
  'google-maps': {
    mode: 'service_link',
    hintAr: 'التحقق من جاهزية خرائط Google والأماكن والمسارات داخل المحادثة:',
    hintEn: 'Verify live Google Maps & Places integration status:',
    portalUrl: 'https://maps.google.com/'
  },
  'google-translate': {
    mode: 'service_link',
    hintAr: 'ربط وتفعيل محرك الترجمة الفورية لـ 40 لغة عالمية في جميع الأدوات:',
    hintEn: 'Connect and activate instant 40-language translation across tools:',
    portalUrl: 'https://translate.google.com/'
  },
  'google-assistant': {
    mode: 'service_link',
    hintAr: 'ربط وتفعيل المساعد الصوتي والمكالمات المباشرة والصوت العصبي:',
    hintEn: 'Verify and connect interactive Voice Call & neural speech tools:',
    portalUrl: ''
  },
  'google-gemini': {
    mode: 'service_link',
    hintAr: 'فحص جاهزية محرك الذكاء التوليدي وتحليل الوسائط والصور:',
    hintEn: 'Verify generative AI engine & media analysis readiness:',
    portalUrl: ''
  },
  python: {
    mode: 'service_link',
    hintAr: 'ربط بيئة Python لتحليل البيانات وتوليد السكربتات الذكية داخل المحادثة:',
    hintEn: 'Link Python data science & smart scripting environment in chat:',
    portalUrl: 'https://www.python.org/'
  },
  typescript: {
    mode: 'service_link',
    hintAr: 'ربط بيئة TypeScript لبناء وتدقيق الواجهات والخوادم بدقة الأنواع:',
    hintEn: 'Link TypeScript type-safe coding workspace inside chat:',
    portalUrl: 'https://www.typescriptlang.org/'
  }
});

export function getConnectorPlatformSpec(id) {
  if (typeof id !== 'string') return null;
  return PLATFORM_SPECS[id] || null;
}

export function isLiveApiConnectorId(id) {
  return typeof id === 'string' && Object.prototype.hasOwnProperty.call(PLATFORM_SPECS, id);
}

export function isGoogleOAuthConnectorId(id) {
  return GOOGLE_OAUTH_IDS.has(id);
}

export function sanitizeConnectorSecret(text = '', secret = '') {
  let cleaned = typeof text === 'string' ? text : String(text || '');
  if (secret && typeof secret === 'string' && secret.trim().length >= 6) {
    cleaned = cleaned.split(secret.trim()).join('[REDACTED]');
  }
  return cleaned
    .replace(/bot\d{5,16}:[A-Za-z0-9_-]{16,}/g, 'bot[REDACTED]')
    .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{12,}|github_pat_[A-Za-z0-9_]{12,})\b/g, '[REDACTED_GITHUB_TOKEN]')
    .replace(/\bBearer\s+[A-Za-z0-9._-]{16,}/gi, 'Bearer [REDACTED]');
}

export function validateTelegramBotToken(rawToken) {
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!token) {
    return { valid: false, token: '', error: 'يرجى إدخال رمز البوت (Bot Token) من @BotFather أولاً.' };
  }
  if (!TELEGRAM_TOKEN_PATTERN.test(token)) {
    return {
      valid: false,
      token: '',
      error: 'صيغة توكن تليجرام غير صحيحة. يجب أن تكون مثل: 123456789:ABCdef...'
    };
  }
  return { valid: true, token, error: '' };
}

export function validateTelegramSendInput(rawChatId, rawText) {
  const chatId = typeof rawChatId === 'string' ? rawChatId.trim() : String(rawChatId || '').trim();
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!chatId) {
    return { valid: false, chatId: '', text: '', error: 'يرجى إدخال Chat ID أو معرف القناة.' };
  }
  if (!TELEGRAM_CHAT_ID_PATTERN.test(chatId)) {
    return {
      valid: false,
      chatId: '',
      text: '',
      error: 'صيغة Chat ID غير صالحة (أدخل رقماً مثل 123456789 أو @username).'
    };
  }
  if (!text) {
    return { valid: false, chatId, text: '', error: 'يرجى كتابة نص الرسالة المراد إرسالها.' };
  }
  if (text.length > 4000) {
    return { valid: false, chatId, text: '', error: 'نص الرسالة طويل جداً (الحد الأقصى 4000 حرف).' };
  }
  return { valid: true, chatId, text, error: '' };
}

export function validateGitHubToken(rawToken) {
  const token = typeof rawToken === 'string' ? rawToken.trim() : '';
  if (!token) {
    return { valid: false, token: '', error: 'يرجى إدخال GitHub Personal Access Token أولاً.' };
  }
  if (/\s/.test(token) || token.length < 16 || token.length > 260) {
    return { valid: false, token: '', error: 'صيغة توكن GitHub غير صالحة.' };
  }
  if (!GITHUB_TOKEN_PATTERN.test(token) && token.length < 24) {
    return {
      valid: false,
      token: '',
      error: 'صيغة توكن GitHub غير صحيحة (يبدأ عادةً بـ ghp_ أو github_pat_).'
    };
  }
  return { valid: true, token, error: '' };
}

export function normalizeStrictPlatformHost(rawDomain = '', requiredSuffix = '') {
  const stripped = String(rawDomain || '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .split('/')[0]
    .trim()
    .toLowerCase();
  if (!stripped || !/^[a-z0-9][a-z0-9.-]{2,120}$/.test(stripped)) return '';
  if (requiredSuffix && !stripped.endsWith(requiredSuffix)) return '';
  return stripped;
}

export function validatePlatformConnectInput(connectorId, { token = '', secondary = '' } = {}) {
  const spec = getConnectorPlatformSpec(connectorId);
  if (!spec) {
    return { valid: false, error: 'المنصة المطلوبة غير معروفة.' };
  }
  const cleanToken = typeof token === 'string' ? token.trim() : '';
  const cleanSecondary = typeof secondary === 'string' ? secondary.trim() : '';

  if (spec.mode === 'service_link') {
    return { valid: true, token: cleanToken, secondary: cleanSecondary, error: '' };
  }

  if (spec.mode === 'dual_field') {
    if (!cleanSecondary || !cleanToken) {
      return { valid: false, error: 'يرجى ملء جميع الحقول المطلوبة للربط بهذه المنصة.' };
    }
    if (connectorId === 'jira' && !normalizeStrictPlatformHost(cleanSecondary, '.atlassian.net')) {
      return { valid: false, error: 'أدخل نطاق Jira صحيح ينتهي بـ .atlassian.net' };
    }
    if (connectorId === 'shopify' && !normalizeStrictPlatformHost(cleanSecondary, '.myshopify.com')) {
      return { valid: false, error: 'أدخل نطاق Shopify صحيح ينتهي بـ .myshopify.com' };
    }
    if (connectorId === 'supabase' && !normalizeStrictPlatformHost(cleanSecondary, '.supabase.co')) {
      return { valid: false, error: 'أدخل رابط مشروع Supabase صحيح ينتهي بـ .supabase.co' };
    }
    return { valid: true, token: cleanToken, secondary: cleanSecondary, error: '' };
  }

  if (!cleanToken) {
    return { valid: false, error: 'يرجى إدخال بيانات الربط أو التوكن أولاً.' };
  }

  if (connectorId === 'firebase' && !/^[a-z][a-z0-9-]{4,30}$/.test(cleanToken)) {
    return { valid: false, error: 'معرّف مشروع Firebase غير صالح (أحرف إنجليزية صغيرة وأرقام وشرطة).' };
  }
  if (connectorId === 'stack-overflow' && !/^\d{1,12}$/.test(cleanToken)) {
    return { valid: false, error: 'أدخل رقم معرف مستخدم Stack Overflow الصحيح (أرقام فقط).' };
  }
  if (spec.mode === 'api_token' && (cleanToken.length < 10 || /\s/.test(cleanToken))) {
    return { valid: false, error: 'صيغة التوكن غير صالحة (تأكد من نسخه كاملاً بدون مسافات).' };
  }

  return { valid: true, token: cleanToken, secondary: cleanSecondary, error: '' };
}

export function buildTelegramApiUrl(token, method) {
  const cleanToken = encodeURIComponent(String(token || '').trim());
  const cleanMethod = String(method || '').replace(/[^a-zA-Z0-9_]/g, '');
  return `https://api.telegram.org/bot${cleanToken}/${cleanMethod}`;
}

export function parseGmailOverview(profileData, messagesData) {
  const emailAddress = typeof profileData?.emailAddress === 'string'
    ? profileData.emailAddress.trim()
    : '';
  const messagesTotal = Number.isFinite(Number(profileData?.messagesTotal))
    ? Number(profileData.messagesTotal)
    : 0;
  const recentMessageCount = Array.isArray(messagesData?.messages)
    ? messagesData.messages.length
    : 0;
  return {
    emailAddress,
    messagesTotal,
    recentMessageCount
  };
}

export function parseDriveFilesOverview(driveData) {
  const rawFiles = Array.isArray(driveData?.files) ? driveData.files : [];
  const files = rawFiles
    .filter((f) => f && typeof f.name === 'string' && f.name.trim())
    .slice(0, 5)
    .map((f) => ({
      id: typeof f.id === 'string' ? f.id : f.name,
      name: f.name.trim(),
      mimeType: typeof f.mimeType === 'string' ? f.mimeType : ''
    }));
  return {
    files,
    count: files.length
  };
}

export function loadSavedPlatformAccounts(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage || typeof storage.getItem !== 'function') return {};
  try {
    const raw = storage.getItem(PLATFORM_ACCOUNTS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const safe = {};
    for (const [id, info] of Object.entries(parsed)) {
      if (isLiveApiConnectorId(id) && info && typeof info === 'object' && typeof info.label === 'string') {
        safe[id] = {
          label: info.label.slice(0, 120),
          detail: typeof info.detail === 'string' ? info.detail.slice(0, 200) : '',
          verifiedAt: Number(info.verifiedAt) || Date.now()
        };
      }
    }
    return safe;
  } catch {
    return {};
  }
}

export function saveSavedPlatformAccounts(accounts = {}, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const safe = {};
  if (accounts && typeof accounts === 'object') {
    for (const [id, info] of Object.entries(accounts)) {
      if (isLiveApiConnectorId(id) && info && typeof info === 'object' && typeof info.label === 'string' && info.label.trim()) {
        safe[id] = {
          label: info.label.trim().slice(0, 120),
          detail: typeof info.detail === 'string' ? info.detail.trim().slice(0, 200) : '',
          verifiedAt: Number(info.verifiedAt) || Date.now()
        };
      }
    }
  }
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(PLATFORM_ACCOUNTS_STORAGE_KEY, JSON.stringify(safe));
    } catch {
      // Ignore storage quota errors.
    }
  }
  return safe;
}

export function formatConnectedPlatformsSummary(connectedIds = [], liveState = {}) {
  const safeIds = Array.isArray(connectedIds) ? connectedIds : [];
  const nameById = new Map(CONNECTORS_CATALOG.map((item) => [item.id, item.name]));
  const result = [];
  const seen = new Set();

  for (const id of safeIds) {
    if (typeof id !== 'string' || seen.has(id) || !isLiveApiConnectorId(id)) continue;
    seen.add(id);
    const name = nameById.get(id) || id;
    let accountLabel = '';
    if (id === 'telegram' && liveState?.telegram?.bot) {
      accountLabel = liveState.telegram.bot.username
        ? `@${liveState.telegram.bot.username}`
        : (liveState.telegram.bot.firstName || 'Bot Connected');
    } else if (id === 'github' && liveState?.github?.account?.login) {
      accountLabel = `@${liveState.github.account.login}`;
    } else if (isGoogleOAuthConnectorId(id) && liveState?.workspace?.email) {
      accountLabel = liveState.workspace.email;
    } else if (liveState?.accounts?.[id]?.label) {
      accountLabel = liveState.accounts[id].label;
    }
    result.push({
      id,
      name,
      ...(accountLabel ? { accountLabel: String(accountLabel).slice(0, 120) } : {})
    });
    if (result.length >= 20) break;
  }
  return result;
}

export function buildConnectedPlatformsDirective(connectedPlatforms = []) {
  if (!Array.isArray(connectedPlatforms) || connectedPlatforms.length === 0) return '';
  const lines = connectedPlatforms
    .filter((entry) => entry && typeof entry.id === 'string' && entry.id.trim())
    .slice(0, 20)
    .map((entry) => {
      const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim() : entry.id.trim();
      const label = typeof entry.accountLabel === 'string' && entry.accountLabel.trim()
        ? ` (${entry.accountLabel.trim()})`
        : '';
      return `- ${name}${label}`;
    });
  if (lines.length === 0) return '';
  return `[المنصات والأدوات المربوطة حالياً من قبل المستخدم]:\n${lines.join('\n')}`;
}

