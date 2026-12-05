export const AGENT_MAX_STEPS = 8;

export const AGENT_TOOL_NAMES = Object.freeze([
  'web_search',
  'read_url',
  'code_execution',
  'phone_deep_link',
  'calculator',
  'create_text_file'
]);

const ALLOWED_DEEP_LINK_PROTOCOLS = new Set([
  'https:',
  'http:',
  'tel:',
  'sms:',
  'mailto:',
  'geo:',
  'tg:',
  'whatsapp:',
  'intent:'
]);

const SAFE_TEXT_FILE_EXTENSIONS = new Set([
  'txt',
  'md',
  'csv',
  'json',
  'html',
  'xml',
  'yaml',
  'yml'
]);

const MIME_BY_EXTENSION = {
  txt: 'text/plain;charset=utf-8',
  md: 'text/markdown;charset=utf-8',
  csv: 'text/csv;charset=utf-8',
  json: 'application/json;charset=utf-8',
  html: 'text/html;charset=utf-8',
  xml: 'application/xml;charset=utf-8',
  yaml: 'text/yaml;charset=utf-8',
  yml: 'text/yaml;charset=utf-8'
};

export function getAgentToolMeta(toolName, lang = 'ar') {
  const isArabic = lang === 'ar';
  switch (toolName) {
    case 'web_search':
      return {
        id: 'web_search',
        label: isArabic ? 'بحث الويب الحي (Google Search)' : 'Live Web Search (Google Search)',
        runningLabel: isArabic ? 'جاري البحث في الإنترنت...' : 'Searching the web...',
        completedLabel: isArabic ? 'تم البحث وجلب المصادر' : 'Search & sources analyzed'
      };
    case 'read_url':
      return {
        id: 'read_url',
        label: isArabic ? 'قراءة وتحليل الرابط (URL Context)' : 'Read URL (URL Context)',
        runningLabel: isArabic ? 'جاري قراءة وتحليل الصفحة...' : 'Reading & analyzing URL...',
        completedLabel: isArabic ? 'تم تحليل محتوى الرابط' : 'Page analyzed'
      };
    case 'code_execution':
      return {
        id: 'code_execution',
        label: isArabic ? 'التنفيذ البرمجي (Python Code Execution)' : 'Code Execution (Python Runtime)',
        runningLabel: isArabic ? 'جاري كتابة وتشغيل الكود...' : 'Writing & running code...',
        completedLabel: isArabic ? 'تم تشغيل الكود والتحقق من النتائج' : 'Code executed successfully'
      };
    case 'phone_deep_link':
      return {
        id: 'phone_deep_link',
        label: isArabic ? 'أوامر الهاتف والروابط المباشرة (Deep Links)' : 'Phone Commands & Deep Links',
        runningLabel: isArabic ? 'جاري تجهيز رابط وأمر الهاتف...' : 'Preparing phone deep link...',
        completedLabel: isArabic ? 'تم توليد الرابط المباشر بنجاح' : 'Deep link & intent ready'
      };
    case 'calculator':
      return {
        id: 'calculator',
        label: isArabic ? 'حاسبة دقيقة' : 'Calculator',
        runningLabel: isArabic ? 'جاري الحساب...' : 'Calculating...',
        completedLabel: isArabic ? 'تم الحساب بدقة' : 'Calculated'
      };
    case 'create_text_file':
      return {
        id: 'create_text_file',
        label: isArabic ? 'إنشاء ملف قابل للتنزيل' : 'Create Downloadable File',
        runningLabel: isArabic ? 'جاري إنشاء الملف...' : 'Creating file...',
        completedLabel: isArabic ? 'تم إنشاء الملف بنجاح' : 'File ready'
      };
    default:
      return {
        id: typeof toolName === 'string' ? toolName : 'tool',
        label: typeof toolName === 'string' && toolName ? toolName : (isArabic ? 'أداة' : 'Tool'),
        runningLabel: isArabic ? 'جاري التنفيذ...' : 'Executing...',
        completedLabel: isArabic ? 'تم التحليل والتنفيذ' : 'Completed'
      };
  }
}

