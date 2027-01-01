import { existsSync, readFileSync } from 'node:fs';

// Local development reads .env. In production the host provides these values.
if (existsSync('.env')) {
  for (const line of readFileSync('.env', 'utf8').split('\n')) {
    const at = line.indexOf('=');
    if (at > 0 && !line.startsWith('#')) process.env[line.slice(0, at).trim()] ??= line.slice(at + 1).trim().replace(/^["']|["']$/g, '');
  }
}

const number = (name: string, fallback: number) => {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const env = {
  key: process.env.GEMINI_API_KEY ?? '',
  port: number('PORT', 8787),
  production: process.env.NODE_ENV === 'production',
  /** Where uploaded scenarios are kept. */
  dataDir: process.env.DATA_DIR ?? '.data',
  /** Limits that protect the key on a public site. */
  dailyVoiceCalls: number('DAILY_VOICE_CALLS', 1500),
  dailyTextCalls: number('DAILY_TEXT_CALLS', 8000),
  dailyUploads: number('DAILY_UPLOADS', 40),
  trustProxy: process.env.TRUST_PROXY === '1',
};
