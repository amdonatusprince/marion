import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { secureHeaders } from 'hono/secure-headers';
import { z } from 'zod';
import { replay } from '../shared/engine.ts';
import { card, type Scenario } from '../shared/scenario.ts';
import { guard, say } from './crew.ts';
import { env } from './env.ts';
import { explain } from './explain.ts';
import { isClosed, safeError } from './gemini.ts';
import { DailyCap, Limiter, limited } from './limits.ts';
import { voiceToken } from './voice.ts';

const Id = z.string().regex(/^[a-z][a-z0-9_]{1,40}$/);
const Ids = z.array(Id).max(40).default([]);
const Call = z.object({
  scenario: Id, crew: Id, told: Ids, learned: Ids,
  talk: z.array(z.object({ who: z.enum(['player', 'crew']), text: z.string().max(700) })).max(30).default([]),
  minute: z.number().min(0).max(600),
  orders: z.array(z.object({ id: Id, state: z.enum(['waiting', 'under_way', 'done']) })).max(20).default([]),
});
const memory = (q: z.infer<typeof Call>) => ({ told: q.told, talk: q.talk, minute: q.minute, orders: q.orders });
const Say = Call.extend({ text: z.string().trim().min(1).max(400) });
const Check = Call.extend({ question: z.string().max(600), answer: z.string().min(1).max(1200) });
const Action = z.discriminatedUnion('type', [
  z.object({ type: z.literal('heard'), crew: Id, facts: Ids }),
  z.object({ type: z.literal('told'), crew: Id, facts: Ids }),
  z.object({ type: z.literal('inspected'), object: Id }),
  z.object({ type: z.literal('propose'), order: Id }),
  z.object({ type: z.literal('confirm') }), z.object({ type: z.literal('cancel') }), z.object({ type: z.literal('wait') }),
]);
const Debrief = z.object({ scenario: Id, log: z.array(z.object({ minute: z.number().min(0).max(600), action: Action })).max(400) });

/** Everything that reaches Gemini goes through here, so tests can swap it out. */
export type Ai = { say: typeof say; guard: typeof guard; explain: typeof explain; voiceToken: typeof voiceToken };
export const realAi: Ai = { say, guard, explain, voiceToken };

export type Lookup = (id: string, pass?: string) => Scenario | undefined;

