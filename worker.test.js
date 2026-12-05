import test from 'node:test';
import assert from 'node:assert/strict';
import worker from './worker.js';

const BASE_INDEX_HTML = `<!doctype html>
<html lang="en" dir="ltr">
  <head>
    <meta name="description" content="Default description" />
    <link rel="canonical" href="https://zaka-plus-web.poppqwe9k.workers.dev/" />
    <meta property="og:url" content="https://zaka-plus-web.poppqwe9k.workers.dev/" />
    <meta property="og:title" content="Plus AI" />
    <meta property="og:description" content="Default description" />
    <meta property="og:locale" content="en_US" />
    <meta name="twitter:title" content="Plus AI" />
    <meta name="twitter:description" content="Default description" />
    <title>Plus AI</title>
  </head>
  <body><div id="root"></div></body>
</html>`;

function createMockAssetsEnv() {
  const seenAssetPaths = [];
  return {
    seenAssetPaths,
    ASSETS: {
      async fetch(req) {
        const u = new URL(req.url);
        seenAssetPaths.push(u.pathname);
        if (u.pathname === '/index.html') {
          return new Response(BASE_INDEX_HTML, {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' }
          });
        }
        if (u.pathname === '/privacy.html') {
          return new Response('<h1>Privacy</h1>', {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' }
          });
        }
        if (u.pathname === '/terms.html') {
          return new Response('<h1>Terms</h1>', {
            status: 200,
            headers: { 'Content-Type': 'text/html; charset=utf-8' }
          });
        }
        if (u.pathname === '/assets/app-abc123.js') {
          return new Response('console.log(1);', {
            status: 200,
            headers: { 'Content-Type': 'application/javascript' }
          });
        }
        return new Response('Not Found', { status: 404 });
      }
    }
  };
}

test('worker rewrites localized SPA routes (/es, /ar) with hreflang, canonical, dir, and Vary: Accept-Language', async () => {
  const env = createMockAssetsEnv();

  const esRes = await worker.fetch(new Request('https://zaka-plus-web.poppqwe9k.workers.dev/es'), env);
  assert.equal(esRes.status, 200);
  assert.equal(esRes.headers.get('content-language'), 'es');
  assert.equal(esRes.headers.get('vary'), 'Accept-Language');
  const esHtml = await esRes.text();
  assert.match(esHtml, /<html lang="es" dir="ltr">/);
  assert.match(esHtml, /Asistente de IA rápido y multilingüe/);
  assert.match(esHtml, /href="https:\/\/zaka-plus-web\.poppqwe9k\.workers\.dev\/es"/);
  assert.match(esHtml, /hreflang="x-default"/);

  const arRes = await worker.fetch(new Request('https://zaka-plus-web.poppqwe9k.workers.dev/ar'), env);
  assert.equal(arRes.status, 200);
  assert.equal(arRes.headers.get('content-language'), 'ar');
  const arHtml = await arRes.text();
  assert.match(arHtml, /<html lang="ar" dir="rtl">/);
});

test('worker detects Accept-Language on root / when no URL locale prefix is provided', async () => {
  const env = createMockAssetsEnv();
  const frRes = await worker.fetch(new Request('https://zaka-plus-web.poppqwe9k.workers.dev/', {
    headers: { 'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8' }
  }), env);
  assert.equal(frRes.status, 200);
  assert.equal(frRes.headers.get('content-language'), 'fr');
  const frHtml = await frRes.text();
  assert.match(frHtml, /<html lang="fr" dir="ltr">/);
  assert.match(frHtml, /Assistant IA rapide et multilingue/);
});

test('worker routes /privacy, /terms, /terms-of-service, and /:lang/privacy to static legal HTML', async () => {
  const env = createMockAssetsEnv();

  const priv = await worker.fetch(new Request('https://zaka-plus-web.poppqwe9k.workers.dev/fr/privacy'), env);
  assert.equal(priv.status, 200);
  assert.equal(await priv.text(), '<h1>Privacy</h1>');

  const terms = await worker.fetch(new Request('https://zaka-plus-web.poppqwe9k.workers.dev/terms-of-service'), env);
  assert.equal(terms.status, 200);
  assert.equal(await terms.text(), '<h1>Terms</h1>');
});

test('worker applies immutable caching on hashed /assets/* files', async () => {
  const env = createMockAssetsEnv();
  const assetRes = await worker.fetch(new Request('https://zaka-plus-web.poppqwe9k.workers.dev/assets/app-abc123.js'), env);
  assert.equal(assetRes.status, 200);
  assert.equal(assetRes.headers.get('cache-control'), 'public, max-age=31536000, immutable');
});
