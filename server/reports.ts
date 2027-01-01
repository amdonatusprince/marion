import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Context, Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { checkScenario } from '../shared/check.ts';
import { Scenario } from '../shared/scenario.ts';
import { env } from './env.ts';
import type { Forged, Progress, Step } from './forge/forge.ts';
import { MAX_BYTES, ReportError } from './forge/pages.ts';
import { budget, isClosed, safeError } from './gemini.ts';
import { DailyCap, Limiter, visitor } from './limits.ts';
import type { Lookup } from './app.ts';

/**
 * Uploaded reports. Gemini drafts a simulation, a person checks it, and only then can anyone play.
 * The PDF itself is never saved. What is kept is the simulation made from it, for a limited time.
 */
type Status = 'queued' | 'building' | 'draft' | 'approved' | 'declined' | 'failed';
type Report = {
  id: string; created: number; status: Status;
  /** Passes are kept only as hashes. The owner can review and delete. A player can only play. */
  owner: string; player: string | null;
  step: Step | null; note: string; notes: string[]; why: string; missing: string[];
  scenario: Scenario | null;
};
export type Forge = (pages: string[], source: { url: string; id: string }, progress: Progress) => Promise<Forged>;
export type Tools = { forge: Forge; open: (bytes: Uint8Array) => Promise<string[]>; sample: () => { url: string; pages: string[] } };

const DAY = 86_400_000;
export const KEEP_DAYS = 30;
const MAX_KEPT = 300;
const AT_ONCE = 2;
const MAX_WAITING = 6;
const TIME_LIMIT = 12 * 60_000;

const ID = /^r_[a-f0-9]{16}$/;
const hash = (s: string) => createHash('sha256').update(s).digest('hex');
const secret = () => randomBytes(24).toString('base64url');
const matches = (pass: string | undefined, kept: string | null) => !!pass && !!kept && pass.length < 100 && timingSafeEqual(Buffer.from(hash(pass)), Buffer.from(kept));
const Edit = z.object({ fact: z.string().max(41), statement: z.string().trim().min(8).max(320) });
const Approve = z.object({ by: z.string().trim().min(2).max(80), checked: z.literal(true) });

export class Reports {
  private all = new Map<string, Report>();
  private waiting: (() => void)[] = [];
  private busy = 0;

  constructor(private tools: Tools, private dir = join(env.dataDir, 'reports')) {
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir)) {
      if (!ID.test(f.replace(/\.json$/, ''))) continue;
      try { const r = JSON.parse(readFileSync(join(dir, f), 'utf8')) as Report; r.scenario = Scenario.parse(r.scenario); this.all.set(r.id, r); } catch { console.error('[reports] skipped a file that could not be read'); }
    }
    this.tidy();
    setInterval(() => this.tidy(), 3_600_000).unref();
  }

  private file(id: string) { return join(this.dir, `${id}.json`); }
  /** Written to one side and then renamed, so a crash can't leave half a file. */
  private save(r: Report) { const f = this.file(r.id); writeFileSync(`${f}.part`, JSON.stringify(r), { mode: 0o600 }); renameSync(`${f}.part`, f); }
  private tidy(now = Date.now()) {
    for (const r of this.all.values()) if (now - r.created > KEEP_DAYS * DAY) this.remove(r.id);
    const old = [...this.all.values()].filter((r) => r.status !== 'building' && r.status !== 'queued').sort((a, b) => a.created - b.created);
    while (this.all.size > MAX_KEPT && old.length) this.remove(old.shift()!.id);
  }

  get full() { return this.waiting.length >= MAX_WAITING; }
  owned(id: string, pass?: string): Report | undefined { const r = this.all.get(id); return r && matches(pass, r.owner) ? r : undefined; }
  /** Only approved simulations can be played, by the owner or with the link they share. */
  play: Lookup = (id, pass) => { const r = this.all.get(id); return r?.status === 'approved' && r.scenario && (matches(pass, r.owner) || matches(pass, r.player)) ? r.scenario : undefined; };

  start(pages: string[], url: string): { id: string; pass: string } {
    const id = `r_${randomBytes(8).toString('hex')}`; const pass = secret();
    const r: Report = { id, created: Date.now(), status: 'queued', owner: hash(pass), player: null, step: null, note: '', notes: [], why: '', missing: [], scenario: null };
    this.all.set(id, r);
    void this.build(r, pages, url);
    return { id, pass };
  }

  private async build(r: Report, pages: string[], url: string) {
    if (this.busy >= AT_ONCE) await new Promise<void>((go) => this.waiting.push(go)); else this.busy++;
    let timer: NodeJS.Timeout | undefined;
    try {
      if (!this.all.has(r.id)) return;
      r.status = 'building';
      const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error('The build took too long')), TIME_LIMIT); });
      const made = await Promise.race([this.tools.forge(pages, { url, id: r.id }, (step, note) => { r.step = step; r.note = note; }), late]);
      if (!this.all.has(r.id)) return;
      if (!made.ok) { Object.assign(r, { status: 'declined', why: made.why, missing: made.missing }); return; }
      Object.assign(r, { status: 'draft', scenario: made.scenario, notes: made.notes });
      this.save(r);
    } catch (e) {
      console.error('[forge]', safeError(e));
      Object.assign(r, { status: 'failed', why: isClosed(e) ? 'Marion can’t build new simulations right now. Nothing is wrong with your report. The five built-in disasters are still here to explore.' : 'Marion couldn’t finish this one. Nothing is wrong with your report. Try again in a few minutes.' });
    } finally {
      clearTimeout(timer);
      const next = this.waiting.shift(); if (next) next(); else this.busy--;
    }
  }

  edit(r: Report, fact: string, statement: string): string | null {
    if (r.status !== 'draft') return 'This simulation is already approved.';
    const s = structuredClone(r.scenario!); const f = s.facts.find((x) => x.id === fact); if (!f) return 'That fact isn’t in this simulation.';
    f.statement = statement; const problems = checkScenario(s); if (problems.length) return 'That wording breaks the simulation. Try something closer to the original.';
    r.scenario = s; this.save(r); return null;
  }
  /** Approving makes a second pass that can only play, so the link can be shared safely. */
  approve(r: Report, by: string): string {
    const pass = secret(); r.player = hash(pass); r.status = 'approved';
    r.scenario = { ...r.scenario!, review: { status: 'approved', note: `Built by Gemini from an uploaded report. Checked against the report by ${by}.` } };
    this.save(r); return pass;
  }
  remove(id: string) { this.all.delete(id); if (ID.test(id)) rmSync(this.file(id), { force: true }); }
}

