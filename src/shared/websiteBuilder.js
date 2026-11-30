const MAX_WEBSITE_FILES = 16;
const MAX_FILE_CONTENT_CHARS = 120000;

export function normalizeSiteFilePath(rawPath = '') {
  if (typeof rawPath !== 'string') return '';
  let clean = rawPath.trim().replace(/\\/g, '/').replace(/^\/+/, '').replace(/^\.\//, '');
  if (!clean) return '';
  const segments = clean.split('/').filter(Boolean);
  if (segments.length === 0) return '';
  if (segments.some((seg) => seg === '.' || seg === '..' || /[\0<>:"|?*]/.test(seg))) {
    return '';
  }
  clean = segments.join('/');
  return clean.slice(0, 120);
}

export function getFileLanguageLabel(filePath = '') {
  const lower = String(filePath || '').toLowerCase();
  if (lower.endsWith('.html') || lower.endsWith('.htm')) return 'html';
  if (lower.endsWith('.css')) return 'css';
  if (lower.endsWith('.js') || lower.endsWith('.mjs')) return 'javascript';
  if (lower.endsWith('.json')) return 'json';
  if (lower.endsWith('.svg')) return 'svg';
  if (lower.endsWith('.md')) return 'markdown';
  return 'text';
}

export function sanitizeWebsiteFiles(rawFiles = []) {
  if (!Array.isArray(rawFiles)) return [];
  const byPath = new Map();
  for (const entry of rawFiles) {
    if (!entry || typeof entry !== 'object') continue;
    const normalizedPath = normalizeSiteFilePath(entry.path || entry.filename || entry.name || '');
    if (!normalizedPath) continue;
    if (typeof entry.content !== 'string') continue;
    byPath.set(normalizedPath, {
      path: normalizedPath,
      content: entry.content.slice(0, MAX_FILE_CONTENT_CHARS)
    });
    if (byPath.size >= MAX_WEBSITE_FILES) break;
  }

  const list = Array.from(byPath.values());
  const priority = (p) => {
    const lower = p.toLowerCase();
    if (lower === 'index.html') return 0;
    if (lower === 'style.css' || lower === 'styles.css') return 1;
    if (lower === 'script.js' || lower === 'app.js' || lower === 'main.js') return 2;
    if (lower.endsWith('.html')) return 3;
    if (lower.endsWith('.css')) return 4;
    if (lower.endsWith('.js')) return 5;
    return 6;
  };
  list.sort((a, b) => priority(a.path) - priority(b.path) || a.path.localeCompare(b.path));
  return list;
}

function stripJsonFence(text = '') {
  const trimmed = String(text || '').trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export function parseWebsiteBuilderResponse(rawText = '') {
  const cleaned = stripJsonFence(rawText);
  if (!cleaned) {
    return { ok: false, error: 'لم يُرجع النموذج بيانات الموقع بصيغة JSON صالحة.' };
  }

  let parsed;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { ok: false, error: 'تعذر تحليل ملفات الموقع المولدة بصيغة JSON. أعد المحاولة.' };
  }

  const files = sanitizeWebsiteFiles(parsed?.files);
  if (files.length === 0) {
    return { ok: false, error: 'لم يتضمن رد النموذج أي ملفات صالحة للموقع.' };
  }

  const hasIndexHtml = files.some((f) => f.path.toLowerCase() === 'index.html');
  if (!hasIndexHtml) {
    const anyHtml = files.find((f) => f.path.toLowerCase().endsWith('.html'));
    if (anyHtml && anyHtml.path !== 'index.html') {
      files.unshift({ path: 'index.html', content: anyHtml.content });
    } else {
      return { ok: false, error: 'ملفات الموقع المولدة لا تحتوي على ملف index.html.' };
    }
  }

  const title = typeof parsed?.title === 'string' && parsed.title.trim()
    ? parsed.title.trim().slice(0, 120)
    : 'موقع ويب مخصص';
  const summary = typeof parsed?.summary === 'string' && parsed.summary.trim()
    ? parsed.summary.trim().slice(0, 2000)
    : 'تم إنشاء ملفات الموقع المتجاوب بنجاح. يمكنك معاينته، استعراض الكود، أو تنزيله كملف ZIP.';

  return {
    ok: true,
    project: {
      title,
      summary,
      files
    }
  };
}

export function buildWebsiteBuilderSystemDirective({ hasExistingFiles = false } = {}) {
  const editRules = hasExistingFiles
    ? `\n- المستخدم يطلب تعديلات أو إضافات على الموقع الحالي المرفق في سياق المحادثة.\n- أرجِع مصفوفة files الكاملة محدثة بالكامل لتعكس التعديلات المطلوبة مع الحفاظ على بنية الموقع وأقسامه السليمة دون اختصارات.`
    : '';

  return `[وضع منشئ المواقع — مخرجات JSON منظمة]:
- أنت مهندس ومصمم واجهات ويب محترف. يجب أن تعيد الرد ككائن JSON صالح يطابق المخطط المحدد تماماً (title, summary, files) دون أي نص إضافي خارج JSON.
- أنشئ ملفات موقع متكاملة وحقيقية بدون أي اختصارات أو فراغات ناقصة، وبحد أدنى الملفات الأساسية:
  1. "index.html": صفحة HTML5 كاملة تتضمن <meta name="viewport" content="width=device-width, initial-scale=1.0">، وربط style.css وscript.js بمسارات نسبية (href="style.css" و src="script.js").
  2. "style.css": تنسيقات CSS متكاملة وحديثة متجاوبة بالكامل (Responsive عبر Flexbox / Grid وMedia Queries للهاتف والكمبيوتر).
  3. "script.js": تفاعلات JavaScript حقيقية (قائمة الهاتف، فلاتر، نماذج، تبويبات، إلخ) تعمل بدون أخطاء.
- دعم العربية والاتجاه RTL إلزامي افتراضياً عند الكتابة بالعربية: استخدم <html lang="ar" dir="rtl"> وتنسيقات متوافقة مع RTL (text-align: right / logical properties) وخطوط واضحة مع بدائل نظامية تعمل داخل المعاينة المعزولة.
- لا تستخدم روابط صور خارجية مكسورة أو غير مضمونة؛ استخدم رسوم SVG مدمجة أو أنماط CSS احترافية للبطاقات والخلفيات.
- اجعل حقل "summary" ملخصاً عربياً واضحاً ومختصراً للموقع وما تم إنجازه، وحقل "title" اسماً موجزاً للمشروع.${editRules}`;
}

export function buildWebsiteEditUserPrompt(userRequest = '', existingFiles = []) {
  const cleanRequest = typeof userRequest === 'string' ? userRequest.trim() : '';
  const safeFiles = sanitizeWebsiteFiles(existingFiles);
  if (safeFiles.length === 0) return cleanRequest;

  const serializedFiles = JSON.stringify(safeFiles);
  const boundedSnapshot = serializedFiles.length > 9000
    ? `${serializedFiles.slice(0, 9000)}...`
    : serializedFiles;

  return `${cleanRequest}\n\n[ملفات الموقع الحالية للتعديل عليها وإرجاع النسخة المحدثة كاملة]:\n${boundedSnapshot}`;
}

function escapeRegExp(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function escapeInlineScriptClosingTag(jsCode = '') {
  return String(jsCode).replace(/<\/script>/gi, '<\\/script>');
}

export function buildWebsitePreviewSrcDoc(files = []) {
  const safeFiles = sanitizeWebsiteFiles(files);
  if (safeFiles.length === 0) return '';

  const htmlFiles = new Map();
  const cssFiles = new Map();
  const jsFiles = new Map();

  for (const file of safeFiles) {
    const lower = file.path.toLowerCase();
    if (lower.endsWith('.html') || lower.endsWith('.htm')) {
      htmlFiles.set(lower, file);
    } else if (lower.endsWith('.css')) {
      cssFiles.set(lower, file);
    } else if (lower.endsWith('.js') || lower.endsWith('.mjs')) {
      jsFiles.set(lower, file);
    }
  }

  const indexEntry = htmlFiles.get('index.html') || Array.from(htmlFiles.values())[0];
  if (!indexEntry) return '';

  const compileHtmlDocument = (rawHtml) => {
    let html = String(rawHtml || '');
    const inlinedCssPaths = new Set();
    const inlinedJsPaths = new Set();

    for (const [lowerPath, cssFile] of cssFiles.entries()) {
      const linkRegex = new RegExp(
        `<link\\b[^>]*href=["'](?:\\.\\/|\\/)?${escapeRegExp(cssFile.path)}["'][^>]*>`,
        'gi'
      );
      if (linkRegex.test(html)) {
        inlinedCssPaths.add(lowerPath);
        html = html.replace(
          linkRegex,
          () => `<style data-file="${cssFile.path}">\n${cssFile.content}\n</style>`
        );
      }
    }

    for (const [lowerPath, jsFile] of jsFiles.entries()) {
      const scriptRegex = new RegExp(
        `<script\\b[^>]*src=["'](?:\\.\\/|\\/)?${escapeRegExp(jsFile.path)}["'][^>]*>\\s*<\\/script>`,
        'gi'
      );
      if (scriptRegex.test(html)) {
        inlinedJsPaths.add(lowerPath);
        const safeJs = escapeInlineScriptClosingTag(jsFile.content);
        html = html.replace(
          scriptRegex,
          () => `<script data-file="${jsFile.path}">\n${safeJs}\n</script>`
        );
      }
    }

    const remainingCss = Array.from(cssFiles.entries())
      .filter(([lowerPath]) => !inlinedCssPaths.has(lowerPath))
      .map(([, file]) => `<style data-file="${file.path}">\n${file.content}\n</style>`)
      .join('\n');

    if (remainingCss) {
      if (/<\/head>/i.test(html)) {
        html = html.replace(/<\/head>/i, `${remainingCss}\n</head>`);
      } else {
        html = `${remainingCss}\n${html}`;
      }
    }

    const remainingJs = Array.from(jsFiles.entries())
      .filter(([lowerPath]) => !inlinedJsPaths.has(lowerPath))
      .map(([, file]) => `<script data-file="${file.path}">\n${escapeInlineScriptClosingTag(file.content)}\n</script>`)
      .join('\n');

    if (remainingJs) {
      if (/<\/body>/i.test(html)) {
        html = html.replace(/<\/body>/i, `${remainingJs}\n</body>`);
      } else {
        html = `${html}\n${remainingJs}`;
      }
    }

    return html;
  };

  let compiledMain = compileHtmlDocument(indexEntry.content);

  // Prevent anchor clicks inside the sandboxed preview from navigating away or breaking blank frames.
  const multiPageJson = htmlFiles.size > 1
    ? JSON.stringify(
        Object.fromEntries(
          Array.from(htmlFiles.entries()).map(([k, v]) => [k, compileHtmlDocument(v.content)])
        )
      ).replace(/<\/script>/gi, '<\\/script>')
    : '{}';

  const navigationHelper = `<script>
(function(){
  var pages = ${multiPageJson};
  document.addEventListener('click', function(ev) {
    var a = ev.target && ev.target.closest ? ev.target.closest('a[href]') : null;
    if (!a) return;
    var href = (a.getAttribute('href') || '').trim();
    if (!href || href.charAt(0) === '#') return;
    if (/^(mailto:|tel:|https?:\\/\\/)/i.test(href)) {
      ev.preventDefault();
      if (/^https?:\\/\\//i.test(href)) {
        window.open(href, '_blank', 'noopener,noreferrer');
      }
      return;
    }
    var normalized = href.replace(/^\\.\\//, '').replace(/^\\//, '').split('#')[0].split('?')[0].toLowerCase();
    if (pages[normalized]) {
      ev.preventDefault();
      document.open();
      document.write(pages[normalized]);
      document.close();
    } else {
      ev.preventDefault();
    }
  });
  document.addEventListener('submit', function(ev) {
    if (ev.target && !ev.defaultPrevented) {
      ev.preventDefault();
    }
  });
})();
</script>`;

  if (/<\/body>/i.test(compiledMain)) {
    compiledMain = compiledMain.replace(/<\/body>/i, `${navigationHelper}\n</body>`);
  } else {
    compiledMain = `${compiledMain}\n${navigationHelper}`;
  }

  return compiledMain;
}

export function findLatestWebsiteProjectInMessages(messages = []) {
  if (!Array.isArray(messages) || messages.length === 0) return null;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const proj = messages[i]?.websiteProject;
    if (proj && Array.isArray(proj.files) && proj.files.length > 0) {
      return proj;
    }
  }
  return null;
}

export function buildSafeZipFileName(title = '') {
  const cleaned = String(title || '')
    .trim()
    .replace(/[^\p{L}\p{N}\-_ ]+/gu, '')
    .replace(/\s+/g, '-')
    .slice(0, 48);
  return `${cleaned || 'plus-ai-website'}.zip`;
}

export async function buildWebsiteZipBlob(files = [], JSZipConstructor) {
  if (typeof JSZipConstructor !== 'function') {
    throw new Error('JSZip constructor is required to bundle website files.');
  }
  const safeFiles = sanitizeWebsiteFiles(files);
  if (safeFiles.length === 0) {
    throw new Error('لا توجد ملفات لتنزيلها.');
  }
  const zip = new JSZipConstructor();
  for (const file of safeFiles) {
    zip.file(file.path, file.content);
  }
  return zip.generateAsync({ type: 'blob' });
}
