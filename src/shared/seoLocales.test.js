import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CANONICAL_ORIGIN,
  MAJOR_SEO_LOCALES,
  SUPPORTED_LOCALE_CODES,
  buildHreflangLinks,
  buildLocalePath,
  detectAcceptLanguage,
  detectBrowserLanguage,
  getSeoMetaForLanguage,
  normalizeBrowserLangTag,
  parseLocaleFromPathname,
  rewriteHtmlWithSeoMeta
} from './seoLocales.js';

test('supports all 40 locales and normalizes browser language tags cleanly', () => {
  assert.equal(SUPPORTED_LOCALE_CODES.length, 40);
  assert.equal(normalizeBrowserLangTag('en-GB'), 'en');
  assert.equal(normalizeBrowserLangTag('es_MX'), 'es');
  assert.equal(normalizeBrowserLangTag('fr-CA'), 'fr');
  assert.equal(normalizeBrowserLangTag('ar-IQ'), 'ar');
  assert.equal(normalizeBrowserLangTag('hi-IN'), 'hi');
  assert.equal(normalizeBrowserLangTag('sw-KE'), 'sw');
  assert.equal(normalizeBrowserLangTag('nb-NO'), 'no');
  assert.equal(normalizeBrowserLangTag('tl-PH'), 'fil');
  assert.equal(normalizeBrowserLangTag('iw'), 'he');
});

test('detects browser language with navigator.languages priority and global English fallback', () => {
  assert.equal(detectBrowserLanguage({ languages: ['es-AR', 'en-US'], language: 'en-US' }), 'es');
  assert.equal(detectBrowserLanguage({ languages: ['sw-TZ', 'en'], language: 'en' }), 'sw');
  assert.equal(detectBrowserLanguage({ languages: ['hi-IN'], language: 'hi-IN' }), 'hi');
  assert.equal(detectBrowserLanguage({ languages: ['xx-YY', 'fr-FR'] }), 'fr');
  assert.equal(detectBrowserLanguage({ languages: ['xx-YY'], language: 'zz' }), 'en');
  assert.equal(detectBrowserLanguage(null), 'en');
});

test('parses Accept-Language weights cleanly', () => {
  assert.equal(detectAcceptLanguage('fr-CH, fr;q=0.9, en;q=0.8'), 'fr');
  assert.equal(detectAcceptLanguage('de-DE;q=0.7, tr-TR;q=0.95, en;q=0.5'), 'tr');
  assert.equal(detectAcceptLanguage(''), 'en');
});

test('parses and builds localized URL routes cleanly', () => {
  assert.deepEqual(parseLocaleFromPathname('/'), {
    langCode: null,
    basePath: '/',
    hasLocalePrefix: false
  });
  assert.deepEqual(parseLocaleFromPathname('/en'), {
    langCode: 'en',
    basePath: '/',
    hasLocalePrefix: true
  });
  assert.deepEqual(parseLocaleFromPathname('/es/'), {
    langCode: 'es',
    basePath: '/',
    hasLocalePrefix: true
  });
  assert.deepEqual(parseLocaleFromPathname('/fr/privacy'), {
    langCode: 'fr',
    basePath: '/privacy.html',
    hasLocalePrefix: true
  });
  assert.deepEqual(parseLocaleFromPathname('/terms'), {
    langCode: null,
    basePath: '/terms.html',
    hasLocalePrefix: false
  });
  assert.equal(buildLocalePath('es', '/'), '/es');
  assert.equal(buildLocalePath('en', '/privacy.html'), '/en/privacy.html');
});

test('builds complete hreflang alternates and rewrites HTML head cleanly', () => {
  const links = buildHreflangLinks('/', CANONICAL_ORIGIN);
  assert.equal(links[0].hreflang, 'x-default');
  assert.equal(links[0].href, `${CANONICAL_ORIGIN}/`);
  for (const code of MAJOR_SEO_LOCALES) {
    assert.ok(links.some((l) => l.hreflang === code && l.href === `${CANONICAL_ORIGIN}/${code}`));
  }

  const metaEs = getSeoMetaForLanguage('es', '/', CANONICAL_ORIGIN, true);
  assert.equal(metaEs.dir, 'ltr');
  assert.equal(metaEs.canonicalUrl, `${CANONICAL_ORIGIN}/es`);
  assert.doesNotMatch(metaEs.title, /ذكاء/);

  const sampleHtml = [
    '<!doctype html>',
    '<html lang="en" dir="ltr">',
    '  <head>',
    '    <meta name="description" content="Old" />',
    '    <link rel="canonical" href="https://example.com/" />',
    '    <meta property="og:title" content="Old" />',
    '    <meta property="og:description" content="Old" />',
    '    <meta property="og:url" content="https://example.com/" />',
    '    <meta property="og:locale" content="en_US" />',
    '    <meta name="twitter:title" content="Old" />',
    '    <meta name="twitter:description" content="Old" />',
    '    <title>Old Title</title>',
    '  </head>',
    '  <body></body>',
    '</html>'
  ].join('\n');

  const rewrittenAr = rewriteHtmlWithSeoMeta(sampleHtml, {
    langCode: 'ar',
    basePath: '/',
    origin: CANONICAL_ORIGIN,
    hasExplicitLocalePrefix: true
  });
  assert.match(rewrittenAr, /<html lang="ar" dir="rtl">/);
  assert.match(rewrittenAr, /rel="canonical" href="https:\/\/zaka-plus-web\.poppqwe9k\.workers\.dev\/ar"/);
  assert.match(rewrittenAr, /rel="alternate" hreflang="es"/);
  assert.match(rewrittenAr, /rel="alternate" hreflang="x-default"/);
  assert.match(rewrittenAr, /<title>Plus AI —/);
});
