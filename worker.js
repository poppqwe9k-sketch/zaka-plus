import { onRequestPost as onChatPost } from './functions/api/chat.js';
import { onRequestPost as onAgentPost } from './functions/api/agent.js';
import { onRequestPost as onImagePost } from './functions/api/image.js';
import { onRequest as onVideoRequest } from './functions/api/video.js';
import { onRequestGet as onQuotaGet } from './functions/api/quota.js';
import { onRequestPost as onTtsPost } from './functions/api/tts.js';
import { onRequestPost as onTranscribePost } from './functions/api/transcribe.js';
import { onRequestGet as onMapsConfigGet } from './functions/api/maps-config.js';
import { onRequestPost as onConnectorsPost } from './functions/api/connectors.js';
import { onRequestPost as onPhoneControlPost } from './functions/api/phone-control.js';
import {
  detectAcceptLanguage,
  parseLocaleFromPathname,
  rewriteHtmlWithSeoMeta
} from './src/shared/seoLocales.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/chat') {
      return onChatPost({ request, env });
    }
    if (url.pathname === '/api/agent') {
      return onAgentPost({ request, env });
    }
    if (url.pathname === '/api/image') {
      return onImagePost({ request, env });
    }
    if (url.pathname === '/api/video') {
      return onVideoRequest({ request, env });
    }
    if (url.pathname === '/api/quota') {
      return onQuotaGet({ request, env });
    }
    if (url.pathname === '/api/tts') {
      return onTtsPost({ request, env });
    }
    if (url.pathname === '/api/transcribe') {
      return onTranscribePost({ request, env });
    }
    if (url.pathname === '/api/maps-config') {
      return onMapsConfigGet({ request, env });
    }
    if (url.pathname === '/api/connectors') {
      return onConnectorsPost({ request, env });
    }
    if (url.pathname === '/api/phone-control') {
      return onPhoneControlPost({ request, env });
    }

    if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
      const parsedRoute = parseLocaleFromPathname(url.pathname);
      const isLegalRoute = parsedRoute.basePath === '/privacy.html' || parsedRoute.basePath === '/terms.html';
      const isLocalizedSpaRoute = (
        !isLegalRoute
        && parsedRoute.basePath === '/'
        && !url.pathname.split('/').filter(Boolean).some((seg) => seg.includes('.'))
      );

      if (isLegalRoute) {
        const assetRequest = new Request(new URL(parsedRoute.basePath, url.origin), request);
        const response = await env.ASSETS.fetch(assetRequest);
        const headers = new Headers(response.headers);
        headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
        headers.set('Vary', 'Accept-Language');
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers
        });
      }

      if (isLocalizedSpaRoute && (request.method === 'GET' || request.method === 'HEAD')) {
        const indexRequest = new Request(new URL('/index.html', url.origin), request);
        const response = await env.ASSETS.fetch(indexRequest);
        const contentType = response.headers.get('content-type') || '';
        if (response.ok && contentType.includes('text/html') && request.method === 'GET') {
          const resolvedLang = parsedRoute.langCode
            || detectAcceptLanguage(request.headers.get('accept-language'), 'en');
          const rawHtml = await response.text();
          const rewrittenHtml = rewriteHtmlWithSeoMeta(rawHtml, {
            langCode: resolvedLang,
            basePath: '/',
            origin: url.origin,
            hasExplicitLocalePrefix: parsedRoute.hasLocalePrefix
          });
          const headers = new Headers(response.headers);
          headers.set('Content-Type', 'text/html; charset=utf-8');
          headers.set('Content-Language', resolvedLang);
          headers.set('Vary', 'Accept-Language');
          headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
          headers.delete('content-length');
          return new Response(rewrittenHtml, {
            status: response.status,
            statusText: response.statusText,
            headers
          });
        }
        const headers = new Headers(response.headers);
        headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
        headers.set('Vary', 'Accept-Language');
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers
        });
      }

      const response = await env.ASSETS.fetch(request);
      if (url.pathname.startsWith('/assets/') && response.ok) {
        const headers = new Headers(response.headers);
        headers.set('Cache-Control', 'public, max-age=31536000, immutable');
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers
        });
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType.includes('text/html') || url.pathname === '/sw.js') {
        const headers = new Headers(response.headers);
        headers.set('Cache-Control', 'no-store, no-cache, must-revalidate');
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers
        });
      }
      return response;
    }
    return new Response('Not Found', { status: 404 });
  }
};
