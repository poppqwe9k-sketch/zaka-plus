export const SMART_CODE_SYSTEM_DIRECTIVE = `[وضع كود ذكي — مهندس برمجيات خبير]:
1. اعتمد في هذه الرسالة دور مهندس برمجيات خبير ومحترف بالكامل.
2. اكتب كوداً برمجياً كاملاً وقابلاً للتشغيل مباشرة دون أي اختصارات أو فراغات ناقصة أو تعليقات مثل "...باقي الكود" أو "// TODO".
3. راعِ معالجة الأخطاء (Error Handling)، والتحقق من المدخلات، ومعايير الأمان العالية (منع الثغرات وعدم تضمين أي أسرار أو مفاتيح ثابتة)، والأداء والكفاءة العالية.
4. اختر أفضل لغة برمجة وإطار عمل أو مكتبة قياسية ومناسبة لطلب المستخدم ما لم يحدد لغة معينة.
5. اعرض كل ملف أو مقطع برمجي داخل بلوك Markdown منظم محدَّد اللغة (\`\`\`language ... \`\`\`) مع تسمية واضحة للملف أو الوحدة عند الحاجة.
6. أضف بعد الكود شرحاً مختصراً وواضحاً يوضح خطوات التشغيل أو التثبيت أو التعديل بسرعة.`;

export function buildSmartCodeDirective(enabled = false) {
  return enabled ? SMART_CODE_SYSTEM_DIRECTIVE : '';
}

const FENCED_BLOCK_REGEX = /```([a-zA-Z0-9_+#.-]*)[ \t]*\r?\n([\s\S]*?)```/g;

export function parseMessageSegments(text) {
  if (typeof text !== 'string' || !text) {
    return [];
  }

  const segments = [];
  let lastIndex = 0;
  FENCED_BLOCK_REGEX.lastIndex = 0;

  let match;
  while ((match = FENCED_BLOCK_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      const prose = text.slice(lastIndex, match.index).replace(/^\n+|\n+$/g, (m, offset, str) => {
        if (offset === 0 && lastIndex === 0) return '';
        return m.length > 2 ? '\n\n' : m;
      });
      if (prose.trim()) {
        segments.push({ type: 'text', content: prose.trim() });
      }
    }

    const rawLang = (match[1] || '').trim();
    const rawCode = match[2].replace(/\r\n/g, '\n').replace(/\n+$/, '');
    segments.push({
      type: 'code',
      language: rawLang || 'code',
      code: rawCode
    });

    lastIndex = FENCED_BLOCK_REGEX.lastIndex;
  }

  if (lastIndex < text.length) {
    const trailing = text.slice(lastIndex);
    const unclosedFenceMatch = trailing.match(/^([\s\S]*?)```([a-zA-Z0-9_+#.-]*)[ \t]*\r?\n([\s\S]+)$/);
    if (unclosedFenceMatch) {
      const beforeFence = unclosedFenceMatch[1].trim();
      if (beforeFence) {
        segments.push({ type: 'text', content: beforeFence });
      }
      segments.push({
        type: 'code',
        language: (unclosedFenceMatch[2] || '').trim() || 'code',
        code: unclosedFenceMatch[3].replace(/\r\n/g, '\n').replace(/\n+$/, '')
      });
    } else if (trailing.trim()) {
      segments.push({ type: 'text', content: trailing.trim() });
    }
  }

  if (segments.length === 0) {
    return [{ type: 'text', content: text }];
  }

  return segments;
}

export function splitInlineCode(text) {
  if (typeof text !== 'string' || !text) {
    return [];
  }

  const parts = [];
  const regex = /`([^`\n]+)`/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push({ type: 'text', content: text.slice(lastIndex, match.index) });
    }
    parts.push({ type: 'inline-code', content: match[1] });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push({ type: 'text', content: text.slice(lastIndex) });
  }

  return parts.length > 0 ? parts : [{ type: 'text', content: text }];
}
