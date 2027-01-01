import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, realAi } from '../server/app.ts';
import { openPdf } from '../server/forge/open-pdf.ts';
import { ReportError } from '../server/forge/pages.ts';
import { loadLibrary } from '../server/library.ts';
import { Reports, reportRoutes, type Forge } from '../server/reports.ts';

const library = loadLibrary(); const deer = library.get('deer_park')!;
const dir = mkdtempSync(join(tmpdir(), 'marion-')); afterAll(() => rmSync(dir, { recursive: true, force: true }));
beforeAll(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });
const made: Forge = async (_, { id, url }, progress) => { progress('reading', 'Reading 1 page'); return { ok: true, notes: ['Left one out.'], scenario: { ...structuredClone(deer), id, source: { ...deer.source, url }, review: { status: 'draft', note: 'Draft.' } } }; };
let forge: Forge = made; let reports: Reports; let app = fresh();
function fresh() {
  const tools = { forge: ((...a) => forge(...a)) as Forge, open: async (b: Uint8Array) => { if (b.length < 10) throw new ReportError('This file is not a PDF.'); return ['page one']; }, sample: () => ({ url: 'https://example.org/a.pdf', pages: ['x'] }) };
  reports = new Reports(tools, dir); return createApp(library, realAi, reportRoutes(reports, tools));
}
beforeEach(() => { forge = made; app = fresh(); });
const site = { 'sec-fetch-site': 'same-origin' };
const send = (path: string, method: string, body?: unknown, pass = '', type = 'application/json') => app.request(path, { method, headers: { ...site, 'content-type': type, ...(pass ? { 'x-marion-pass': pass } : {}) }, body: body instanceof Uint8Array ? body : body === undefined ? undefined : JSON.stringify(body) } as RequestInit);
const pdf = new Uint8Array(200).fill(65);
const upload = async () => { const r = await send('/api/reports', 'POST', pdf, '', 'application/pdf'); expect(r.status).toBe(202); const x = await r.json() as { id: string; pass: string }; await new Promise((go) => setTimeout(go, 15)); return x; };