export function resolveAgentStepProgressLabel(toolName, status = 'running', lang = 'ar') {
  const isArabic = lang === 'ar';
  const meta = getAgentToolMeta(toolName, lang);
  if (status === 'error') {
    return isArabic ? 'تعذر إكمال هذه الخطوة' : 'Step failed';
  }
  if (status === 'stopped') {
    return isArabic ? 'تم الإيقاف' : 'Stopped';
  }
  if (status === 'completed') {
    return meta.completedLabel;
  }
  return meta.runningLabel;
}

function normalizeArabicDigitsAndOperators(raw) {
  if (typeof raw !== 'string') return '';
  const arabicZero = 0x0660;
  const persianZero = 0x06f0;
  let out = '';
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code >= arabicZero && code <= arabicZero + 9) {
      out += String(code - arabicZero);
    } else if (code >= persianZero && code <= persianZero + 9) {
      out += String(code - persianZero);
    } else {
      out += raw[i];
    }
  }
  return out
    .replace(/[×✕]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/[،]/g, ',')
    .replace(/\*\*/g, '^')
    .replace(/(\d),(?=\d{3}(?:\D|$))/g, '$1')
    .trim();
}

function tokenizeMath(expr) {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      let numStr = '';
      let dotCount = 0;
      while (i < expr.length && ((expr[i] >= '0' && expr[i] <= '9') || expr[i] === '.')) {
        if (expr[i] === '.') dotCount += 1;
        if (dotCount > 1) {
          return { error: 'صيغة رقم غير صالحة في العملية الحسابية.' };
        }
        numStr += expr[i];
        i += 1;
      }
      if (numStr === '.') {
        return { error: 'صيغة رقم غير صالحة في العملية الحسابية.' };
      }
      const value = Number(numStr);
      if (!Number.isFinite(value)) {
        return { error: 'القيمة الرقمية خارج النطاق المسموح.' };
      }
      tokens.push({ type: 'number', value });
      continue;
    }
    if (/[A-Za-z_]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[A-Za-z0-9_]/.test(expr[i])) {
        ident += expr[i];
        i += 1;
      }
      tokens.push({ type: 'ident', value: ident.toLowerCase() });
      continue;
    }
    if ('+-*/%^(),'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    return { error: `رمز غير مدعوم في الحاسبة: ${ch}` };
  }
  return { tokens };
}

const MATH_FUNCTIONS = {
  sqrt: (args) => {
    if (args.length !== 1 || args[0] < 0) throw new Error('الجذر التربيعي يتطلب رقماً غير سالب.');
    return Math.sqrt(args[0]);
  },
  abs: (args) => {
    if (args.length !== 1) throw new Error('الدالة abs تتطلب معاملاً واحداً.');
    return Math.abs(args[0]);
  },
  round: (args) => {
    if (args.length === 1) return Math.round(args[0]);
    if (args.length === 2) {
      const factor = 10 ** Math.max(0, Math.min(10, Math.trunc(args[1])));
      return Math.round(args[0] * factor) / factor;
    }
    throw new Error('الدالة round تتطلب معاملاً أو معاملين.');
  },
  floor: (args) => {
    if (args.length !== 1) throw new Error('الدالة floor تتطلب معاملاً واحداً.');
    return Math.floor(args[0]);
  },
  ceil: (args) => {
    if (args.length !== 1) throw new Error('الدالة ceil تتطلب معاملاً واحداً.');
    return Math.ceil(args[0]);
  },
  min: (args) => {
    if (args.length < 1) throw new Error('الدالة min تتطلب قيمة واحدة على الأقل.');
    return Math.min(...args);
  },
  max: (args) => {
    if (args.length < 1) throw new Error('الدالة max تتطلب قيمة واحدة على الأقل.');
    return Math.max(...args);
  },
  pow: (args) => {
    if (args.length !== 2) throw new Error('الدالة pow تتطلب معاملين.');
    return args[0] ** args[1];
  },
  log: (args) => {
    if (args.length !== 1 || args[0] <= 0) throw new Error('الدالة log تتطلب رقماً موجباً.');
    return Math.log10(args[0]);
  },
  ln: (args) => {
    if (args.length !== 1 || args[0] <= 0) throw new Error('الدالة ln تتطلب رقماً موجباً.');
    return Math.log(args[0]);
  },
  sin: (args) => {
    if (args.length !== 1) throw new Error('الدالة sin تتطلب معاملاً واحداً.');
    return Math.sin(args[0]);
  },
  cos: (args) => {
    if (args.length !== 1) throw new Error('الدالة cos تتطلب معاملاً واحداً.');
    return Math.cos(args[0]);
  },
  tan: (args) => {
    if (args.length !== 1) throw new Error('الدالة tan تتطلب معاملاً واحداً.');
    return Math.tan(args[0]);
  }
};

