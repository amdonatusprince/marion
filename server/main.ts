import { readFileSync } from 'node:fs';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { createApp, realAi } from './app.ts';
import { env } from './env.ts';
import { loadLibrary } from './library.ts';
import { uploads } from './tools.ts';

const app = createApp(loadLibrary(), realAi, uploads());
const page = readFileSync('dist/index.html', 'utf8');
app.use('/assets/*', serveStatic({ root: './dist', onFound: (_, c) => c.header('Cache-Control', 'public, max-age=31536000, immutable') }));
app.use('/*', serveStatic({ root: './dist', index: '' }));
app.get('/*', (c) => c.html(page));
const server = serve({ fetch: app.fetch, port: env.port, hostname: '0.0.0.0' }, (i) => console.log(`Marion is listening on ${i.port}`));
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => server.close(() => process.exit(0)));
