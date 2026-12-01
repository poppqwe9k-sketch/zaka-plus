export const AGENT_MAX_STEPS = 8;

export const AGENT_TOOL_NAMES = Object.freeze([
  'web_search',
  'read_url',
  'calculator',
  'create_text_file'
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
  const isArabic = lang !== 'en';
  switch (toolName) {
    case 'web_search':
      return {
        id: 'web_search',
        label: isArabic ? 'بحث الويب (Google Search)' : 'Web Search (Google Search)'
      };
    case 'read_url':
      return {
        id: 'read_url',
        label: isArabic ? 'قراءة محتوى رابط (URL Context)' : 'Read URL (URL Context)'
      };
    case 'calculator':
      return {
        id: 'calculator',
        label: isArabic ? 'حاسبة' : 'Calculator'
      };
    case 'create_text_file':
      return {
        id: 'create_text_file',
        label: isArabic ? 'إنشاء ملف نصي' : 'Create Text File'
      };
    default:
      return {
        id: typeof toolName === 'string' ? toolName : 'tool',
        label: typeof toolName === 'string' && toolName ? toolName : (isArabic ? 'أداة' : 'Tool')
      };
  }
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
        resultSummary: typeof step.resultSummary === 'string' ? step.resultSummary.trim().slice(0, maxResultLen) : '',
        sources: sanitizeAgentSources(step.sources, forFirestore ? 4 : 6),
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
    'أنت الآن تعمل في «وضع الوكيل الذكي» (Autonomous Agent Mode).',
    `مهمتك: فهم هدف المستخدم المعقد، تخطيط خطوات عملية متسلسلة بحد أقصى ${safeMax} خطوات، وتنفيذها بنفسك باستخدام أدوات Function Calling المتاحة فقط:`,
    '- web_search: للبحث عبر الإنترنت (Google Search grounding) عن معلومات حديثة أو حقائق أو أرقام.',
    '- read_url: لقراءة وتحليل محتوى رابط محدد (URL context) عندما يوجد رابط في الطلب أو في نتائج البحث.',
    '- calculator: لإجراء الحسابات الدقيقة والنسب والمقارنات الرقمية بدلاً من التخمين.',
    '- create_text_file: لإنشاء ملف نصي قابل للتنزيل (مثل ملخص، تقرير، خطة، CSV، أو Markdown) إذا طلب المستخدم ملفاً أو كان حفظ المخرجات كملف مفيداً.',
    '',
    'قواعد صارمة لتنفيذ المهمة:',
    '1. في كل استدعاء لأداة، املأ المعامل plan_step بوصف واضح ومختصر بالعربية يوضح خطتك ولماذا تنفذ هذه الخطوة.',
    '2. لا تستهلك خطوات بلا فائدة ولا تكرر نفس الاستعلام إذا حصلت على النتيجة.',
    `3. الحد الأقصى للمهمة هو ${safeMax} خطوات فقط. إذا اقتربت من الحد، اختتم بجمع النتائج اللازمة.`,
    '4. لا تختلق روابط أو أرقاماً أو نتائج أدوات لم تنفذها.',
    '5. بعد إتمام الخطوات اللازمة، قدّم تقريراً نهائياً مرتباً بصيغة Markdown بالعربية يتضمن: ملخصاً تنفيذياً، النتائج والتحليل بالأرقام، المصادر الموثوقة (إن وُجدت)، وذكر الملفات المنشأة (إن وُجدت).'
  ].join('\n');
}
