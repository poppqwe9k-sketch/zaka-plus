import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

function plusAiSwAutoUpdatePlugin() {
  return {
    name: 'plus-ai-sw-auto-update',
    apply: 'build',
    async closeBundle() {
      const distDir = path.resolve(process.cwd(), 'dist');
      const swPath = path.join(distDir, 'sw.js');
      try {
        const swContent = await fs.readFile(swPath, 'utf-8');
        const assetsDir = path.join(distDir, 'assets');
        let assetUrls = [];
        try {
          const entries = await fs.readdir(assetsDir, { withFileTypes: true });
          assetUrls = entries
            .filter((e) => e.isFile() && /\.(?:js|css|woff2?|png|svg)$/i.test(e.name))
            .map((e) => `/assets/${e.name}`)
            .sort();
        } catch {
          assetUrls = [];
        }

        let indexHtml = '';
        try {
          indexHtml = await fs.readFile(path.join(distDir, 'index.html'), 'utf-8');
        } catch {
          indexHtml = '';
        }

        const hash = crypto
          .createHash('sha256')
          .update(assetUrls.join('|'))
          .update(indexHtml)
          .digest('hex')
          .slice(0, 12);

        const nextSw = swContent
          .replace("'__PLUS_AI_SW_VERSION__'", `'build-${hash}'`)
          .replace('const PRECACHE_ASSETS = [];', `const PRECACHE_ASSETS = ${JSON.stringify(assetUrls)};`);

        await fs.writeFile(swPath, nextSw, 'utf-8');
      } catch {
        // Ignore if dist/sw.js is absent in partial builds.
      }
    }
  };
}

// Build a static single-page app for Cloudflare Pages. Hosting performs the
// deployment; this config intentionally contains no Wrangler deploy command.
export default defineConfig({
  appType: 'spa',
  plugins: [react(), plusAiSwAutoUpdatePlugin()],
  resolve: {
    dedupe: ['react', 'react-dom']
  },
  optimizeDeps: {
    include: [
      'react',
      'react-dom',
      'react-dom/client',
      'react/jsx-runtime',
      'react/jsx-dev-runtime',
      '@vis.gl/react-google-maps',
      'firebase/app',
      'firebase/auth',
      'firebase/firestore',
      'jszip'
    ]
  },
  base: '/',
  publicDir: 'public',
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    copyPublicDir: true
  }
});
