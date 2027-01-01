import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp, type Ai } from '../server/app.ts';
import { DailyCap, Limiter } from '../server/limits.ts';
import { loadLibrary } from '../server/library.ts';
import { voiceConfig } from '../server/voice.ts';
import { factsKnownBy } from '../shared/scenario.ts';

const library = loadLibrary();
const ai: Ai = {
  say: vi.fn(async () => ({ reply: 'Copy.', order: null, corrected: false, verdict: { facts_said: ['not_checked'], facts_passed_on: [], unsupported: [] } })),
  guard: vi.fn(async () => ({ facts_said: [], facts_passed_on: [], unsupported: ['a made-up pump'] })),
  explain: vi.fn(async () => [{ text: 'Nobody checked.', facts: ['not_checked'] }]),
  voiceToken: vi.fn(async () => ({ token: 'auth_tokens/test', model: 'gemini-live-1' })),
};
const app = createApp(library, ai);
const own = { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' };
const post = (path: string, body: unknown, headers: Record<string, string> = own) => app.request(path, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) });
const call = { scenario: 'deer_park', crew: 'foreman', told: [], learned: [], talk: [], minute: 1 };
beforeAll(() => { vi.spyOn(console, 'error').mockImplementation(() => {}); });

describe('the server', () => {
  it('lists five approved disasters, starting with the refinery', async () => {
    const list = await (await app.request('/api/scenarios')).json();
    expect(list.map((c: any) => c.id)).toEqual(['deer_park', 'challenger', 'john_s_mccain', 'blackout_2003', 'flight_173']);
  });
  it('answers a typed question', async () => {
    const r = await post('/api/crew/say', { ...call, text: 'What are you doing?' });
    expect(await r.json()).toMatchObject({ reply: 'Copy.', heard: ['not_checked'] });
  });
  it.each([
    ['another site', { ...own, 'sec-fetch-site': 'cross-site' }], ['a page with no origin', { 'content-type': 'application/json' }],
    ['a different origin', { 'content-type': 'application/json', origin: 'https://evil.example', host: 'marion.example' }],
  ])('refuses calls from %s', async (_, headers) => {
    expect((await post('/api/crew/say', { ...call, text: 'hi' }, headers as Record<string, string>)).status).toBe(403);
  });
  it.each([
    ['an unknown crew member', { ...call, crew: 'nobody', text: 'hi' }], ['an unknown disaster', { ...call, scenario: 'nope', text: 'hi' }], ['too long a question', { ...call, text: 'x'.repeat(401) }],
    ['an empty question', { ...call, text: '  ' }], ['a path instead of a name', { ...call, scenario: '../../.env', text: 'hi' }], ['broken JSON', '{'],
  ])('refuses %s', async (_, body) => { expect((await post('/api/crew/say', body)).status).toBe(400); });
  it('refuses very large requests', async () => { expect((await post('/api/crew/say', { ...call, text: 'x'.repeat(70_000) })).status).toBe(413); });
  it('hides what went wrong inside', async () => {
    vi.mocked(ai.say).mockRejectedValueOnce(new Error('key AIzaSecret is over quota'));
    const r = await post('/api/crew/say', { ...call, text: 'hi' });
    expect(r.status).toBe(502); expect(await r.text()).not.toMatch(/AIza|quota/);
  });
  it.each(['402 Your prepayment credits are depleted. AIzaSecret', '429 Rate limit exceeded (limit: 20 requests per day on Free Tier). AIzaSecret', 'GEMINI_API_KEY is not set'])('says the crew is offline after: %s', async (reason) => {
    vi.mocked(ai.say).mockRejectedValueOnce(new Error(reason));
    const r = await post('/api/crew/say', { ...call, text: 'hi' }); const text = await r.text();
    expect(r.status).toBe(503); expect(text).toContain('offline right now'); expect(text).not.toMatch(/AIza|credits|Tier|KEY/);
  });
  it('plays the log back before it writes a debrief', async () => {
    expect((await post('/api/debrief', { scenario: 'deer_park', log: [] })).status).toBe(400);
    const r = await post('/api/debrief', { scenario: 'deer_park', log: [{ minute: 1, action: { type: 'heard', crew: 'foreman', facts: ['live_gas'] } }, { minute: 17.5, action: { type: 'wait' } }] });
    expect(r.status).toBe(200);
    // The foreman never knew about the gas, so a browser that claims he said it is ignored.
    expect(vi.mocked(ai.explain).mock.lastCall![1].learned).toEqual({});
  });
  it('sends safe headers', async () => {
    const h = (await app.request('/api/health')).headers;
    expect(h.get('x-content-type-options')).toBe('nosniff'); expect(h.get('x-frame-options')).toBe('SAMEORIGIN'); expect(h.get('cache-control')).toBe('no-store');
  });
  it('has nothing at other addresses', async () => { expect((await app.request('/api/.env')).status).toBe(404); });
});

describe('limits', () => {
  it('slows one visitor without touching another', () => {
    const l = new Limiter(2, 1000);
    expect([l.allow('a', 0), l.allow('a', 1), l.allow('a', 2), l.allow('b', 2), l.allow('a', 1500)]).toEqual([true, true, false, true, true]);
  });
  it('stops for the day and starts again tomorrow', () => {
    const d = new DailyCap(1); const day = new Date('2027-01-02T10:00:00Z');
    expect([d.allow(day), d.allow(day), d.allow(new Date('2027-01-03T00:00:01Z'))]).toEqual([true, false, true]);
  });
});

describe('voice lines', () => {
  it('carry only that person’s facts and orders', () => {
    for (const s of library.values()) for (const c of s.crew) {
      const config = JSON.stringify(voiceConfig(s, c.id, { told: [], talk: [], minute: 0, orders: [] })); const mine = factsKnownBy(s, c.id);
      for (const f of s.facts) expect(config.includes(JSON.stringify(f.statement).slice(1, -1)), `${s.id}/${c.id}/${f.id}`).toBe(mine.includes(f));
      for (const o of s.orders) expect(config.includes(`"${o.id}"`)).toBe(o.to === c.id);
    }
  });
});
