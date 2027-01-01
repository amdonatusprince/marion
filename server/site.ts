import { readFileSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import type { Hono } from 'hono';

/** Serves the built pages next to the API. Any address that isn't a file gets the app itself. */
export function serveSite(app: Hono, port: number) {
  const page = readFileSync('dist/index.html', 'utf8');
  // The home page has to come before the files, or the folder itself is sent as a download.
  app.get('/', (c) => c.html(page));
  app.use('/assets/*', serveStatic({ root: './dist', onFound: (_, c) => c.header('Cache-Control', 'public, max-age=31536000, immutable') }));
  app.use('/*', serveStatic({ root: './dist', index: '' }));
  app.get('/*', (c) => c.html(page));
  return serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, (i) => console.log(`Marion is listening on ${i.port}`));
}
