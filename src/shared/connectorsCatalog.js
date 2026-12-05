export const CONNECTORS_STORAGE_KEY = 'thaka-connected-connectors-v2';

export const DEFAULT_CONNECTED_CONNECTOR_IDS = ['telegram', 'gmail', 'google-drive'];

export const CONNECTORS_CATALOG = [
  { id: 'telegram', brandKey: 'telegram', name: 'Telegram', logo: 'https://cdn.simpleicons.org/telegram/26A5E4', descAr: 'إدارة الرسائل والبوتات والتفاعل الذكي', descEn: 'Manage messages, bots & smart interaction' },
  { id: 'gmail', brandKey: 'gmail', name: 'Gmail', logo: 'https://cdn.simpleicons.org/gmail/EA4335', descAr: 'قراءة وتلخيص وصياغة رسائل البريد الإلكتروني', descEn: 'Read and manage Gmail' },
  { id: 'google-drive', brandKey: 'google-drive', name: 'Google Drive', logo: 'https://cdn.simpleicons.org/googledrive/4285F4', descAr: 'ملفات Drive و Docs و Sheets و Slides', descEn: 'Drive, Docs, Sheets or Slides' },
  { id: 'cloudflare', brandKey: 'cloudflare', name: 'Cloudflare', logo: 'https://cdn.simpleicons.org/cloudflare/F38020', descAr: 'إدارة النطاقات والخدمات السحابية', descEn: 'Manage domains, Workers & edge services' },
  { id: 'figma', brandKey: 'figma', name: 'Figma', logo: 'https://cdn.simpleicons.org/figma/F24E1E', descAr: 'قراءة التصاميم وتحويلها لواجهات', descEn: 'Inspect designs and convert to interfaces' },
  { id: 'github', brandKey: 'github', name: 'GitHub', logo: 'https://cdn.simpleicons.org/github/181717', descAr: 'إدارة المستودعات ومراجعة الأكواد', descEn: 'Manage repositories and review code' },
  { id: 'notion', brandKey: 'notion', name: 'Notion', logo: 'https://cdn.simpleicons.org/notion/000000', descAr: 'تنظيم الملاحظات وقواعد البيانات', descEn: 'Organize notes and workspace databases' },
  { id: 'replit', brandKey: 'replit', name: 'Replit', logo: 'https://cdn.simpleicons.org/replit/FD5402', descAr: 'تشغيل وكتابة المشاريع البرمجية', descEn: 'Run and build coding projects online' },
  { id: 'youtube', brandKey: 'youtube', name: 'YouTube', logo: 'https://cdn.simpleicons.org/youtube/FF0000', descAr: 'تلخيص الفيديوهات واستخراج النقاط', descEn: 'Summarize videos and extract key points' },
  { id: 'google-calendar', brandKey: 'google-calendar', name: 'Google Calendar', logo: 'https://cdn.simpleicons.org/googlecalendar/4285F4', descAr: 'جدولة المواعيد والتذكيرات', descEn: 'Schedule events and smart reminders' },
  { id: 'google-sheets', brandKey: 'google-sheets', name: 'Google Sheets', logo: 'https://cdn.simpleicons.org/googlesheets/34A853', descAr: 'تحليل الجداول والبيانات', descEn: 'Analyze spreadsheets and formulas' },
  { id: 'google-docs', brandKey: 'google-docs', name: 'Google Docs', logo: 'https://cdn.simpleicons.org/googledocs/4285F4', descAr: 'كتابة وتلخيص المستندات', descEn: 'Draft and summarize documents' },
  { id: 'whatsapp', brandKey: 'whatsapp', name: 'WhatsApp', logo: 'https://cdn.simpleicons.org/whatsapp/25D366', descAr: 'تنظيم المحادثات والرد الذكي', descEn: 'Organize chats and smart replies' },
  { id: 'discord', brandKey: 'discord', name: 'Discord', logo: 'https://cdn.simpleicons.org/discord/5865F2', descAr: 'إدارة السيرفرات وتلخيص الدردشات', descEn: 'Manage servers and summarize channels' },
  { id: 'spotify', brandKey: 'spotify', name: 'Spotify', logo: 'https://cdn.simpleicons.org/spotify/1DB954', descAr: 'البحث عن الصوتيات وقوائم التشغيل', descEn: 'Find podcasts and audio playlists' },
  { id: 'trello', brandKey: 'trello', name: 'Trello', logo: 'https://cdn.simpleicons.org/trello/0052CC', descAr: 'إدارة المهام ولوحات المشاريع', descEn: 'Manage tasks and project boards' },
  { id: 'web-search', brandKey: 'web-search', name: 'Web Search', logo: 'https://cdn.simpleicons.org/googlechrome/4285F4', descAr: 'البحث الحي وجلب أحدث المعلومات من الإنترنت', descEn: 'Live web search and real-time sources' },
  { id: 'google-maps', brandKey: 'google-maps', name: 'Google Maps', logo: 'https://cdn.simpleicons.org/googlemaps/4285F4', descAr: 'البحث عن الأماكن والاتجاهات القريبة', descEn: 'Discover nearby places and directions' },
  { id: 'google-slides', brandKey: 'google-slides', name: 'Google Slides', logo: 'https://cdn.simpleicons.org/googleslides/FBBC04', descAr: 'إعداد وتلخيص العروض التقديمية بذكاء', descEn: 'Prepare and summarize slide decks' },
  { id: 'google-keep', brandKey: 'google-keep', name: 'Google Keep', logo: 'https://cdn.simpleicons.org/googlekeep/FFBB00', descAr: 'حفظ الملاحظات السريعة والأفكار وتلخيصها', descEn: 'Capture and organize quick notes' },
  { id: 'google-forms', brandKey: 'google-forms', name: 'Google Forms', logo: 'https://cdn.simpleicons.org/googleforms/7248B9', descAr: 'تصميم الاستبيانات وتحليل نتائج الردود', descEn: 'Create surveys and analyze responses' },
  { id: 'google-meet', brandKey: 'google-meet', name: 'Google Meet', logo: 'https://cdn.simpleicons.org/googlemeet/00897B', descAr: 'جدولة الاجتماعات المرئية وتلخيص نقاطها', descEn: 'Schedule meetings and recap highlights' },
  { id: 'google-translate', brandKey: 'translator-40', name: 'Google Translate', logo: 'https://cdn.simpleicons.org/googletranslate/4285F4', descAr: 'ترجمة فورية دقيقة بين 40 لغة عالمية', descEn: 'Instant translation across 40 languages' },
  { id: 'google-assistant', brandKey: 'voice-call', name: 'Voice Assistant', logo: 'https://cdn.simpleicons.org/googleassistant/4285F4', descAr: 'مكالمات صوتية تفاعلية مباشرة مع المساعد', descEn: 'Real-time interactive AI voice calls' },
  { id: 'google-gemini', brandKey: 'leonardo-ai', name: 'Gemini Tools', logo: 'https://cdn.simpleicons.org/googlegemini/8E75B2', descAr: 'أدوات الذكاء التوليدي وتحليل الوسائط', descEn: 'Generative AI tools and media analysis' },
  { id: 'google-cloud', brandKey: 'google-cloud', name: 'Google Cloud', logo: 'https://cdn.simpleicons.org/googlecloud/4285F4', descAr: 'إدارة الخدمات السحابية والواجهات البرمجية', descEn: 'Manage cloud infrastructure and APIs' },
  { id: 'google-search', brandKey: 'google-search', name: 'Google Search', logo: 'https://cdn.simpleicons.org/google/4285F4', descAr: 'استعلامات البحث الفورية والمصادر الموثوقة', descEn: 'Instant Google queries and verified sources' },
  { id: 'asana', brandKey: 'asana', name: 'Asana', logo: 'https://cdn.simpleicons.org/asana/F06A6A', descAr: 'تتبع المهام الجماعية وتوزيع الجداول', descEn: 'Track team goals and schedules' },
  { id: 'jira', brandKey: 'jira', name: 'Jira', logo: 'https://cdn.simpleicons.org/jirasoftware/0052CC', descAr: 'إدارة التذاكر الهندسية وتتبع الأعطال', descEn: 'Manage tickets and track software issues' },
  { id: 'linear', brandKey: 'linear', name: 'Linear', logo: 'https://cdn.simpleicons.org/linear/5E6AD2', descAr: 'إدارة سباقات التطوير السريع والإصدارات', descEn: 'Run sprints and track releases' },
  { id: 'gitlab', brandKey: 'gitlab', name: 'GitLab', logo: 'https://cdn.simpleicons.org/gitlab/FC6D26', descAr: 'متابعة المستودعات البرمجية وخطوط النشر', descEn: 'Manage repos and CI/CD pipelines' },
  { id: 'stack-overflow', brandKey: 'stack-overflow', name: 'Stack Overflow', logo: 'https://cdn.simpleicons.org/stackoverflow/F58025', descAr: 'البحث عن الحلول البرمجية الموثوقة', descEn: 'Find verified coding solutions' },
  { id: 'dropbox', brandKey: 'dropbox', name: 'Dropbox', logo: 'https://cdn.simpleicons.org/dropbox/0061FF', descAr: 'الوصول إلى الملفات السحابية وتلخيصها', descEn: 'Access and summarize cloud files' },
  { id: 'shopify', brandKey: 'shopify', name: 'Shopify', logo: 'https://cdn.simpleicons.org/shopify/7AB55C', descAr: 'صياغة أوصاف المنتجات ومتابعة المتجر', descEn: 'Write product copy and check orders' },
  { id: 'stripe', brandKey: 'stripe', name: 'Stripe', logo: 'https://cdn.simpleicons.org/stripe/635BFF', descAr: 'مراجعة تقارير المدفوعات والفواتير', descEn: 'Inspect payment and invoice summaries' },
  { id: 'hubspot', brandKey: 'hubspot', name: 'HubSpot', logo: 'https://cdn.simpleicons.org/hubspot/FF7A59', descAr: 'تنظيم بيانات العملاء وحملات التسويق', descEn: 'Organize CRM contacts and campaigns' },
  { id: 'airtable', brandKey: 'airtable', name: 'Airtable', logo: 'https://cdn.simpleicons.org/airtable/18BFFF', descAr: 'قراءة الجداول الذكية وتحديث السجلات', descEn: 'Read and update structured bases' },
  { id: 'zoom', brandKey: 'zoom', name: 'Zoom', logo: 'https://cdn.simpleicons.org/zoom/0B5CFF', descAr: 'تلخيص محاضر الاجتماعات واستخراج التوصيات', descEn: 'Summarize meeting transcripts and actions' },
  { id: 'wikipedia', brandKey: 'wikipedia', name: 'Wikipedia', logo: 'https://cdn.simpleicons.org/wikipedia/000000', descAr: 'استخراج الحقائق والمعلومات الموسوعية', descEn: 'Look up verified encyclopedia facts' },
  { id: 'vercel', brandKey: 'vercel', name: 'Vercel', logo: 'https://cdn.simpleicons.org/vercel/000000', descAr: 'نشر تطبيقات الويب ومعاينة الإصدارات', descEn: 'Deploy web apps and preview builds' },
  { id: 'supabase', brandKey: 'supabase', name: 'Supabase', logo: 'https://cdn.simpleicons.org/supabase/3FCF8E', descAr: 'إدارة قواعد البيانات والمصادقة السريعة', descEn: 'Manage databases and authentication' },
  { id: 'firebase', brandKey: 'firebase', name: 'Firebase', logo: 'https://cdn.simpleicons.org/firebase/DD2C00', descAr: 'قواعد البيانات الفورية وإدارة المستخدمين', descEn: 'Realtime Firestore and app auth' },
  { id: 'python', brandKey: 'python', name: 'Python', logo: 'https://cdn.simpleicons.org/python/3776AB', descAr: 'كتابة السكربتات وتحليل البيانات بلغة بايثون', descEn: 'Write Python scripts and data analysis' },
  { id: 'typescript', brandKey: 'typescript', name: 'TypeScript', logo: 'https://cdn.simpleicons.org/typescript/3178C6', descAr: 'تطوير واجهات وخوادم TypeScript بأمان', descEn: 'Build type-safe TypeScript apps' },
  { id: 'docker', brandKey: 'docker', name: 'Docker', logo: 'https://cdn.simpleicons.org/docker/2496ED', descAr: 'بناء وإدارة الحاويات وبيئات التشغيل', descEn: 'Build and manage containers cleanly' },
  { id: 'postman', brandKey: 'postman', name: 'Postman', logo: 'https://cdn.simpleicons.org/postman/FF6C37', descAr: 'اختبار واجهات API وتوليد الطلبات', descEn: 'Test REST APIs and debug requests' },
  { id: 'reddit', brandKey: 'reddit', name: 'Reddit', logo: 'https://cdn.simpleicons.org/reddit/FF4500', descAr: 'تلخيص النقاشات والمنشورات الرائجة', descEn: 'Summarize threads and trending posts' },
  { id: 'x', brandKey: 'x', name: 'X (Twitter)', logo: 'https://cdn.simpleicons.org/x/000000', descAr: 'صياغة التغريدات وتلخيص المواضيع', descEn: 'Draft posts and summarize trends' },
  { id: 'instagram', brandKey: 'instagram', name: 'Instagram', logo: 'https://cdn.simpleicons.org/instagram/E4405F', descAr: 'كتابة أوصاف المنشورات وأفكار المحتوى', descEn: 'Craft captions and content ideas' },
  { id: 'paypal', brandKey: 'paypal', name: 'PayPal', logo: 'https://cdn.simpleicons.org/paypal/003087', descAr: 'متابعة المدفوعات والفواتير الإلكترونية', descEn: 'Review online payments and invoices' }
];

