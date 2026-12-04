import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { onRequestPost as onChatPost } from './functions/api/chat.js';
import { onRequestPost as onAgentPost } from './functions/api/agent.js';
import { onRequestPost as onImagePost } from './functions/api/image.js';
import { onRequest as onVideoRequest } from './functions/api/video.js';
import { onRequestGet as onQuotaGet } from './functions/api/quota.js';
import { onRequestPost as onTtsPost } from './functions/api/tts.js';
import { onRequestPost as onTranscribePost } from './functions/api/transcribe.js';
import { onRequestGet as onMapsConfigGet } from './functions/api/maps-config.js';
import { onRequestPost as onConnectorsPost } from './functions/api/connectors.js';
import { sanitizeSecretFromErrorMessage } from './functions/lib/geminiKeys.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

const app = express();
app.use(express.json({ limit: '40mb' }));
app.use((err, _req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ ok: false, error: 'تعذر قراءة الطلب؛ يجب أن يكون JSON صالحاً.' });
  }
  return next(err);
});
app.use(['/sw.js', '/service-worker.js'], (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  next();
});

let devFileEnv = {};

function getServerEnv() {
  return { ...devFileEnv, ...process.env };
}

function mountFunctionHandler(routePath, handler) {
  app.all(routePath, async (req, res) => {
    const abortController = new AbortController();
    const handleClose = () => {
      if (!res.writableEnded) {
        abortController.abort();
      }
    };
    res.on('close', handleClose);

    try {
      const protocol = req.headers['x-forwarded-proto'] || req.protocol || 'http';
      const host = req.headers.host || `127.0.0.1:${PORT}`;
      const url = new URL(req.originalUrl, `${protocol}://${host}`);
      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        const lower = key.toLowerCase();
        if (lower === 'content-length' || lower === 'transfer-encoding' || lower === 'host') continue;
        if (typeof value === 'string') headers.set(key, value);
        else if (Array.isArray(value)) headers.set(key, value.join(', '));
      }

      const hasBody = !['GET', 'HEAD', 'OPTIONS'].includes(req.method);
      const webRequest = new Request(url.toString(), {
        method: req.method,
        headers,
        signal: abortController.signal,
        body: hasBody ? JSON.stringify(req.body ?? {}) : undefined
      });

      const webResponse = await handler({ request: webRequest, env: getServerEnv() });
      res.status(webResponse.status);
      webResponse.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });

      const contentType = webResponse.headers.get('content-type') || '';
      if (webResponse.body && contentType.includes('text/event-stream')) {
        res.flushHeaders?.();
        const reader = webResponse.body.getReader();
        while (true) {
          const { done, value } = await reader.read();
          if (done || abortController.signal.aborted) break;
          res.write(Buffer.from(value));
        }
        if (!res.writableEnded) {
          res.end();
        }
        return;
      }

      const payload = Buffer.from(await webResponse.arrayBuffer());
      res.send(payload);
    } catch (error) {
      if (abortController.signal.aborted || error?.name === 'AbortError') {
        if (!res.writableEnded) res.end();
        return;
      }
      if (!res.headersSent) {
        const rawErr = sanitizeSecretFromErrorMessage(error instanceof Error ? error.message : '');
        const looksTechnical = !rawErr || rawErr.trim().startsWith('{') || /googleapis\.com|RESOURCE_EXHAUSTED|Quota exceeded|Error\s*\d{3}/i.test(rawErr);
        res.status(503).json({
          ok: false,
          error: looksTechnical ? 'نواجه ضغطًا بسيطًا، أعد المحاولة الآن.' : rawErr
        });
      } else if (!res.writableEnded) {
        res.end();
      }
    } finally {
      res.off('close', handleClose);
    }
  });
}

mountFunctionHandler('/api/chat', onChatPost);
mountFunctionHandler('/api/agent', onAgentPost);
mountFunctionHandler('/api/image', onImagePost);
mountFunctionHandler('/api/video', onVideoRequest);
mountFunctionHandler('/api/quota', onQuotaGet);
mountFunctionHandler('/api/tts', onTtsPost);
mountFunctionHandler('/api/transcribe', onTranscribePost);
mountFunctionHandler('/api/maps-config', onMapsConfigGet);
mountFunctionHandler('/api/connectors', onConnectorsPost);

const privacyFilePath = path.resolve(__dirname, isProduction ? 'dist' : 'public', 'privacy.html');
app.get(['/privacy', '/privacy-policy'], (_req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.sendFile(privacyFilePath);
});

if (isProduction) {
  const distDir = path.resolve(__dirname, 'dist');
  app.use(express.static(distDir, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.html')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      }
    }
  }));
  app.use((_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  const { createServer: createViteServer, loadEnv } = await import('vite');
  devFileEnv = loadEnv('development', __dirname, '');
  const vite = await createViteServer({
    server: { middlewareMode: true },
    appType: 'spa'
  });
  app.use(vite.middlewares);
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Plus AI server listening on http://0.0.0.0:${PORT}`);
});
