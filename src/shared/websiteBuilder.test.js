import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {
  buildSafeZipFileName,
  buildWebsiteBuilderSystemDirective,
  buildWebsiteEditUserPrompt,
  buildWebsitePreviewSrcDoc,
  buildWebsiteZipBlob,
  findLatestWebsiteProjectInMessages,
  getFileLanguageLabel,
  normalizeSiteFilePath,
  parseWebsiteBuilderResponse
} from './websiteBuilder.js';

test('normalizeSiteFilePath rejects path traversal and cleans leading slashes', () => {
  assert.equal(normalizeSiteFilePath('./index.html'), 'index.html');
  assert.equal(normalizeSiteFilePath('/css/style.css'), 'css/style.css');
  assert.equal(normalizeSiteFilePath('assets\\app.js'), 'assets/app.js');
  assert.equal(normalizeSiteFilePath('../secret.txt'), '');
  assert.equal(normalizeSiteFilePath('foo/../bar.js'), '');
});

test('parseWebsiteBuilderResponse parses structured JSON and fenced JSON and enforces index.html', () => {
  const payload = JSON.stringify({
    title: 'متجر القهوة المختصة',
    summary: 'موقع متجاوب لمتجر قهوة باللغة العربية واتجاه RTL.',
    files: [
      { path: 'script.js', content: 'console.log("ready");' },
      { path: 'style.css', content: 'body { direction: rtl; }' },
      { path: 'index.html', content: '<!doctype html><html lang="ar" dir="rtl"><head><link rel="stylesheet" href="style.css"></head><body><h1>أهلاً</h1><script src="script.js"></script></body></html>' }
    ]
  });

  const parsed = parseWebsiteBuilderResponse(`\`\`\`json\n${payload}\n\`\`\``);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.project.title, 'متجر القهوة المختصة');
  assert.equal(parsed.project.files[0].path, 'index.html');
  assert.equal(parsed.project.files[1].path, 'style.css');
  assert.equal(parsed.project.files[2].path, 'script.js');

  assert.equal(getFileLanguageLabel('index.html'), 'html');
  assert.equal(getFileLanguageLabel('style.css'), 'css');
  assert.equal(getFileLanguageLabel('script.js'), 'javascript');

  const missingIndex = parseWebsiteBuilderResponse(JSON.stringify({
    title: 'Broken',
    summary: 'Missing HTML',
    files: [{ path: 'style.css', content: 'body {}' }]
  }));
  assert.equal(missingIndex.ok, false);
});

test('buildWebsitePreviewSrcDoc inlines referenced CSS/JS and unlinked fallback assets safely', () => {
  const srcDoc = buildWebsitePreviewSrcDoc([
    {
      path: 'index.html',
      content: '<!doctype html><html lang="ar" dir="rtl"><head><link rel="stylesheet" href="style.css"></head><body><h1>مرحباً</h1><script src="script.js"></script></body></html>'
    },
    { path: 'style.css', content: 'h1 { color: #111; }' },
    { path: 'extra.css', content: 'body { margin: 0; }' },
    { path: 'script.js', content: 'const tag = "</script>"; console.log(tag);' }
  ]);

  assert.match(srcDoc, /<style data-file="style\.css">/);
  assert.match(srcDoc, /h1 \{ color: #111; \}/);
  assert.match(srcDoc, /<style data-file="extra\.css">/);
  assert.match(srcDoc, /<script data-file="script\.js">/);
  assert.match(srcDoc, /<\\\/script>/);
});

test('buildWebsiteBuilderSystemDirective and buildWebsiteEditUserPrompt enforce responsive Arabic RTL and follow-up edits', () => {
  const initialDir = buildWebsiteBuilderSystemDirective({ hasExistingFiles: false });
  assert.match(initialDir, /dir="rtl"/);
  assert.match(initialDir, /Responsive|متجاوبة/);

  const editDir = buildWebsiteBuilderSystemDirective({ hasExistingFiles: true });
  assert.match(editDir, /تعديلات/);

  const editPrompt = buildWebsiteEditUserPrompt('اجعل الخلفية داكنة', [
    { path: 'index.html', content: '<html></html>' }
  ]);
  assert.match(editPrompt, /اجعل الخلفية داكنة/);
  assert.match(editPrompt, /index\.html/);
});

test('findLatestWebsiteProjectInMessages retrieves most recent generated site for iterative edits', () => {
  const projA = { title: 'A', summary: 's1', files: [{ path: 'index.html', content: '<h1>A</h1>' }] };
  const projB = { title: 'B', summary: 's2', files: [{ path: 'index.html', content: '<h1>B</h1>' }] };
  const messages = [
    { role: 'user', content: 'صمم موقع A' },
    { role: 'assistant', content: 's1', websiteProject: projA },
    { role: 'user', content: 'عدّل العنوان إلى B' },
    { role: 'assistant', content: 's2', websiteProject: projB }
  ];
  assert.equal(findLatestWebsiteProjectInMessages(messages)?.title, 'B');
  assert.equal(findLatestWebsiteProjectInMessages([{ role: 'user', content: 'مرحبا' }]), null);
});

test('buildWebsiteZipBlob packages all generated files using JSZip and preserves Arabic UTF-8 contents', async () => {
  const files = [
    { path: 'index.html', content: '<html lang="ar" dir="rtl"><body><h1>تجربة</h1></body></html>' },
    { path: 'style.css', content: 'body { font-family: sans-serif; }' },
    { path: 'script.js', content: 'console.log("ok");' }
  ];

  const blob = await buildWebsiteZipBlob(files, JSZip);
  assert.ok(blob);
  const buffer = await blob.arrayBuffer();
  const loaded = await JSZip.loadAsync(buffer);

  assert.equal(await loaded.file('index.html').async('string'), files[0].content);
  assert.equal(await loaded.file('style.css').async('string'), files[1].content);
  assert.equal(await loaded.file('script.js').async('string'), files[2].content);
  assert.equal(buildSafeZipFileName('متجر القهوة المختصة!'), 'متجر-القهوة-المختصة.zip');
});