const VALID_CONNECTOR_IDS = new Set(CONNECTORS_CATALOG.map((item) => item.id));

export function normalizeConnectedConnectorIds(ids) {
  if (!Array.isArray(ids)) return [...DEFAULT_CONNECTED_CONNECTOR_IDS];
  const filtered = [];
  const seen = new Set();
  for (const rawId of ids) {
    if (typeof rawId === 'string' && VALID_CONNECTOR_IDS.has(rawId) && !seen.has(rawId)) {
      seen.add(rawId);
      filtered.push(rawId);
    }
  }
  return filtered;
}

export function loadConnectedConnectorIds(storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  if (!storage || typeof storage.getItem !== 'function') {
    return [...DEFAULT_CONNECTED_CONNECTOR_IDS];
  }
  try {
    const raw = storage.getItem(CONNECTORS_STORAGE_KEY);
    if (!raw) return [...DEFAULT_CONNECTED_CONNECTOR_IDS];
    const parsed = JSON.parse(raw);
    return normalizeConnectedConnectorIds(parsed);
  } catch {
    return [...DEFAULT_CONNECTED_CONNECTOR_IDS];
  }
}

export function saveConnectedConnectorIds(ids, storage = typeof localStorage !== 'undefined' ? localStorage : null) {
  const normalized = normalizeConnectedConnectorIds(ids);
  if (storage && typeof storage.setItem === 'function') {
    try {
      storage.setItem(CONNECTORS_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore quota / privacy mode storage errors cleanly.
    }
  }
  return normalized;
}

export function toggleConnectorId(connectedIds, targetId) {
  if (!VALID_CONNECTOR_IDS.has(targetId)) {
    return normalizeConnectedConnectorIds(connectedIds);
  }
  const normalized = normalizeConnectedConnectorIds(connectedIds);
  if (normalized.includes(targetId)) {
    return normalized.filter((id) => id !== targetId);
  }
  return [...normalized, targetId];
}

export function filterConnectors(query = '', catalog = CONNECTORS_CATALOG) {
  const trimmed = String(query || '').trim().toLowerCase();
  if (!trimmed) return catalog;
  return catalog.filter((item) => (
    item.name.toLowerCase().includes(trimmed)
    || item.descAr.toLowerCase().includes(trimmed)
    || item.descEn.toLowerCase().includes(trimmed)
  ));
}

export function resolveConnectorsCopy(langCode = 'ar') {
  const isArabic = langCode === 'ar';
  return {
    entryTitle: isArabic ? 'المكونات الإضافية والموصلات' : 'Plugins & Connectors',
    entrySub: isArabic ? 'ربط جميع المنصات الـ 50 والأدوات الذكية' : 'Connect all 50 platforms & smart tools',
    activeBadge: (count) => (isArabic ? `${count} مفعّلة` : `${count} active`),
    screenTitle: isArabic ? 'المكونات الإضافية' : 'Plugins & Connectors',
    backAria: isArabic ? 'العودة إلى الإعدادات' : 'Back to settings',
    installedLabel: isArabic ? 'المثبّتة' : 'Installed',
    installedEmpty: isArabic ? 'لم تقم بتفعيل أي موصل بعد. اضغط + لتفعيل الأدوات.' : 'No active plugins yet. Tap + to connect.',
    searchPlaceholder: isArabic ? 'بحث في المكونات الإضافية (50)...' : 'Search 50 plugins & connectors...',
    popularLabel: isArabic ? 'الأكثر رواجاً' : 'Popular',
    emptySearch: isArabic ? 'لا توجد موصلات مطابقة لبحثك.' : 'No connectors match your search.',
    connectAria: (name) => (isArabic ? `تفعيل ${name}` : `Connect ${name}`),
    disconnectAria: (name) => (isArabic ? `إلغاء ربط ${name}` : `Disconnect ${name}`)
  };
}
