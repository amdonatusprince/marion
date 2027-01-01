import { checkScenario, quoteOnPage, SOFT, type Problem } from '../../shared/check.ts';
import { inspectables } from '../../shared/engine.ts';
import { Scenario, type Scene, type SceneObject } from '../../shared/scenario.ts';
import { askJson } from '../gemini.ts';
import { AuditorDraft, GiveawayDraft, InvestigatorDraft, PROMPTS, QuoteFixes, Scene2DDraft, Scene3DDraft, ViewChoice, WriterDraft } from './drafts.ts';
import { asInput } from './pages.ts';

export type Step = 'reading' | 'auditing' | 'writing' | 'building' | 'testing';
export type Progress = (step: Step, note: string) => void;
export type Forged =
  | { ok: true; scenario: Scenario; notes: string[] }
  | { ok: false; why: string; missing: string[] };

const VOICES = ['Charon', 'Kore', 'Orus', 'Leda', 'Fenrir', 'Aoede'];
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 'n$1').slice(0, 40) || 'item';
/** Shortens text, and drops any stray JSON that a model left on the end of it. */
/** Drops stray JSON from the end, then shortens long text to the last whole sentence that fits, or to a word when one sentence is too long. */
export const cut = (text: string, n: number) => {
  const s = text.replace(/["\]}]*\s*[{[]\s*".*$/s, '').trim(); if (s.length <= n) return s;
  const whole = s.slice(0, n + 1).match(/^.*(?<!\b\w)[.!?][”"’)]*(?=\s+[A-Z0-9“"]|$)/s)?.[0];
  return whole && whole.length > n * 0.4 ? whole : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`;
};

/** Moves solid objects apart when they overlap, so Gemini isn't asked to do arithmetic. The smaller one moves. */
export function settle(objects: Pick<SceneObject, 'part' | 'x' | 'y' | 'z' | 'w' | 'h' | 'd'>[]) {
  const solid = objects.filter((o) => !SOFT.has(o.part));
  for (let pass = 0; pass < 60; pass++) {
    let moved = false;
    solid.forEach((a, i) => { for (const b of solid.slice(i + 1)) {
      const dx = (a.w + b.w) / 2 - Math.abs(a.x - b.x); const dz = (a.d + b.d) / 2 - Math.abs(a.z - b.z); if (dx <= 0.05 || dz <= 0.05 || a.y >= b.y + b.h - 0.05 || b.y >= a.y + a.h - 0.05) continue;
      const [small, big] = a.w * a.d <= b.w * b.d ? [a, b] : [b, a]; const axis = dx <= dz ? 'x' : 'z'; small[axis] += (small[axis] >= big[axis] ? 1 : -1) * (Math.min(dx, dz) + 0.1); moved = true;
    } });
    if (!moved) return;
  }
}

const UNITS: Record<string, string> = { percent: '%', 'per cent': '%', degrees: '°', 'degrees fahrenheit': '°F', 'degrees celsius': '°C', pounds: 'lb', miles: 'mi', feet: 'ft', minutes: 'min', kilovolts: 'kV', megawatts: 'MW' };
export const unit = (u: string) => cut(UNITS[u.trim().toLowerCase()] ?? u.trim(), 16);

type Spot = { x: number; y: number };
type Drafted = { theme: string; places: (Spot & { id: string; kind: string; size: number; in_hand: boolean; inspect: string })[]; links: { from: string; to: string }[]; movers: { path: Spot[]; path_if_averted: Spot[] }[] };
/** Puts a drafted 2D view in order. Gemini says what is where, and code frames it, so every uploaded map reads the same way. */
export function frame(d: Drafted): { x: number; y: number; w: number } | null {
  const room = d.theme === 'room';
  // Panels and papers in front of the player become buttons. They aren't places on a map.
  const held = (p: Drafted['places'][number]) => p.in_hand || (room && !['control', 'office', 'launch_pad'].includes(p.kind)); d.places = d.places.filter((p) => !held(p) || p.inspect);
  const out = d.places.filter((p) => !held(p)); for (const p of d.places) if (held(p)) { p.x = 0; p.y = 0; }
  const shown = new Set(out.map((p) => p.id)); d.links = d.theme === 'grid' || room ? d.links.filter((l) => l.from !== l.to && shown.has(l.from) && shown.has(l.to)) : [];
  if (!out.length) return null;
  if (room) { for (const p of out) { p.size = p.kind === 'launch_pad' ? 34 : Math.min(20, Math.max(11, p.size)); p.x = Math.max(1, p.x); } return null; }
  const all: Spot[] = [...out, ...d.movers.flatMap((m) => [...m.path, ...m.path_if_averted])]; const range = (k: 'x' | 'y') => { const v = all.map((p) => p[k]); return [Math.min(...v), Math.max(...v)]; };
  const [x0, x1] = range('x'); const [y0, y1] = range('y'); const k = 44 / Math.max(x1 - x0, y1 - y0, 1); const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
  for (const p of all) { p.x = 50 + (p.x - cx) * k; p.y = 50 + (p.y - cy) * k; }
  for (const p of out) p.size = p.kind === 'city' ? Math.min(10, Math.max(4, p.size)) : 4;
  // Names need room, so nothing sits on top of its neighbor.
  for (let pass = 0; pass < 40; pass++) out.forEach((a, i) => { for (const b of out.slice(i + 1)) { const dx = (b.x - a.x) * 1.6 || 0.01; const dy = b.y - a.y || 0.01; const far = Math.hypot(dx, dy); if (far >= 6) continue; const push = (6.1 - far) / 2 / far; a.x -= (dx * push) / 1.6; b.x += (dx * push) / 1.6; a.y -= dy * push; b.y += dy * push; } });
  const now = { x: all.map((p) => p.x), y: all.map((p) => p.y) }; const [left, right, top, low] = [Math.min(...now.x), Math.max(...now.x), Math.min(...now.y), Math.max(...now.y)]; const w = Math.max(right - left, low - top) + 8;
  return { x: (left + right - w) / 2, y: (top + low - w) / 2, w };
}

/** Turns an accident report into a scenario. Gemini drafts, code checks, and a person approves. */
export async function forge(pages: string[], source: { url: string; id: string }, progress: Progress = () => {}): Promise<Forged> {
  const notes: string[] = [];
  const report = asInput(pages);

  // 1. Investigator: facts with exact quotes.
  progress('reading', `Reading ${pages.length} pages`);
  const found = await askJson({ schema: InvestigatorDraft, system: PROMPTS.investigator, input: report, level: 'high', timeoutMs: 200_000 });
  if (!found.enough_evidence) return { ok: false, why: 'This report doesn’t contain enough evidence to build a simulation.', missing: found.missing.slice(0, 6) };
  await fixQuotes(pages, report, found, notes);
  if (found.facts.length < 6) return { ok: false, why: 'Too few facts could be matched to exact words in this report.', missing: found.missing.slice(0, 6) };
  progress('reading', `${found.facts.length} facts matched word for word to the report`);

  // 2. Knowledge Auditor: who really knew what.
  progress('auditing', 'Checking who knew what');
  const facts = await audit(report, found, notes);
  const crew = found.crew.filter((c) => facts.some((f) => f.known_by.some((k) => k.crew === c.id))).slice(0, 5);
  if (crew.length < 2) return { ok: false, why: 'The report doesn’t say enough about what different people knew.', missing: ['What each person knew before the incident'] };

  // 3. Scenario Writer, then 4. Scene Builder. Both are held to the same checks as every built-in disaster.
  progress('writing', 'Writing the decisions and endings');
  const base = {
    format: 1 as const, id: source.id, title: cut(found.title, 80), industry: cut(found.industry, 40), date: cut(found.date, 40), place: cut(found.place, 80), hook: cut(found.hook, 220),
    source: { title: cut(found.report_title, 200), publisher: cut(found.publisher, 120), url: source.url, pages: pages.length, page_links: true },
    facts,
    crew: crew.map((c, i) => ({ id: c.id, job: cut(c.job, 60), place: cut(c.place, 80), manner: cut(c.manner, 200), voice: VOICES[i % VOICES.length] })),
    liberties: [
      'Gemini wrote these rules from the report. They show one way events could have gone, not what would certainly have happened.',
      'Positions marked as inferred were placed so the scene reads clearly.',
    ],
    review: { status: 'draft' as const, note: 'Built by Gemini from an uploaded report. Not yet reviewed by a person.' },
  };
  const known = JSON.stringify({
    player_job: found.player_job, play_starts: found.play_starts, disaster_at: found.disaster_at,
    crew: base.crew.map(({ id, job, place }) => ({ id, job, place })),
    facts: facts.map(({ id, statement, known_by, false_belief }) => ({ id, statement, known_by: known_by.map((k) => k.crew), false_belief })),
  });
  const writing = writeRules(report, known, base, found.player_job, progress);
  const view = await askJson({ schema: ViewChoice, system: PROMPTS.view, input: JSON.stringify({ title: found.title, facts: facts.map((f) => f.statement) }), level: 'minimal' });
  const rules = await writing;
  if (!rules.ok) return { ok: false, why: 'Marion couldn’t build rules for this report that pass its checks.', missing: rules.problems.slice(0, 5).map((p) => `${p.where}: ${p.what}`) };

  progress('building', view.view === '3d_site' ? 'Building the 3D site' : 'Building the 2D view');
  const built = await buildScene(view.view, pages, report, known, rules.scenario, notes, progress);
  if (!built.ok) return { ok: false, why: 'Marion couldn’t lay out a scene for this report that passes its checks.', missing: built.problems.slice(0, 5).map((p) => `${p.where}: ${p.what}`) };

  // 5. Test player: a fresh reader looks for giveaways, then every check runs once more.
  progress('testing', 'Looking for anything that gives the answer away');
  const scenario = await removeGiveaways(built.scenario, notes);
  const left = checkScenario(scenario, pages);
  if (left.length) return { ok: false, why: 'The finished simulation failed its last checks.', missing: left.slice(0, 5).map((p) => `${p.where}: ${p.what}`) };
  return { ok: true, scenario, notes };
}

async function fixQuotes(pages: string[], report: string, found: InvestigatorDraft, notes: string[]) {
  const rename = new Map<string, string>();
  for (const c of found.crew) { rename.set(c.id, slug(c.id)); c.id = slug(c.id); }
  const used = new Set<string>();
  found.facts = found.facts.slice(0, 20).filter((f) => {
    f.id = slug(f.id);
    f.known_by = [...new Set(f.known_by.map((k) => rename.get(k) ?? slug(k)))].filter((k) => found.crew.some((c) => c.id === k));
    return !used.has(f.id) && used.add(f.id);
  });
  /** Gemini sometimes cites the printed page number. If the exact words are elsewhere, code finds the real page. */
  const locate = (f: { page: number; quote: string }) => {
    if (quoteOnPage(pages, f.page, f.quote)) return true;
    const at = pages.findIndex((_, i) => quoteOnPage([pages[i]], 1, f.quote));
    if (at >= 0) f.page = at + 1;
    return at >= 0;
  };
  let bad = found.facts.filter((f) => !locate(f));
  if (bad.length) {
    const fixed = await askJson({
      schema: QuoteFixes, level: 'low', timeoutMs: 120_000,
      system: 'These quotes were not found word for word in the report. For each fact, copy 8 to 35 consecutive words from one page that support it, and give the page from the nearest [[PAGE n]] marker above. Leave a fact out if the report doesn’t support it.',
      input: `${JSON.stringify(bad.map(({ id, statement, page, quote }) => ({ id, statement, page, quote })))}\n\n${report}`,
    });
    for (const f of bad) Object.assign(f, fixed.facts.find((x) => x.id === f.id) ?? {});
    bad = bad.filter((f) => !locate(f));
  }
  for (const f of bad) notes.push(`Left out "${cut(f.statement, 90)}" because its quote could not be found in the report.`);
  found.facts = found.facts.filter((f) => !bad.includes(f) && f.quote.length <= 420 && f.statement.length <= 320);
}

async function audit(report: string, found: InvestigatorDraft, notes: string[]) {
  const claims = found.facts.filter((f) => f.known_by.length).map(({ id, statement, known_by }) => ({ fact: id, statement, crew: known_by }));
  const { checks } = await askJson({
    schema: AuditorDraft, system: PROMPTS.auditor, level: 'medium', timeoutMs: 200_000,
    input: `CREW: ${JSON.stringify(found.crew.map(({ id, job }) => ({ id, job })))}\nCLAIMS: ${JSON.stringify(claims)}\n\n${report}`,
  });
  let dropped = 0;
  const facts = found.facts.map((f) => ({
    ...f,
    known_by: f.known_by.flatMap<{ crew: string; basis: 'confirmed' | 'inferred' }>((crew) => {
      // A claim the auditor skipped is treated as unsupported.
      const verdict = checks.find((c) => slug(c.fact) === f.id && slug(c.crew) === crew)?.verdict;
      if (verdict === 'stated') return [{ crew, basis: 'confirmed' }];
      if (verdict === 'near_certain') return [{ crew, basis: 'inferred' }];
      dropped++;
      return [];
    }),
  }));
  if (dropped) notes.push(`Removed ${dropped} ${dropped === 1 ? 'claim' : 'claims'} about who knew what, because the report didn’t support ${dropped === 1 ? 'it' : 'them'}.`);
  return facts;
}

/** The smallest valid scene, used to test the rules before the real scene exists. */
const stubScene = (flag: string): Scene => ({
  view: '3d_site', time_of_day: 'day', moves: [], connections: [],
  objects: [0, 1, 2, 3].map((i) => ({ id: `stub_${i}`, part: 'tank', label: 'Tank', x: i * 10, y: 0, z: 0, w: 2, h: 2, d: 2, page: 0, quote: '', inspect: '', reveals: [], basis: 'inferred' })),
  hazard: { kind: 'gas', source: 'stub_0', flag, direction_deg: 0, reach_m: 10 },
});

type Base = Omit<Scenario, 'seat' | 'clock' | 'flags' | 'orders' | 'events' | 'endings' | 'history' | 'warning_signs' | 'scene'>;

async function writeRules(report: string, known: string, base: Base, job: string, progress: Progress): Promise<{ ok: true; scenario: Scenario } | { ok: false; problems: Problem[] }> {
  let feedback = '';
  let problems: Problem[] = [];
  for (let attempt = 1; attempt <= 4; attempt++) {
    const d = await askJson({ schema: WriterDraft, system: PROMPTS.writer, input: `${known}${feedback}\n\n${report}`, level: 'high', timeoutMs: 240_000 });
    const scenario = {
      ...base,
      seat: { job: cut(job, 80), brief: d.brief.slice(0, 4).map((b) => cut(b, 320)), goal: cut(d.goal, 200) },
      clock: { start: d.start_minute_of_day, length: d.length_minutes, seconds_per_minute: Math.round((330 / d.length_minutes) * 100) / 100 },
      flags: [...new Set([...d.flags, d.hazard_flag])],
      orders: d.orders.map((o) => ({ ...o, label: cut(o.label, 90), repeat_back: cut(o.repeat_back, 200), blocked: cut(o.blocked, 200), result: cut(o.result, 320) })),
      events: d.events.map(({ since_flag, since_minutes, ...e }) => ({ ...e, text: cut(e.text, 320), since: since_flag ? { flag: since_flag, minutes: since_minutes } : null })),
      endings: d.endings.map((e) => ({ ...e, title: cut(e.title, 90), text: cut(e.text, 700) })),
      history: d.history,
      warning_signs: d.warning_signs.slice(0, 5).map((w) => ({ ...w, text: cut(w.text, 200) })),
      scene: stubScene(d.hazard_flag),
    };
    problems = checkScenario(scenario);
    if (problems.length && process.env.FORGE_DEBUG) console.log(problems.slice(0, 12));
    if (!problems.length) return { ok: true, scenario: Scenario.parse(scenario) };
    progress('writing', `Fixing ${problems.length} ${problems.length === 1 ? 'problem' : 'problems'} the checks found`);
    feedback = `\n\nYour last rules failed these checks:\n${problems.slice(0, 20).map((p) => `- ${p.where}: ${p.what}`).join('\n')}\nYour last rules were:\n${JSON.stringify(d)}\nReturn the full corrected rules.`;
  }
  return { ok: false, problems };
}

async function buildScene(view: '3d_site' | '2d', pages: string[], report: string, known: string, scenario: Scenario, notes: string[], progress: Progress): Promise<{ ok: true; scenario: Scenario } | { ok: false; problems: Problem[] }> {
  const flag = (scenario.scene as any).hazard.flag as string;
  const calm = scenario.endings.find((e) => e.outcome === 'averted')!.when;
  const factIds = new Set(scenario.facts.map((f) => f.id));
  const real = (ids: string[]) => ids.filter((i) => factIds.has(i)).slice(0, 1);
  let feedback = '';
  let problems: Problem[] = [];
  for (let attempt = 1; attempt <= 4; attempt++) {
    const input = `${known}\nMinutes in the simulation: ${scenario.clock.length}${feedback}\n\n${report}`;
    let scene: unknown;
    if (view === '3d_site') {
      const d = await askJson({ schema: Scene3DDraft, system: PROMPTS.scene3d, input, level: 'medium', timeoutMs: 200_000 });
      for (const o of d.objects) {
        o.id = slug(o.id); o.label = cut(o.label, 70); o.inspect = cut(o.inspect, 320); o.reveals = o.inspect ? real(o.reveals) : [];
        // An object is confirmed only if code can find its quote.
        if (o.basis === 'confirmed' && !quoteOnPage(pages, o.page, o.quote)) { o.basis = 'inferred'; notes.push(`Marked "${o.label}" as inferred, because its quote could not be found.`); }
        if (o.basis === 'inferred') { o.page = 0; o.quote = ''; }
      }
      settle(d.objects);
      scene = { view, ...d, connections: d.connections.map((c) => ({ ...c, from: slug(c.from), to: slug(c.to) })), hazard: { ...d.hazard, source: slug(d.hazard.source), flag } };
    } else {
      const d = await askJson({ schema: Scene2DDraft, system: PROMPTS.scene2d, input, level: 'medium', timeoutMs: 200_000 });
      for (const p of d.places) p.id = slug(p.id); for (const l of d.links) { l.from = slug(l.from); l.to = slug(l.to); }
      const focus = frame(d);
      const lost = (b: boolean) => (b ? { all: [`flag:${flag}`], any: [], none: [] } : null);
      scene = {
        view, theme: d.theme, focus,
        places: d.places.map(({ lost_in_disaster, in_hand, ...p }) => ({ ...p, label: cut(p.label, 60), inspect: cut(p.inspect, 320), reveals: p.inspect ? real(p.reveals) : [], lost: lost(lost_in_disaster) })),
        links: d.links.map(({ lost_in_disaster, ...l }) => ({ ...l, id: slug(l.id), label: cut(l.label, 60), lost: lost(lost_in_disaster) })),
        movers: d.movers.map(({ path_if_averted, ...m }) => ({ ...m, id: slug(m.id), alternatives: path_if_averted.length > 1 ? [{ when: calm, path: path_if_averted }] : [] })),
        gauges: d.gauges.map(({ danger_below, danger_above, ...g }) => ({ ...g, rate: null, id: slug(g.id), label: cut(g.label, 40), unit: unit(g.unit), inspect: cut(g.inspect, 320), reveals: g.inspect ? real(g.reveals) : [], danger: { below: danger_below, above: danger_above } })),
        hazard: { kind: d.hazard_kind, flag },
      };
    }
    problems = checkScenario({ ...scenario, scene }, pages);
    // Looking around must never be enough to win. If it is, the clues go back to the people who knew them.
    if (problems.length && problems.every((p) => p.where === 'scene')) {
      const plain = structuredClone(scene) as any; for (const o of [...(plain.objects ?? []), ...(plain.places ?? []), ...(plain.gauges ?? [])]) o.reveals = [];
      if (!checkScenario({ ...scenario, scene: plain }, pages).length) { scene = plain; problems = []; }
    }
    if (problems.length && process.env.FORGE_DEBUG) console.log(problems.slice(0, 5));
    if (!problems.length) return { ok: true, scenario: Scenario.parse({ ...scenario, scene }) };
    progress('building', `Fixing ${problems.length} ${problems.length === 1 ? 'problem' : 'problems'} in the scene`);
    feedback = `\n\nYour last scene failed these checks:\n${problems.slice(0, 20).map((p) => `- ${p.where}: ${p.what}`).join('\n')}\nYour last scene was:\n${JSON.stringify(scene)}\nReturn the full corrected scene.`;
  }
  return { ok: false, problems };
}

async function removeGiveaways(scenario: Scenario, notes: string[]): Promise<Scenario> {
  const s = structuredClone(scenario);
  const lines = [...inspectables(s).map((o) => ({ id: o.id, text: o.label })), ...s.orders.map((o) => ({ id: o.id, text: o.label }))];
  const d = await askJson({ schema: GiveawayDraft, system: PROMPTS.giveaway, input: JSON.stringify({ brief: s.seat.brief, lines }), level: 'low' });
  for (const g of d.giveaways) {
    const target = inspectables(s).find((o) => o.id === g.id) ?? s.orders.find((o) => o.id === g.id);
    if (!target || g.replacement.length < 4) continue;
    notes.push(`Renamed "${target.label}" to "${cut(g.replacement, 60)}", because it gave the answer away.`);
    target.label = cut(g.replacement, 60);
  }
  return s;
}
