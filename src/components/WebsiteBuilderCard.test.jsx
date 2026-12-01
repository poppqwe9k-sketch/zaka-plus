import React from 'react';
import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import WebsiteBuilderCard from './WebsiteBuilderCard.jsx';

const translations = {
  websiteBuilder: 'منشئ المواقع', websiteFilesCountUnit: 'ملفات', websitePreviewTab: 'معاينة',
  websiteCodeTab: 'الكود', websiteDownloadZip: 'تنزيل ZIP', websiteZipDownloading: 'جاري الضغط...',
  websiteDesktopView: 'سطح المكتب', websiteMobileView: 'هاتف', websiteFilesLabel: 'ملفات الموقع',
  copyCode: 'نسخ الكود', codeCopied: 'تم النسخ', websiteEditorEdit: 'تعديل', websiteEditorDone: 'تم'
};

test('website builder provides edit control and sandboxed preview for generated project', () => {
  const html = renderToStaticMarkup(React.createElement(WebsiteBuilderCard, {
    project: { title: 'اختبار', files: [{ path: 'index.html', content: '<h1>Hello</h1>' }] },
    t: translations
  }));
  assert.match(html, /data-testid="website-tab-preview"/);
  assert.match(html, /sandbox="allow-scripts"/);
  assert.match(html, /data-testid="website-download-zip"/);
});
