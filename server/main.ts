import { createApp, realAi } from './app.ts';
import { env } from './env.ts';
import { loadLibrary } from './library.ts';
import { serveSite } from './site.ts';
import { uploads } from './tools.ts';

const server = serveSite(createApp(loadLibrary(), realAi, uploads()), env.port);
for (const signal of ['SIGTERM', 'SIGINT'] as const) process.on(signal, () => server.close(() => process.exit(0)));
