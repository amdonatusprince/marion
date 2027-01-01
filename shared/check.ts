import { act, begin, inspectables, playOut, type World } from './engine.ts';
import { Scenario, type Condition, type Scene3D } from './scenario.ts';

/**
 * Every scenario, built-in or uploaded, must pass these checks before anyone can play it.
 * Each problem names the exact place, so it can be sent back to Gemini or shown to a reviewer.
 */

export type Problem = { where: string; what: string };
export type Pages = string[];

/** Letters and digits only, so line breaks, hyphens and quote marks in a PDF don't matter. */
export const squash = (s: string) => s.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '');

/** A quote counts only if its exact words are on the stated page, or run over the edge of it. */
export function quoteOnPage(pages: Pages, page: number, quote: string): boolean {
  const q = squash(quote);
  if (q.length < 10 || page < 1 || page > pages.length) return false;
  return squash(pages.slice(Math.max(0, page - 2), page + 1).join(' ')).includes(q);
}

/** Words that would tell the player what is about to happen. */
const SPOILERS = /\b(misplaced|mistaken(ly)?|wrong(ly)?|incorrect(ly)?|fatal(ly)?|victims?|injured|killed|died|deceased|doomed|accident|disaster|explosion|release point|release source|leak source|failed|ill-fated)\b/i;

export function checkScenario(input: unknown, pages?: Pages): Problem[] {
  const parsed = Scenario.safeParse(input);
  if (!parsed.success) {
    return parsed.error.issues.slice(0, 40).map((i) => ({ where: i.path.join('.') || 'scenario', what: i.message }));
  }
  const s = parsed.data;
  const problems: Problem[] = [];
  const add = (where: string, what: string) => problems.push({ where, what });

  const facts = new Set(s.facts.map((f) => f.id));
  const crew = new Set(s.crew.map((c) => c.id));
  const flags = new Set(s.flags);
  const orders = new Set(s.orders.map((o) => o.id));

  for (const [name, list] of Object.entries({
    facts: s.facts, crew: s.crew, orders: s.orders, events: s.events, endings: s.endings, 'scene objects': inspectables(s),
  })) {
    const seen = new Set<string>();
    for (const { id } of list) {
      if (seen.has(id)) add(name, `"${id}" is used twice`);
      seen.add(id);
    }
  }

  const condition = (where: string, c: Condition) => {
    for (const atom of [...c.all, ...c.any, ...c.none]) {
      const [kind, a, b] = atom.split(':');
      if (kind === 'flag' && !flags.has(a)) add(where, `flag "${a}" is not listed in flags`);
      if (kind === 'learned' && !facts.has(a)) add(where, `fact "${a}" does not exist`);
      if (kind === 'told' && !crew.has(a)) add(where, `crew member "${a}" does not exist`);
      if (kind === 'told' && !facts.has(b)) add(where, `fact "${b}" does not exist`);
    }
  };
  const refs = (where: string, ids: string[], known: Set<string>, kind: string) => {
    for (const i of ids) if (!known.has(i)) add(where, `${kind} "${i}" does not exist`);
  };

  for (const f of s.facts) {
    refs(`facts.${f.id}`, f.known_by.map((k) => k.crew), crew, 'crew member');
    if (pages && !quoteOnPage(pages, f.page, f.quote)) add(`facts.${f.id}`, `the quote is not on page ${f.page} of the report`);
    if (f.page > s.source.pages) add(`facts.${f.id}`, `page ${f.page} is past the end of the report`);
  }
  for (const c of s.crew) {
    if (!s.facts.some((f) => f.known_by.some((k) => k.crew === c.id))) add(`crew.${c.id}`, 'knows nothing, so there is no reason to talk to them');
  }
  for (const o of s.orders) {
    const at = `orders.${o.id}`;
    refs(at, [o.to], crew, 'crew member');
    refs(at, [...o.sets, ...o.clears], flags, 'flag');
    refs(at, o.reveals, facts, 'fact');
    condition(at, o.when);
    if (SPOILERS.test(o.label)) add(at, `the label "${o.label}" gives the answer away`);
  }
  for (const e of s.events) {
    const at = `events.${e.id}`;
    refs(at, [...e.sets, ...e.clears, ...(e.since ? [e.since.flag] : [])], flags, 'flag');
    condition(at, e.when);
    if (e.minute > s.clock.length) add(at, 'happens after the simulation ends');
  }
  for (const e of s.endings) {
    const at = `endings.${e.id}`;
    refs(at, e.support, facts, 'fact');
    condition(at, e.when);
    if (e.outcome !== 'historical' && e.support.length === 0) add(at, 'changes history without a fact from the report to support it');
  }
  const last = s.endings.at(-1)!;
  if (last.when.all.length + last.when.any.length + last.when.none.length > 0) add(`endings.${last.id}`, 'the last ending must have no conditions, so that every run has an ending');
  refs('history', s.history.map((h) => h.order), orders, 'order');
  refs('warning_signs', s.warning_signs.map((w) => w.fact), facts, 'fact');

  for (const line of s.seat.brief) if (SPOILERS.test(line)) add('seat.brief', `"${line.match(SPOILERS)![0]}" gives the answer away`);
  for (const o of inspectables(s)) {
    refs(`scene.${o.id}`, o.reveals, facts, 'fact');
    if (SPOILERS.test(o.label)) add(`scene.${o.id}`, `the label "${o.label}" gives the answer away`);
    if (o.reveals.length && !o.inspect) add(`scene.${o.id}`, 'reveals a fact but has nothing to read');
  }
  if (s.scene.view === '3d_site') problems.push(...checkScene3D(s.scene, flags, pages));
  else {
    const places = new Set(s.scene.places.map((p) => p.id));
    for (const l of s.scene.links) refs(`scene.${l.id}`, [l.from, l.to], places, 'place');
    for (const x of [...s.scene.places, ...s.scene.links]) if (x.lost) condition(`scene.${x.id}`, x.lost);
    for (const m of [...s.scene.movers, ...s.scene.gauges]) for (const a of m.alternatives) condition(`scene.${m.id}`, a.when);
    for (const g of s.scene.gauges) if (g.rate) condition(`scene.${g.id}`, g.rate.when);
    refs('scene.hazard', [s.scene.hazard.flag], flags, 'flag');
  }

  // Playing a broken scenario would only repeat the problems above.
  return problems.length ? problems : playChecks(s).problems;
}

