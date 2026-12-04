import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { handle, memoryStore } from './api/picks.ts';

/**
 * Serves /api/picks during `npm run dev` with an in-memory store, so the
 * answer counts can be tried locally. On Vercel, api/picks.ts runs as a
 * function backed by Upstash Redis instead.
 */
function devApi(): Plugin {
  const store = memoryStore();
  return {
    name: 'how-early-dev-api',
    configureServer(server) {
      server.middlewares.use('/api/picks', async (req, res) => {
        const chunks: Buffer[] = [];
        for await (const chunk of req) chunks.push(chunk as Buffer);
        const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
        const request = new Request(`http://localhost${req.originalUrl ?? req.url}`, {
          method: req.method,
          headers: { 'content-type': req.headers['content-type'] ?? 'application/json' },
          body: hasBody ? Buffer.concat(chunks) : undefined,
        });
        const response = await handle(request, store);
        res.statusCode = response.status;
        response.headers.forEach((value, key) => res.setHeader(key, value));
        res.end(Buffer.from(await response.arrayBuffer()));
      });
    },
  };
}

export default defineConfig({
  // Relative asset paths, so the build works at any URL path.
  base: './',
  plugins: [devApi()],
  build: {
    rollupOptions: {
      // One page per game.
      input: {
        hub: resolve(import.meta.dirname, 'index.html'),
        howEarly: resolve(import.meta.dirname, 'how-early/index.html'),
        closeEnough: resolve(import.meta.dirname, 'close-enough/index.html'),
        inDetail: resolve(import.meta.dirname, 'in-detail/index.html'),
        stats: resolve(import.meta.dirname, 'stats/index.html'),
      },
    },
  },
});