export function evaluateMathExpression(rawExpression) {
  const normalized = normalizeArabicDigitsAndOperators(rawExpression);
  if (!normalized || normalized.length > 400) {
    return {
      ok: false,
      expression: typeof rawExpression === 'string' ? rawExpression.trim() : '',
      error: 'يرجى إدخال تعبير رياضي صالح.'
    };
  }

  const tokenized = tokenizeMath(normalized);
  if (tokenized.error) {
    return { ok: false, expression: normalized, error: tokenized.error };
  }
  const tokens = tokenized.tokens;
  if (tokens.length === 0) {
    return { ok: false, expression: normalized, error: 'التعبير الرياضي فارغ.' };
  }

  let cursor = 0;
  const peek = () => tokens[cursor] || null;
  const consume = () => {
    const t = tokens[cursor];
    cursor += 1;
    return t;
  };

  function startsPrimary(tok) {
    if (!tok) return false;
    return tok.type === 'number' || tok.type === 'ident' || (tok.type === 'op' && tok.value === '(');
  }

  function parseExpression() {
    let left = parseTerm();
    while (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parsePower();
    while (peek()?.type === 'op' && (peek().value === '*' || peek().value === '/' || peek().value === '%')) {
      if (peek().value === '%' && !startsPrimary(tokens[cursor + 1])) {
        break;
      }
      const op = consume().value;
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('لا يمكن القسمة على صفر.');
        left /= right;
      } else {
        if (right === 0) throw new Error('لا يمكن أخذ باقي القسمة على صفر.');
        left %= right;
      }
    }
    return left;
  }

  function parsePower() {
    const base = parseUnary();
    if (peek()?.type === 'op' && peek().value === '^') {
      consume();
      const exponent = parsePower();
      return base ** exponent;
    }
    return base;
  }

  function parseUnary() {
    if (peek()?.type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const val = parseUnary();
      return op === '-' ? -val : val;
    }
    return parsePostfix();
  }

  function parsePostfix() {
    let value = parsePrimary();
    while (peek()?.type === 'op' && peek().value === '%' && !startsPrimary(tokens[cursor + 1])) {
      consume();
      value /= 100;
    }
    return value;
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) {
      throw new Error('تعبير رياضي غير مكتمل.');
    }
    if (tok.type === 'number') {
      consume();
      return tok.value;
    }
    if (tok.type === 'ident') {
      consume();
      const name = tok.value;
      if (peek()?.type === 'op' && peek().value === '(') {
        consume();
        const fn = MATH_FUNCTIONS[name];
        if (!fn) {
          throw new Error(`الدالة غير مدعومة: ${name}`);
        }
        const args = [];
        if (!(peek()?.type === 'op' && peek().value === ')')) {
          args.push(parseExpression());
          while (peek()?.type === 'op' && peek().value === ',') {
            consume();
            args.push(parseExpression());
          }
        }
        if (peek()?.type !== 'op' || peek().value !== ')') {
          throw new Error('أقواس الدالة غير مكتملة.');
        }
        consume();
        return fn(args);
      }
      if (name === 'pi') return Math.PI;
      if (name === 'e') return Math.E;
      throw new Error(`معرّف غير معروف في الحاسبة: ${name}`);
    }
    if (tok.type === 'op' && tok.value === '(') {
      consume();
      const inner = parseExpression();
      if (peek()?.type !== 'op' || peek().value !== ')') {
        throw new Error('الأقواس غير متطابقة في العملية الحسابية.');
      }
      consume();
      return inner;
    }
    throw new Error(`رمز غير متوقع: ${tok.value}`);
  }

  try {
    const rawResult = parseExpression();
    if (cursor < tokens.length) {
      return { ok: false, expression: normalized, error: 'صيغة التعبير الرياضي غير صالحة.' };
    }
    if (!Number.isFinite(rawResult)) {
      return { ok: false, expression: normalized, error: 'النتيجة غير معرفة أو خارج النطاق العددي.' };
    }
    const cleanValue = Math.abs(rawResult) < 1e-12 ? 0 : Number(rawResult.toPrecision(12));
    const formatted = Number.isInteger(cleanValue)
      ? cleanValue.toLocaleString('en-US')
      : Number(cleanValue.toFixed(6)).toString();
    return {
      ok: true,
      expression: normalized,
      value: cleanValue,
      formatted
    };
  } catch (err) {
    return {
      ok: false,
      expression: normalized,
      error: err instanceof Error ? err.message : 'تعذر حساب التعبير الرياضي.'
    };
  }
}