export function createApp(library: Map<string, Scenario>, ai: Ai = realAi, more?: (app: Hono, find: (l: Lookup) => void) => void) {
  const app = new Hono();
  const extra: Lookup[] = [];
  const find = (id: string, pass?: string) => library.get(id) ?? extra.map((l) => l(id, pass)).find(Boolean);

  app.use('*', secureHeaders({
    contentSecurityPolicy: env.production ? {
      defaultSrc: ["'self'"], scriptSrc: ["'self'"], styleSrc: ["'self'", "'unsafe-inline'"], imgSrc: ["'self'", 'data:', 'blob:'], fontSrc: ["'self'"],
      connectSrc: ["'self'", 'https://generativelanguage.googleapis.com', 'wss://generativelanguage.googleapis.com'],
      workerSrc: ["'self'"], objectSrc: ["'none'"], baseUri: ["'none'"], formAction: ["'self'"], frameAncestors: ["'none'"],
    } : undefined,
    permissionsPolicy: { microphone: ['self'], camera: [], geolocation: [], payment: [] },
    referrerPolicy: 'strict-origin-when-cross-origin',
    strictTransportSecurity: env.production ? 'max-age=31536000; includeSubDomains' : false,
  }));

  // Only Marion's own pages may use the API, so another site can't spend its Gemini calls.
  app.use('/api/*', async (c, next) => {
    if (c.req.method !== 'GET') {
      const site = c.req.header('sec-fetch-site');
      const origin = c.req.header('origin');
      const host = c.req.header('host');
      const same = site ? site === 'same-origin' : !!origin && URL.canParse(origin) && new URL(origin).host === host;
      if (!same) return c.json({ error: 'That request didn’t come from Marion.' }, 403);
    }
    c.header('Cache-Control', 'no-store');
    await next();
  });
  app.use('/api/*', async (c, next) => (c.req.path.startsWith('/api/reports') ? next() : bodyLimit({ maxSize: 64 * 1024, onError: (x) => x.json({ error: 'That’s too much text at once.' }, 413) })(c, next)));

  const text = limited(new Limiter(40, 60_000), new DailyCap(env.dailyTextCalls));
  const voice = limited(new Limiter(20, 60_000), new DailyCap(env.dailyVoiceCalls));

  async function read<T extends z.ZodType>(c: any, schema: T): Promise<z.infer<T> | null> {
    if (!c.req.header('content-type')?.startsWith('application/json')) return null;
    const parsed = schema.safeParse(await c.req.json().catch(() => null));
    return parsed.success ? parsed.data : null;
  }
  const bad = (c: any) => c.json({ error: 'That request wasn’t understood.' }, 400);
  const trouble = (c: any, where: string, e: unknown) => {
    console.error(`[${where}]`, safeError(e));
    if (isClosed(e)) return c.json({ error: 'The AI crew is offline right now. You can still look around and give orders.' }, 503);
    return c.json({ error: 'The radio cut out. Try that again.' }, 502);
  };
  const pass = (c: any) => c.req.header('x-marion-pass') as string | undefined;

  app.get('/api/health', (c) => c.json({ ok: true, voice: !!env.key }));
  app.get('/api/scenarios', (c) => c.json([...library.values()].map(card)));
  app.get('/api/scenarios/:id', (c) => {
    const s = find(c.req.param('id'), pass(c));
    return s ? c.json(s) : c.json({ error: 'There’s no simulation at this address.' }, 404);
  });

  app.post('/api/crew/say', text, async (c) => {
    const q = await read(c, Say);
    const s = q && find(q.scenario, pass(c));
    if (!q || !s || !s.crew.some((x) => x.id === q.crew)) return bad(c);
    try {
      const a = await ai.say(s, q.crew, memory(q), q.learned, q.text);
      return c.json({ reply: a.reply, order: a.order, heard: a.verdict.facts_said, told: a.verdict.facts_passed_on, corrected: a.corrected });
    } catch (e) { return trouble(c, 'say', e); }
  });

  app.post('/api/crew/voice', voice, async (c) => {
    const q = await read(c, Call);
    const s = q && find(q.scenario, pass(c));
    if (!q || !s || !s.crew.some((x) => x.id === q.crew)) return bad(c);
    try { return c.json(await ai.voiceToken(s, q.crew, memory(q))); }
    catch (e) { return trouble(c, 'voice', e); }
  });

  app.post('/api/guard', text, async (c) => {
    const q = await read(c, Check);
    const s = q && find(q.scenario, pass(c));
    if (!q || !s || !s.crew.some((x) => x.id === q.crew)) return bad(c);
    try {
      const v = await ai.guard(s, q.crew, memory(q), q.learned, q.question, q.answer);
      return c.json({ heard: v.facts_said, told: v.facts_passed_on, unsupported: v.unsupported });
    } catch (e) { return trouble(c, 'guard', e); }
  });

  app.post('/api/debrief', text, async (c) => {
    const q = await read(c, Debrief);
    const s = q && find(q.scenario, pass(c));
    if (!q || !s) return bad(c);
    // The server plays the log back itself, so the debrief rests on what the rules allow and not on what the browser claims.
    const world = replay(s, q.log);
    if (!world.ending) return bad(c);
    try { return c.json({ sentences: await ai.explain(s, world) }); } catch (e) { return trouble(c, 'debrief', e); }
  });

  more?.(app, (l) => extra.push(l));
  app.all('/api/*', (c) => c.json({ error: 'There’s nothing at this address.' }, 404));
  app.onError((e, c) => { console.error('[server]', safeError(e)); return c.json({ error: 'Something went wrong on our side.' }, 500); });
  return app;
}