export function reportRoutes(reports: Reports, tools: Pick<Tools, 'open' | 'sample'>) {
  const perVisitor = new Limiter(2, 3_600_000); const opens = new Limiter(12, 3_600_000); const looks = new Limiter(120, 60_000); const daily = new DailyCap(env.dailyUploads);
  const pass = (c: Context) => c.req.header('x-marion-pass');
  const gone = (c: Context) => c.json({ error: 'There’s no report here, or this browser can’t open it.' }, 404);
  const view = (r: Report) => ({ id: r.id, status: r.status, step: r.step, note: r.note, notes: r.notes, why: r.why, missing: r.missing, created: r.created, days: KEEP_DAYS, scenario: r.scenario });
  const body = async (c: Context, schema: z.ZodType) => { const p = schema.safeParse(c.req.header('content-type')?.startsWith('application/json') ? await c.req.json().catch(() => null) : null); return p.success ? (p.data as any) : null; };

  return (app: Hono, find: (l: Lookup) => void) => {
    find(reports.play);
    const room = (c: Context) => {
      if (reports.full) return c.json({ error: 'Several reports are already being built. Try again in a few minutes.' }, 503);
      if (!perVisitor.allow(visitor(c))) return c.json({ error: 'You can build two reports an hour. Please try again later.' }, 429);
      if (!budget.roomToBuild || !daily.allow()) return c.json({ error: 'Marion has built all the reports it can today. Please come back tomorrow.' }, 503);
      return null;
    };
    const small = bodyLimit({ maxSize: 8 * 1024, onError: (c) => c.json({ error: 'That’s too much text at once.' }, 413) });

    app.post('/api/reports', bodyLimit({ maxSize: MAX_BYTES, onError: (c) => c.json({ error: 'This file is larger than 25 MB.' }, 413) }), async (c) => {
      if (c.req.header('content-type') !== 'application/pdf') return c.json({ error: 'Choose a PDF file.' }, 415);
      if (!opens.allow(visitor(c))) return c.json({ error: 'That’s a lot of files in one hour. Please try again later.' }, 429);
      // A file that can't be read doesn't count against the two builds an hour.
      try { const pages = await tools.open(new Uint8Array(await c.req.arrayBuffer())); return room(c) ?? c.json(reports.start(pages, ''), 202); }
      catch (e) { if (e instanceof ReportError) return c.json({ error: e.message }, 422); throw e; }
    });
    app.post('/api/reports/sample', small, (c) => { const no = room(c); if (no) return no; const s = tools.sample(); return c.json(reports.start(s.pages, s.url), 202); });

    app.use('/api/reports/:id', async (c, next) => (looks.allow(visitor(c)) ? next() : c.json({ error: 'You’re going a little fast. Wait a few seconds and try again.' }, 429)));
    app.get('/api/reports/:id', (c) => { const r = reports.owned(c.req.param('id'), pass(c)); return r ? c.json(view(r)) : gone(c); });
    app.patch('/api/reports/:id', small, async (c) => {
      const r = reports.owned(c.req.param('id'), pass(c)); if (!r) return gone(c); const q = await body(c, Edit); if (!q) return c.json({ error: 'Write between 8 and 320 characters.' }, 400);
      const why = reports.edit(r, q.fact, q.statement); return why ? c.json({ error: why }, 409) : c.json(view(r));
    });
    app.post('/api/reports/:id/approve', small, async (c) => {
      const r = reports.owned(c.req.param('id'), pass(c)); if (!r) return gone(c); const q = await body(c, Approve); if (!q) return c.json({ error: 'Say who checked it, and tick the box.' }, 400);
      if (r.status !== 'draft') return c.json({ error: 'This simulation can’t be approved now.' }, 409); return c.json({ play: reports.approve(r, q.by) });
    });
    app.delete('/api/reports/:id', (c) => { const r = reports.owned(c.req.param('id'), pass(c)); if (!r) return gone(c); reports.remove(r.id); return c.json({ ok: true }); });
  };
}
