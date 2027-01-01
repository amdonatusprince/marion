import type { LogEntry } from '../../shared/engine.ts';
import type { Card, Scenario } from '../../shared/scenario.ts';

export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }

/** Passes for reports this visitor uploaded, kept in this browser only. */
const PASSES = 'marion.passes';
export const passes = {
  all(): Record<string, string> { try { return JSON.parse(localStorage.getItem(PASSES) ?? '{}'); } catch { return {}; } },
  drop(id: string) { const a = passes.all(); delete a[id]; try { localStorage.setItem(PASSES, JSON.stringify(a)); } catch { /* private window */ } },
  add(id: string, pass: string) { try { localStorage.setItem(PASSES, JSON.stringify({ ...passes.all(), [id]: pass })); } catch { /* private window */ } },
};

/** Reports built in this browser, so the visitor can find them again. */
const MINE = 'marion.reports';
export type Mine = { id: string; title: string; play?: string };
export const mine = {
  all(): Mine[] { try { return JSON.parse(localStorage.getItem(MINE) ?? '[]'); } catch { return []; } },
  put(m: Mine) { const rest = mine.all().filter((x) => x.id !== m.id); const old = mine.all().find((x) => x.id === m.id); try { localStorage.setItem(MINE, JSON.stringify([{ ...old, ...m }, ...rest].slice(0, 30))); } catch { /* private window */ } },
  drop(id: string) { try { localStorage.setItem(MINE, JSON.stringify(mine.all().filter((x) => x.id !== id))); } catch { /* private window */ } },
};
/** A shared link carries its pass after the #, which browsers never send to a server. It is stored and then removed from the address. */
export function acceptLink() {
  const id = /^\/play\/(r_[a-f0-9]{16})$/.exec(location.pathname)?.[1]; const pass = /^#k=([\w-]{20,60})$/.exec(location.hash)?.[1]; if (!id || !pass) return;
  if (!passes.all()[id]) passes.add(id, pass); history.replaceState(null, '', location.pathname);
}

export type Report = { id: string; status: 'queued' | 'building' | 'draft' | 'approved' | 'declined' | 'failed'; step: 'reading' | 'auditing' | 'writing' | 'building' | 'testing' | null; note: string; notes: string[]; why: string; missing: string[]; created: number; days: number; scenario: Scenario | null };

async function call<T>(path: string, init: RequestInit = {}, id?: string): Promise<T> {
  const pass = id && passes.all()[id];
  let r: Response;
  try { r = await fetch(path, { ...init, headers: { ...init.headers, ...(pass ? { 'x-marion-pass': pass } : {}) } }); }
  catch { throw new ApiError('You seem to be offline. Check your connection and try again.', 0); }
  const body = await r.json().catch(() => null);
  if (!r.ok) throw new ApiError(body?.error ?? 'Something went wrong. Try that again.', r.status);
  return body as T;
}
const post = <T,>(path: string, body: unknown, id?: string) => call<T>(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }, id);

export type CallInfo = { scenario: string; crew: string; told: string[]; learned: string[]; talk: { who: 'player' | 'crew'; text: string }[]; minute: number; orders: { id: string; state: 'waiting' | 'under_way' | 'done' }[] };
export const api = {
  cards: () => call<Card[]>('/api/scenarios'),
  scenario: (id: string) => call<Scenario>(`/api/scenarios/${encodeURIComponent(id)}`, {}, id),
  say: (q: CallInfo & { text: string }) => post<{ reply: string; order: string | null; heard: string[]; told: string[]; corrected: boolean }>('/api/crew/say', q, q.scenario),
  voice: (q: CallInfo) => post<{ token: string; model: string }>('/api/crew/voice', q, q.scenario),
  guard: (q: CallInfo & { question: string; answer: string }) => post<{ heard: string[]; told: string[]; unsupported: string[] }>('/api/guard', q, q.scenario),
  debrief: (scenario: string, log: LogEntry[]) => post<{ sentences: { text: string; facts: string[] }[] }>('/api/debrief', { scenario, log }, scenario),
  upload: (file: File) => call<{ id: string; pass: string }>('/api/reports', { method: 'POST', headers: { 'content-type': 'application/pdf' }, body: file }),
  sample: () => post<{ id: string; pass: string }>('/api/reports/sample', {}),
  report: (id: string) => call<Report>(`/api/reports/${id}`, {}, id),
  reword: (id: string, fact: string, statement: string) => call<Report>(`/api/reports/${id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fact, statement }) }, id),
  approve: (id: string, by: string) => post<{ play: string }>(`/api/reports/${id}/approve`, { by, checked: true }, id),
  remove: (id: string) => call<{ ok: true }>(`/api/reports/${id}`, { method: 'DELETE' }, id),
};

/** A job inside a sentence: "the IT engineer", "air traffic control". */
export function the(job: string): string { const j = job.split(' ').map((w) => (/^[A-Z]{2,}/.test(w) ? w : w.toLowerCase())).join(' '); return / control$/.test(j) ? j : `the ${j}`; }