/** Thin or flat parts that are expected to touch others. */
export const SOFT = new Set(['tag', 'lock', 'crew_marker', 'assembly_point', 'platform', 'building', 'pipe_rack', 'control_room', 'console', 'ladder', 'barrier']);

function checkScene3D(scene: Scene3D, flags: Set<string>, pages?: Pages): Problem[] {
  const problems: Problem[] = [];
  const ids = new Set(scene.objects.map((o) => o.id));
  for (const c of scene.connections) for (const e of [c.from, c.to]) if (!ids.has(e)) problems.push({ where: 'scene.connections', what: `object "${e}" does not exist` });
  for (const m of scene.moves) if (!ids.has(m.object)) problems.push({ where: 'scene.moves', what: `object "${m.object}" does not exist` });
  if (!ids.has(scene.hazard.source)) problems.push({ where: 'scene.hazard', what: `object "${scene.hazard.source}" does not exist` });
  if (!flags.has(scene.hazard.flag)) problems.push({ where: 'scene.hazard', what: `flag "${scene.hazard.flag}" is not listed in flags` });
  for (const o of scene.objects) {
    if (Math.abs(o.x) > 110 || Math.abs(o.z) > 110 || o.y < -1 || o.y > 60) problems.push({ where: `scene.${o.id}`, what: 'is outside the site' });
    if (pages && o.basis === 'confirmed' && !quoteOnPage(pages, o.page, o.quote)) problems.push({ where: `scene.${o.id}`, what: `is marked confirmed, but its quote is not on page ${o.page}` });
  }
  const solid = scene.objects.filter((o) => !SOFT.has(o.part));
  solid.forEach((a, i) => {
    for (const b of solid.slice(i + 1)) {
      const apart = Math.abs(a.x - b.x) >= (a.w + b.w) / 2 - 0.05 || Math.abs(a.z - b.z) >= (a.d + b.d) / 2 - 0.05 || a.y >= b.y + b.h - 0.05 || b.y >= a.y + a.h - 0.05;
      if (!apart) problems.push({ where: `scene.${a.id}`, what: `takes up the same space as "${b.id}"` });
    }
  });
  return problems;
}

