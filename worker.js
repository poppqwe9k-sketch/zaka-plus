import { onRequestPost as onChatPost } from './functions/api/chat.js';
import { onRequestPost as onAgentPost } from './functions/api/agent.js';
import { onRequestPost as onImagePost } from './functions/api/image.js';
import { onRequest as onVideoRequest } from './functions/api/video.js';
import { onRequestGet as onQuotaGet } from './functions/api/quota.js';
import { onRequestPost as onTtsPost } from './functions/api/tts.js';
import { onRequestPost as onTranscribePost } from './functions/api/transcribe.js';
import { onRequestGet as onMapsConfigGet } from './functions/api/maps-config.js';
import { onRequestPost as onConnectorsPost } from './functions/api/connectors.js';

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
    if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
      const assetRequest = (url.pathname === '/privacy' || url.pathname === '/privacy-policy')
        ? new Request(new URL('/privacy.html', url.origin), request)
        : request;
      const response = await env.ASSETS.fetch(assetRequest);
      const contentType = response.headers.get('content-type') || '';
      if (
        contentType.includes('text/html')
        || url.pathname === '/sw.js'
        || url.pathname === '/service-worker.js'
      ) {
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
