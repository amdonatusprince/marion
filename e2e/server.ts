import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp, type Ai } from '../server/app.ts';
import { openPdf } from '../server/forge/open-pdf.ts';
import { loadLibrary } from '../server/library.ts';
import { Reports, reportRoutes } from '../server/reports.ts';
import { serveSite } from '../server/site.ts';
import { factsKnownBy } from '../shared/scenario.ts';

// The real server and the real pages, with a stand-in for Gemini, so the tests need no key and cost nothing.
const library = loadLibrary();
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const ai: Ai = {
  async say(s, crew, _memory, _learned, text) {
    await wait(60);
    const order = s.orders.find((o) => o.to === crew && text.includes(o.label)); const facts = factsKnownBy(s, crew);
    return { reply: order ? order.repeat_back : facts.map((f) => f.statement).join(' ').slice(0, 400), order: order?.id ?? null, corrected: false, verdict: { facts_said: order ? [] : facts.map((f) => f.id), facts_passed_on: [], unsupported: [] } };
  },
  async guard() { return { facts_said: [], facts_passed_on: [], unsupported: [] }; },
  async explain(s) { return [{ text: 'This is a stand-in for the debrief.', facts: [s.facts[0].id] }]; },
  async voiceToken() { throw new Error('No voice in tests'); },
};
const tools = {
  open: openPdf, sample: () => ({ url: 'https://example.org/report.pdf', pages: ['page one'] }),
  async forge(_: string[], { id, url }: { id: string; url: string }, progress: (step: any, note: string) => void) {
    for (const step of ['reading', 'auditing', 'writing', 'building', 'testing']) { progress(step, `Doing the ${step}`); await wait(500); }
    const s = structuredClone(library.get('deer_park')!); return { ok: true as const, notes: ['Removed 1 claim.'], scenario: { ...s, id, title: 'A test plant', source: { ...s.source, url }, review: { status: 'draft' as const, note: 'Draft.' } } };
  },
};
serveSite(createApp(library, ai, reportRoutes(new Reports(tools, mkdtempSync(join(tmpdir(), 'marion-e2e-'))), tools)), Number(process.env.PORT ?? 8799));