/** A small seeded generator, so the test player makes the same choices every time. */
function dice(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type PlayReport = { problems: Problem[]; runs: number; endings: Record<string, number>; winning: string[] };

const knowEverything = (s: Scenario) => (w: World) => {
  for (const f of s.facts) {
    w.learned[f.id] = { minute: 0, from: 'test' };
    for (const c of s.crew) w.told[`${c.id}:${f.id}`] = 0;
  }
};

/** The test player. It plays the scenario many ways and reports what a person would run into. */
export function playChecks(s: Scenario, runs = 1500): PlayReport {
  const problems: Problem[] = [];
  const outcome = (w: World) => s.endings.find((e) => e.id === w.ending)!.outcome;
  const endings: Record<string, number> = Object.fromEntries(s.endings.map((e) => [e.id, 0]));
  const count = (w: World) => (endings[w.ending!]++, w);

  if (outcome(count(playOut(s, s.history))) !== 'historical') problems.push({ where: 'history', what: 'making the real decisions does not lead to the real outcome' });
  if (outcome(count(playOut(s, []))) !== 'historical') problems.push({ where: 'history', what: 'doing nothing does not lead to the real outcome' });

  // Every order of up to three steps, each given as soon as the one before it is finished.
  const ids = s.orders.map((o) => o.id);
  const minutes = new Map(s.orders.map((o) => [o.id, o.minutes]));
  const sequences: string[][] = ids.flatMap((a) => [[a], ...ids.filter((b) => b !== a).flatMap((b) => [[a, b], ...ids.filter((c) => c !== a && c !== b && ids.length <= 12).map((c) => [a, b, c])])]);
  const timed = (seq: string[]) => {
    let at = 0.5;
    return seq.map((order) => { const entry = { minute: at, order }; at += minutes.get(order)! + 0.1; return entry; });
  };
  let winning: string[] = [];
  const mute: Scenario = { ...s, orders: s.orders.map((o) => ({ ...o, reveals: [] })) };
  let blind: string[] = [];
  let silent: string[] = [];
  /** The player has clicked everything there is to click, and asked nobody anything. */
  const lookOnly = (w: World) => { for (const o of inspectables(s)) for (const f of o.reveals) w.learned[f] = { minute: 0, from: 'you' }; };
  for (const seq of sequences) {
    const plan = timed(seq);
    const informed = count(playOut(s, plan, knowEverything(s)));
    if (!winning.length && outcome(informed) === 'averted') winning = seq;
    if (!blind.length && outcome(playOut(mute, plan)) === 'averted') blind = seq;
    if (!silent.length && outcome(playOut(mute, plan, lookOnly)) === 'averted') silent = seq;
    if (winning.length && blind.length && silent.length) break;
  }
  if (!winning.length) problems.push({ where: 'endings', what: 'no set of up to three orders can prevent the disaster, even when the player knows everything' });
  if (blind.length) problems.push({ where: 'orders', what: `the disaster can be prevented without finding anything out: ${blind.join(', then ')}` });
  else if (silent.length) problems.push({ where: 'scene', what: `the disaster can be prevented without talking to anyone. Inspecting the scene reveals everything needed for: ${silent.join(', then ')}. Let a crew member hold at least one of those facts instead` });

  const roll = dice(7);
  for (let i = 0; i < runs; i++) {
    let w = begin();
    let minute = 0;
    for (let step = 0; step < 14 && !w.ending; step++) {
      minute += roll() * (s.clock.length / 7);
      const c = s.crew[Math.floor(roll() * s.crew.length)];
      const pick = roll();
      const fact = s.facts[Math.floor(roll() * s.facts.length)].id;
      if (pick < 0.4) w = act(s, w, minute, { type: 'heard', crew: c.id, facts: [fact] }).world;
      else if (pick < 0.55) w = act(s, w, minute, { type: 'told', crew: c.id, facts: Object.keys(w.learned).slice(0, 3) }).world;
      else if (pick < 0.65) {
        const o = inspectables(s);
        w = act(s, w, minute, { type: 'inspected', object: o[Math.floor(roll() * o.length)].id }).world;
      } else {
        w = act(s, w, minute, { type: 'propose', order: ids[Math.floor(roll() * ids.length)] }).world;
        w = act(s, w, minute, { type: roll() < 0.9 ? 'confirm' : 'cancel' }).world;
      }
    }
    count(act(s, w, s.clock.length, { type: 'wait' }).world);
  }
  for (const e of s.endings) if (!endings[e.id]) problems.push({ where: `endings.${e.id}`, what: `was never reached in ${runs} test runs` });
  return { problems, runs, endings, winning };
}
