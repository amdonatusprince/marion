import type { LogEntry } from '../../shared/engine.ts';
import type { Card, Scenario } from '../../shared/scenario.ts';

export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }

/** Passes for reports this visitor uploaded, kept in this browser only. */
const PASSES = 'marion.passes';
export const passes = {
  all(): Record<string, string> { try { return JSON.parse(localStorage.getItem(PASSES) ?? '{}'); } catch { return {}; } },
  add(id: string, pass: string) { try { localStorage.setItem(PASSES, JSON.stringify({ ...passes.all(), [id]: pass })); } catch { /* private window */ } },
};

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
  raw: call,
};

/** A job inside a sentence: "the IT engineer", "air traffic control". */
export function the(job: string): string { const j = job.split(' ').map((w) => (/^[A-Z]{2,}/.test(w) ? w : w.toLowerCase())).join(' '); return / control$/.test(j) ? j : `the ${j}`; }
