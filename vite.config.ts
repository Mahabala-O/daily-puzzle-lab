import { dirname, posix, resolve } from 'node:path';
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

/**
 * In Detail loads its car catalogue with import() so the page script stays
 * small. Vite only preloads static imports, so this adds modulepreload links
 * for the catalogue chunks: they download in parallel with the page script
 * instead of after it.
 */
function preloadCatalogue(): Plugin {
  const data = ['/src/detail/cars.json', '/src/detail/vehicles.json', '/src/detail/clues.json'];
  return {
    name: 'in-detail-preload-catalogue',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        if (!ctx.bundle || ctx.path !== '/in-detail/index.html') return;
        const chunks = Object.values(ctx.bundle).filter(c => c.type === 'chunk' && c.moduleIds.some(id => data.some(d => id.endsWith(d))));
        if (chunks.length !== data.length) throw new Error(`In Detail catalogue chunks not found (${chunks.length} of ${data.length})`);
        return chunks.map(c => ({
          tag: 'link',
          attrs: { rel: 'modulepreload', crossorigin: true, href: posix.relative(dirname(ctx.path), `/${c.fileName}`) },
          injectTo: 'head' as const,
        }));
      },
    },
  };
}

export default defineConfig({
  // Relative asset paths, so the build works at any URL path.
  base: './',
  plugins: [devApi(), preloadCatalogue()],
  build: {
    rollupOptions: {
      // One page per game.
      input: {
        hub: resolve(import.meta.dirname, 'index.html'),
        howEarly: resolve(import.meta.dirname, 'how-early/index.html'),
        closeEnough: resolve(import.meta.dirname, 'close-enough/index.html'),
        inDetail: resolve(import.meta.dirname, 'in-detail/index.html'),
        pubArgument: resolve(import.meta.dirname, 'pub-argument/index.html'),
        stats: resolve(import.meta.dirname, 'stats/index.html'),
      },
    },
  },
});
