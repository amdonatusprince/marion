import { createServer } from 'node:http';
import { getRequestListener } from '@hono/node-server';
import { createServer as createVite } from 'vite';
import { createApp } from './app.ts';
import { env } from './env.ts';
import { loadLibrary } from './library.ts';

const api = getRequestListener(createApp(loadLibrary()).fetch);
const server = createServer();
const vite = await createVite({ server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
server.on('request', (req, res) => (req.url?.startsWith('/api/') ? api(req, res) : vite.middlewares(req, res)));
server.listen(env.port, '127.0.0.1', () => console.log(`Marion is at http://localhost:${env.port}`));
