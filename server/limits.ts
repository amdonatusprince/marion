import type { Context, MiddlewareHandler } from 'hono';
import { getConnInfo } from '@hono/node-server/conninfo';
import { env } from './env.ts';

/** Limits are kept in memory. They protect the Gemini key from being used up by one visitor or one bad day. */

export function visitor(c: Context): string {
  // Only trust the forwarded address when the app is known to sit behind the host's own proxy.
  const forwarded = env.trustProxy ? (c.req.header('x-real-ip') ?? c.req.header('x-forwarded-for')?.split(',').at(-1))?.trim() : undefined;
  if (forwarded) return forwarded;
  try { return getConnInfo(c).remote.address ?? 'unknown'; } catch { return 'unknown'; }
}

export class Limiter {
  private seen = new Map<string, number[]>();
  constructor(private max: number, private windowMs: number) {}
  allow(who: string, now = Date.now()): boolean {
    const recent = (this.seen.get(who) ?? []).filter((t) => now - t < this.windowMs);
    const ok = recent.length < this.max;
    if (ok) recent.push(now);
    this.seen.set(who, recent);
    if (this.seen.size > 5000) for (const [k, v] of this.seen) if (now - v.at(-1)! > this.windowMs) this.seen.delete(k);
    return ok;
  }
}

export class DailyCap {
  private day = '';
  private used = 0;
  constructor(private max: number) {}
  allow(now = new Date()): boolean {
    const today = now.toISOString().slice(0, 10);
    if (today !== this.day) { this.day = today; this.used = 0; }
    if (this.used >= this.max) return false;
    this.used++;
    return true;
  }
}

export function limited(perVisitor: Limiter, daily: DailyCap): MiddlewareHandler {
  return async (c, next) => {
    if (!perVisitor.allow(visitor(c))) return c.json({ error: 'You’re going a little fast. Wait a few seconds and try again.' }, 429);
    if (!daily.allow()) return c.json({ error: 'Marion has reached today’s limit. Please come back tomorrow.' }, 503);
    await next();
  };
}