describe('uploaded reports', () => {
  it('builds a draft that nobody can play until a person approves it', async () => {
    const { id, pass } = await upload();
    expect(await (await send(`/api/reports/${id}`, 'GET', undefined, pass)).json()).toMatchObject({ status: 'draft', notes: ['Left one out.'] });
    expect((await send(`/api/scenarios/${id}`, 'GET', undefined, pass)).status).toBe(404);
    const { play } = await (await send(`/api/reports/${id}/approve`, 'POST', { by: 'Ana, safety lead', checked: true }, pass)).json() as { play: string };
    const s = await (await send(`/api/scenarios/${id}`, 'GET', undefined, play)).json() as any;
    expect(s.review).toEqual({ status: 'approved', note: 'Built by Gemini from an uploaded report. Checked against the report by Ana, safety lead.' });
    expect((await send(`/api/scenarios/${id}`, 'GET', undefined, pass)).status).toBe(200);
  });
  it('shows nothing without the right pass', async () => {
    const { id, pass } = await upload(); const { play } = await (await send(`/api/reports/${id}/approve`, 'POST', { by: 'Ana', checked: true }, pass)).json() as { play: string };
    for (const wrong of ['', 'nope', 'x'.repeat(5000), pass.slice(1)]) { expect((await send(`/api/scenarios/${id}`, 'GET', undefined, wrong)).status).toBe(404); expect((await send(`/api/reports/${id}`, 'GET', undefined, wrong)).status).toBe(404); }
    // The link a team shares can play, and can't review, change or delete.
    expect((await send(`/api/reports/${id}`, 'GET', undefined, play)).status).toBe(404); expect((await send(`/api/reports/${id}`, 'DELETE', undefined, play)).status).toBe(404); expect((await send(`/api/reports/${id}`, 'PATCH', { fact: 'live_gas', statement: 'Something else.' }, play)).status).toBe(404);
    expect((await (await app.request('/api/scenarios')).json() as any[]).some((c) => c.id === id)).toBe(false);
  });
  it('needs a name and a tick to approve', async () => {
    const { id, pass } = await upload();
    for (const body of [{}, { by: 'Ana' }, { by: '', checked: true }, { by: 'Ana', checked: false }, { by: 'x'.repeat(81), checked: true }]) expect((await send(`/api/reports/${id}/approve`, 'POST', body, pass)).status).toBe(400);
  });
  it('lets the owner reword a fact before approving, and not after', async () => {
    const { id, pass } = await upload(); const change = { fact: 'live_gas', statement: 'The running unit’s pipe is full of toxic gas.' };
    expect((await (await send(`/api/reports/${id}`, 'PATCH', change, pass)).json() as any).scenario.facts.find((f: any) => f.id === 'live_gas').statement).toBe(change.statement);
    expect((await send(`/api/reports/${id}`, 'PATCH', { fact: 'nope', statement: change.statement }, pass)).status).toBe(409);
    await send(`/api/reports/${id}/approve`, 'POST', { by: 'Ana', checked: true }, pass); expect((await send(`/api/reports/${id}`, 'PATCH', change, pass)).status).toBe(409);
  });
  it('saves drafts without the pass, and finds them after a restart', async () => {
    const { id, pass } = await upload(); const saved = readFileSync(join(dir, `${id}.json`), 'utf8'); expect(saved).not.toContain(pass); expect(saved).not.toContain('page one');
    app = fresh(); expect((await send(`/api/reports/${id}`, 'GET', undefined, pass)).status).toBe(200);
  });
  it('deletes for good', async () => {
    const { id, pass } = await upload(); expect((await send(`/api/reports/${id}`, 'DELETE', undefined, pass)).status).toBe(200);
    expect((await send(`/api/reports/${id}`, 'GET', undefined, pass)).status).toBe(404); expect(readdirSync(dir)).not.toContain(`${id}.json`);
  });
  it('says why a report can’t be used', async () => {
    forge = async () => ({ ok: false, why: 'Too little evidence.', missing: ['Who knew'] }); const { id, pass } = await upload();
    expect(await (await send(`/api/reports/${id}`, 'GET', undefined, pass)).json()).toMatchObject({ status: 'declined', why: 'Too little evidence.', missing: ['Who knew'], scenario: null });
  });
  it('hides what went wrong inside', async () => {
    forge = async () => { throw new Error('key AIzaSecret is over quota'); }; const { id, pass } = await upload(); const t = await (await send(`/api/reports/${id}`, 'GET', undefined, pass)).text(); expect(t).toContain('failed'); expect(t).not.toMatch(/AIza|quota/);
  });
  it('refuses other files, other sites and too many builds', async () => {
    expect((await send('/api/reports', 'POST', pdf, '', 'text/html')).status).toBe(415); expect((await send('/api/reports', 'POST', new Uint8Array(4), '', 'application/pdf')).status).toBe(422);
    expect((await app.request('/api/reports', { method: 'POST', headers: { 'sec-fetch-site': 'cross-site', 'content-type': 'application/pdf' }, body: pdf })).status).toBe(403);
    for (let i = 0; i < 2; i++) await upload(); expect((await send('/api/reports', 'POST', pdf, '', 'application/pdf')).status).toBe(429);
  });
  it('builds two at a time and makes the rest wait their turn', async () => {
    const go: (() => void)[] = []; forge = (...a) => new Promise((done) => go.push(() => done(made(...a)))); const all = [await upload(), await upload(), reports.start(['A page'], '')];
    const states = () => all.map((x) => reports.owned(x.id, x.pass)!.status); expect(states()).toEqual(['building', 'building', 'queued']); go[0](); await new Promise((r) => setTimeout(r, 15)); expect(states()).toEqual(['draft', 'building', 'building']);
  });
});

describe('opening PDFs', () => {
  it('turns bad files into a plain message', async () => { await expect(openPdf(new TextEncoder().encode('hello'))).rejects.toThrow('not a PDF'); });
  it('gives up on a file that takes too long', async () => { await expect(openPdf(new TextEncoder().encode('%PDF-1.7'), 1)).rejects.toThrow('too long'); });
});