function isBlockedPrivateHostname(hostname) {
  const lower = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (lower === 'localhost' || lower === '0.0.0.0' || lower === '::1') return true;
  if (lower.endsWith('.local') || lower.endsWith('.internal') || lower.endsWith('.localhost')) {
    return true;
  }
  const ipv4 = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  if (/^(fe80|fc00|fd00):/i.test(lower)) return true;
  return false;
}

export function validateAgentTargetUrl(rawUrl) {
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) {
    return { valid: false, error: 'يرجى تقديم رابط إلكتروني صالح.' };
  }
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'تنسيق الرابط غير صالح.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { valid: false, error: 'يُسمح فقط بروابط http و https.' };
  }
  if (isBlockedPrivateHostname(parsed.hostname)) {
    return { valid: false, error: 'لا يُسمح بالوصول إلى العناوين المحلية أو الخاصة.' };
  }
  return {
    valid: true,
    url: parsed.toString().slice(0, 1200)
  };
}

export function sanitizeAgentTextFile({ filename, content, mimeType, id } = {}) {
  const rawName = typeof filename === 'string' ? filename.trim() : '';
  const strippedPath = rawName.split(/[\\/]/).pop() || '';
  const safeBaseChars = strippedPath.replace(/[<>:"|?*\x00-\x1F]/g, '').trim();
  let finalName = safeBaseChars || 'agent-output.txt';
  const dotIdx = finalName.lastIndexOf('.');
  let ext = dotIdx > 0 ? finalName.slice(dotIdx + 1).toLowerCase() : '';
  if (!SAFE_TEXT_FILE_EXTENSIONS.has(ext)) {
    ext = 'txt';
    finalName = `${finalName.replace(/\.+$/, '') || 'agent-output'}.txt`;
  }
  if (finalName.length > 90) {
    finalName = `${finalName.slice(0, 80)}.${ext}`;
  }

  const safeContent = typeof content === 'string' ? content.slice(0, 80000) : '';
  const resolvedMime = typeof mimeType === 'string' && mimeType.startsWith('text/')
    ? mimeType
    : (MIME_BY_EXTENSION[ext] || 'text/plain;charset=utf-8');
  const sizeBytes = typeof TextEncoder !== 'undefined'
    ? new TextEncoder().encode(safeContent).length
    : safeContent.length;

  return {
    id: typeof id === 'string' && id.trim() ? id.trim().slice(0, 80) : `file_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    filename: finalName,
    content: safeContent,
    mimeType: resolvedMime,
    sizeBytes
  };
}

export function sanitizeAgentSources(rawSources, limit = 6) {
  if (!Array.isArray(rawSources)) return [];
  const seen = new Set();
  const clean = [];
  for (const item of rawSources) {
    const rawUri = typeof item?.uri === 'string' ? item.uri.trim() : '';
    if (!rawUri) continue;
    try {
      const parsed = new URL(rawUri);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') continue;
      const uri = parsed.toString().slice(0, 800);
      if (seen.has(uri)) continue;
      seen.add(uri);
      const title = typeof item?.title === 'string' && item.title.trim()
        ? item.title.trim().slice(0, 140)
        : parsed.hostname;
      clean.push({ title, uri });
      if (clean.length >= limit) break;
    } catch {
      continue;
    }
  }
  return clean;
}

const KNOWN_APP_PACKAGES = Object.freeze({
  whatsapp: { appName: 'WhatsApp', packageName: 'com.whatsapp', fallbackUrl: 'https://wa.me/' },
  youtube: { appName: 'YouTube', packageName: 'com.google.android.youtube', fallbackUrl: 'https://www.youtube.com/' },
  maps: { appName: 'Google Maps', packageName: 'com.google.android.apps.maps', fallbackUrl: 'https://www.google.com/maps' },
  google_maps: { appName: 'Google Maps', packageName: 'com.google.android.apps.maps', fallbackUrl: 'https://www.google.com/maps' },
  telegram: { appName: 'Telegram', packageName: 'org.telegram.messenger', fallbackUrl: 'https://t.me/' },
  gmail: { appName: 'Gmail', packageName: 'com.google.android.gm', fallbackUrl: 'mailto:' },
  phone: { appName: 'Phone', packageName: 'com.google.android.dialer', fallbackUrl: 'tel:' },
  chrome: { appName: 'Chrome', packageName: 'com.android.chrome', fallbackUrl: 'https://www.google.com/' },
  settings: { appName: 'Settings', packageName: 'com.android.settings', fallbackUrl: 'intent:#Intent;action=android.settings.SETTINGS;end' }
});

export function buildAgentPhoneDeepLink({
  actionType = 'open_app',
  target = '',
  appName = '',
  message = '',
  query = '',
  langCode = 'ar'
} = {}) {
  const isArabic = langCode === 'ar';
  const kind = String(actionType || 'open_app').trim().toLowerCase();
  const cleanTarget = typeof target === 'string' ? target.trim().slice(0, 180) : '';
  const cleanMessage = typeof message === 'string' ? message.trim().slice(0, 500) : '';
  const cleanQuery = typeof query === 'string' ? query.trim().slice(0, 220) : '';
  const cleanApp = typeof appName === 'string' ? appName.trim().slice(0, 80) : '';

  if (kind === 'whatsapp' || cleanApp.toLowerCase().includes('whatsapp') || cleanApp.includes('واتساب')) {
    const digits = cleanTarget.replace(/[^\d]/g, '');
    const params = cleanMessage ? `?text=${encodeURIComponent(cleanMessage)}` : '';
    const uri = digits ? `https://wa.me/${digits}${params}` : `https://wa.me/${params}`;
    return {
      title: cleanTarget
        ? (isArabic ? `مراسلة ${cleanTarget} عبر واتساب` : `WhatsApp ${cleanTarget}`)
        : (isArabic ? 'فتح واتساب' : 'Open WhatsApp'),
      appName: 'WhatsApp',
      actionType: 'whatsapp',
      uri,
      packageName: 'com.whatsapp',
      intentAction: 'android.intent.action.VIEW'
    };
  }

  if (kind === 'call' || kind === 'dial') {
    const phoneDigits = cleanTarget.replace(/[^\d+*#]/g, '') || cleanTarget;
    return {
      title: isArabic ? `اتصال هاتفي: ${cleanTarget || phoneDigits}` : `Call ${cleanTarget || phoneDigits}`,
      appName: 'Phone',
      actionType: 'call',
      uri: `tel:${phoneDigits}`,
      packageName: 'com.google.android.dialer',
      intentAction: 'android.intent.action.DIAL'
    };
  }

  if (kind === 'sms') {
    const phoneDigits = cleanTarget.replace(/[^\d+*#]/g, '') || cleanTarget;
    const bodyParam = cleanMessage ? `?body=${encodeURIComponent(cleanMessage)}` : '';
    return {
      title: isArabic ? `رسالة SMS إلى ${cleanTarget || phoneDigits}` : `SMS to ${cleanTarget || phoneDigits}`,
      appName: 'Messages',
      actionType: 'sms',
      uri: `sms:${phoneDigits}${bodyParam}`,
      packageName: 'com.android.mms',
      intentAction: 'android.intent.action.SENDTO'
    };
  }

  if (kind === 'youtube' || cleanApp.toLowerCase().includes('youtube') || cleanApp.includes('يوتيوب')) {
    const search = cleanQuery || cleanTarget;
    const uri = search
      ? `https://www.youtube.com/results?search_query=${encodeURIComponent(search)}`
      : 'https://www.youtube.com/';
    return {
      title: search
        ? (isArabic ? `بحث في يوتيوب: ${search}` : `YouTube: ${search}`)
        : (isArabic ? 'فتح يوتيوب' : 'Open YouTube'),
      appName: 'YouTube',
      actionType: 'youtube',
      uri,
      packageName: 'com.google.android.youtube',
      intentAction: 'android.intent.action.VIEW'
    };
  }

  if (kind === 'maps' || kind === 'google_maps' || cleanApp.toLowerCase().includes('map') || cleanApp.includes('خرائط')) {
    const search = cleanQuery || cleanTarget;
    const uri = search
      ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(search)}`
      : 'https://www.google.com/maps';
    return {
      title: search
        ? (isArabic ? `فتح في خرائط جوجل: ${search}` : `Google Maps: ${search}`)
        : (isArabic ? 'فتح خرائط جوجل' : 'Open Google Maps'),
      appName: 'Google Maps',
      actionType: 'google_maps',
      uri,
      packageName: 'com.google.android.apps.maps',
      intentAction: 'android.intent.action.VIEW'
    };
  }

  if (kind === 'telegram' || cleanApp.toLowerCase().includes('tele') || cleanApp.includes('تلي')) {
    const handle = cleanTarget.replace(/^@+/, '').replace(/[^a-zA-Z0-9_]/g, '');
    const uri = handle
      ? `https://t.me/${handle}`
      : (cleanMessage ? `tg://msg?text=${encodeURIComponent(cleanMessage)}` : 'https://t.me/');
    return {
      title: cleanTarget
        ? (isArabic ? `فتح تيليجرام: ${cleanTarget}` : `Telegram: ${cleanTarget}`)
        : (isArabic ? 'فتح تيليجرام' : 'Open Telegram'),
      appName: 'Telegram',
      actionType: 'telegram',
      uri,
      packageName: 'org.telegram.messenger',
      intentAction: 'android.intent.action.VIEW'
    };
  }

  if (kind === 'email' || kind === 'gmail' || cleanApp.toLowerCase().includes('mail') || cleanApp.includes('جيميل')) {
    const to = cleanTarget.includes('@') ? cleanTarget : '';
    const params = [];
    if (cleanQuery) params.push(`subject=${encodeURIComponent(cleanQuery)}`);
    if (cleanMessage) params.push(`body=${encodeURIComponent(cleanMessage)}`);
    const querySuffix = params.length ? `?${params.join('&')}` : '';
    return {
      title: to
        ? (isArabic ? `إرسال بريد إلى ${to}` : `Email ${to}`)
        : (isArabic ? 'إنشاء رسالة بريد' : 'Compose Email'),
      appName: 'Gmail',
      actionType: 'email',
      uri: `mailto:${to}${querySuffix}`,
      packageName: 'com.google.android.gm',
      intentAction: 'android.intent.action.SENDTO'
    };
  }

  const normalizedKey = cleanApp.toLowerCase().replace(/\s+/g, '_');
  const known = KNOWN_APP_PACKAGES[normalizedKey] || KNOWN_APP_PACKAGES[kind];
  if (known) {
    return {
      title: isArabic ? `فتح ${known.appName}` : `Open ${known.appName}`,
      appName: known.appName,
      actionType: kind,
      uri: known.fallbackUrl,
      packageName: known.packageName,
      intentAction: 'android.intent.action.MAIN'
    };
  }

  const slug = cleanApp.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'app';
  const pkg = `com.android.app.${slug}`;
  return {
    title: cleanApp ? (isArabic ? `تشغيل تطبيق ${cleanApp}` : `Launch ${cleanApp}`) : (isArabic ? 'أمر تطبيق الهاتف' : 'Phone App Intent'),
    appName: cleanApp || 'Android App',
    actionType: 'open_app',
    uri: `intent:#Intent;package=${pkg};action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;end`,
    packageName: pkg,
    intentAction: 'android.intent.action.MAIN'
  };
}

export function sanitizeAgentDeepLinks(rawLinks, limit = 6) {
  if (!Array.isArray(rawLinks)) return [];
  const seen = new Set();
  const clean = [];
  for (const item of rawLinks) {
    const rawUri = typeof item?.uri === 'string' ? item.uri.trim() : '';
    if (!rawUri) continue;
    try {
      const parsed = new URL(rawUri);
      if (!ALLOWED_DEEP_LINK_PROTOCOLS.has(parsed.protocol)) continue;
      const uri = rawUri.slice(0, 900);
      if (seen.has(uri)) continue;
      seen.add(uri);
      clean.push({
        title: typeof item?.title === 'string' && item.title.trim() ? item.title.trim().slice(0, 140) : parsed.hostname || uri,
        uri,
        appName: typeof item?.appName === 'string' ? item.appName.trim().slice(0, 60) : '',
        packageName: typeof item?.packageName === 'string' ? item.packageName.trim().slice(0, 100) : '',
        intentAction: typeof item?.intentAction === 'string' ? item.intentAction.trim().slice(0, 80) : '',
        actionType: typeof item?.actionType === 'string' ? item.actionType.trim().slice(0, 40) : 'open_app'
      });
      if (clean.length >= limit) break;
    } catch {
      continue;
    }
  }
  return clean;
}

export function sanitizeAgentTask(rawTask, { forFirestore = false } = {}) {
  if (!rawTask || typeof rawTask !== 'object') return null;
  const maxSteps = AGENT_MAX_STEPS;
  const maxPlanLen = forFirestore ? 400 : 1000;
  const maxResultLen = forFirestore ? 900 : 2500;
  const maxFileContentLen = forFirestore ? 20000 : 80000;
  const maxFiles = forFirestore ? 4 : 8;

  const allowedStatuses = new Set(['running', 'completed', 'stopped', 'error']);
  const status = allowedStatuses.has(rawTask.status) ? rawTask.status : 'completed';

  const rawSteps = Array.isArray(rawTask.steps) ? rawTask.steps.slice(0, maxSteps) : [];
  const steps = rawSteps
    .map((step, idx) => {
      if (!step || typeof step !== 'object') return null;
      const stepNumber = Number.isFinite(Number(step.stepNumber))
        ? Math.max(1, Math.min(maxSteps, Math.trunc(Number(step.stepNumber))))
        : idx + 1;
      const stepStatus = step.status === 'running' || step.status === 'error' ? step.status : 'completed';
      const item = {
        stepNumber,
        plan: typeof step.plan === 'string' ? step.plan.trim().slice(0, maxPlanLen) : '',
        toolName: typeof step.toolName === 'string' ? step.toolName.trim().slice(0, 60) : 'web_search',
        toolArgsSummary: typeof step.toolArgsSummary === 'string' ? step.toolArgsSummary.trim().slice(0, 260) : '',
        status: stepStatus,
        progressLabel: typeof step.progressLabel === 'string' && step.progressLabel.trim()
          ? step.progressLabel.trim().slice(0, 120)
          : resolveAgentStepProgressLabel(step.toolName, stepStatus, 'ar'),
        resultSummary: typeof step.resultSummary === 'string' ? step.resultSummary.trim().slice(0, maxResultLen) : '',
        sources: sanitizeAgentSources(step.sources, forFirestore ? 4 : 6),
        deepLinks: sanitizeAgentDeepLinks(step.deepLinks, forFirestore ? 4 : 6),
        ...(typeof step.codeSnippet === 'string' && step.codeSnippet.trim()
          ? {
              codeSnippet: step.codeSnippet.slice(0, forFirestore ? 2500 : 8000),
              codeLanguage: typeof step.codeLanguage === 'string' ? step.codeLanguage.slice(0, 32) : 'python'
            }
          : {}),
        ...(typeof step.codeOutput === 'string' && step.codeOutput.trim()
          ? { codeOutput: step.codeOutput.slice(0, forFirestore ? 1500 : 4000) }
          : {}),
        createdAt: Number.isFinite(Number(step.createdAt)) ? Math.max(0, Math.floor(Number(step.createdAt))) : 0
      };
      if (typeof step.fileId === 'string' && step.fileId.trim()) {
        item.fileId = step.fileId.trim().slice(0, 80);
      }
      return item;
    })
    .filter(Boolean);

  const rawFiles = Array.isArray(rawTask.files) ? rawTask.files.slice(0, maxFiles) : [];
  const files = rawFiles
    .map((f) => {
      if (!f || typeof f !== 'object') return null;
      const sanitized = sanitizeAgentTextFile({
        id: f.id,
        filename: f.filename,
        content: typeof f.content === 'string' ? f.content.slice(0, maxFileContentLen) : '',
        mimeType: f.mimeType
      });
      return sanitized;
    })
    .filter(Boolean);

  return {
    goal: typeof rawTask.goal === 'string' ? rawTask.goal.trim().slice(0, 1000) : '',
    status: forFirestore && status === 'running' ? 'stopped' : status,
    maxSteps,
    steps,
    files,
    // Plan shown before execution (max 8 short lines) + current phase + self-review result.
    plan: Array.isArray(rawTask.plan)
      ? rawTask.plan
        .filter((p) => typeof p === 'string' && p.trim())
        .map((p) => p.trim().slice(0, 160))
        .slice(0, maxSteps)
      : [],
    phase: ['planning', 'executing', 'reviewing', 'done'].includes(rawTask.phase)
      ? (forFirestore && rawTask.phase !== 'done' ? 'done' : rawTask.phase)
      : 'done',
    ...(rawTask.review && typeof rawTask.review === 'object'
      ? { review: { reviewed: Boolean(rawTask.review.reviewed), revised: Boolean(rawTask.review.revised) } }
      : {})
  };
}

export function formatAgentFileSize(bytes) {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num <= 0) return '0 B';
  if (num < 1024) return `${Math.round(num)} B`;
  return `${(num / 1024).toFixed(1)} KB`;
}

export function buildAgentSystemDirective({ maxSteps = AGENT_MAX_STEPS } = {}) {
  const safeMax = Math.max(1, Math.min(AGENT_MAX_STEPS, Math.trunc(Number(maxSteps) || AGENT_MAX_STEPS)));
  return [
    'أنت الآن تعمل في «وضع الوكيل الذكي» (Autonomous ReAct Agent Mode) بنمط التفكير والتنفيذ الحقيقي (Thought → Action → Observation).',
    `مهمتك: تقسيم الطلب المعقد إلى خطوات متسلسلة (بحد أقصى ${safeMax} خطوات) وتنفيذ كل خطوة فعلياً باستخدام الأدوات الحقيقية المتاحة فقط:`,
    '- web_search: أداة البحث الحي (Google Search Grounding) للبحث في الإنترنت وجلب معلومات حديثة وأسعار وروابط حقيقية.',
    '- code_execution: أداة التنفيذ البرمجي (Python Runtime) لكتابة وتشغيل أكواد بايثون أو حل المسائل الرياضية وتحليل البيانات والجداول بدقة 100%.',
    '- phone_deep_link: أداة أوامر الهاتف (Deep Links & Intents) لتوليد روابط مباشرة لفتح التطبيقات أو التفاعل معها (مثل واتساب wa.me، يوتيوب، خرائط جوجل، الاتصال tel:، الرسائل، تيليجرام).',
    '- read_url: لقراءة وتحليل محتوى رابط محدد (URL Context).',
    '- calculator: للحسابات السريعة البسيطة.',
    '- create_text_file: لإنشاء ملف نصي قابل للتنزيل (مثل ملخص، تقرير، CSV، JSON، أو Markdown).',
    '',
    'قواعد ReAct الصارمة للتنفيذ:',
    '1. لا تكتفِ بالتخطيط النظري؛ نفّذ الأدوات فعلياً خطوة بخطوة واستخدم المخرجات الحقيقية (Observations) لتوجيه الخطوة التالية.',
    '2. في كل استدعاء لأداة، املأ المعامل plan_step بوصف دقيق بالعربية يوضح ما تفكر في فعله ولماذا.',
    '3. عند وجود حسابات متعددة الخطوات أو تحليل بيانات أو خوارزميات، فضّل استخدام code_execution لتشغيل الكود والحصول على النتيجة الفعلية.',
    '4. عندما يطلب المستخدم فتح تطبيق أو إرسال رسالة واتساب أو البحث على خرائط جوجل أو يوتيوب أو إجراء اتصال، استدعِ phone_deep_link لتوليد الرابط المباشر الفعلي.',
    `5. الحد الأقصى للمهمة هو ${safeMax} خطوات فقط. لا تختلق أرقاماً أو روابط لم ترجعها الأدوات.`,
    '6. بعد انتهاء الحلقات، قدّم تقريراً نهائياً منظماً بصيغة Markdown بلغة المستخدم يتضمن النتائج الفعلية والمصادر والروابط المباشرة (إن وُجدت).'
  ].join('\n');
}
