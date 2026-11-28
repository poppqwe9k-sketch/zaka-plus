import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SMART_CODE_SYSTEM_DIRECTIVE,
  buildSmartCodeDirective,
  parseMessageSegments,
  splitInlineCode
} from './smartCode.js';

test('buildSmartCodeDirective returns full engineer prompt only when enabled', () => {
  assert.equal(buildSmartCodeDirective(false), '');
  assert.equal(buildSmartCodeDirective(undefined), '');
  const directive = buildSmartCodeDirective(true);
  assert.equal(directive, SMART_CODE_SYSTEM_DIRECTIVE);
  assert.match(directive, /مهندس برمجيات خبير/);
  assert.match(directive, /كوداً برمجياً كاملاً/);
  assert.match(directive, /معالجة الأخطاء/);
  assert.match(directive, /الأمان/);
  assert.match(directive, /الأداء/);
});

test('parseMessageSegments splits Arabic explanation and fenced code blocks cleanly', () => {
  const input = [
    'إليك خادم Express كامل وآمن:',
    '',
    '```javascript',
    "import express from 'express';",
    'const app = express();',
    'app.listen(3000);',
    '```',
    '',
    'لتشغيل الخادم نفّذ `node server.js` ثم افتح المنفذ 3000.'
  ].join('\n');

  const segments = parseMessageSegments(input);
  assert.equal(segments.length, 3);
  assert.deepEqual(segments[0], {
    type: 'text',
    content: 'إليك خادم Express كامل وآمن:'
  });
  assert.deepEqual(segments[1], {
    type: 'code',
    language: 'javascript',
    code: "import express from 'express';\nconst app = express();\napp.listen(3000);"
  });
  assert.deepEqual(segments[2], {
    type: 'text',
    content: 'لتشغيل الخادم نفّذ `node server.js` ثم افتح المنفذ 3000.'
  });
});

test('parseMessageSegments handles plain text without fences and unclosed trailing fences', () => {
  const plain = parseMessageSegments('مرحباً بك في بلس');
  assert.deepEqual(plain, [{ type: 'text', content: 'مرحباً بك في بلس' }]);

  const unclosed = parseMessageSegments('مثال:\n```python\nprint("ok")');
  assert.deepEqual(unclosed, [
    { type: 'text', content: 'مثال:' },
    { type: 'code', language: 'python', code: 'print("ok")' }
  ]);
});

test('splitInlineCode extracts inline backtick snippets safely', () => {
  const parts = splitInlineCode('شغّل `npm install` ثم عدّل `PORT=3000` للبدء.');
  assert.deepEqual(parts, [
    { type: 'text', content: 'شغّل ' },
    { type: 'inline-code', content: 'npm install' },
    { type: 'text', content: ' ثم عدّل ' },
    { type: 'inline-code', content: 'PORT=3000' },
    { type: 'text', content: ' للبدء.' }
  ]);
});
