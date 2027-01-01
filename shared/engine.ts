import type { Condition, Ending, Scenario } from './scenario.ts';

/**
 * The World Engine. It owns the clock, the hazards and the ending, and it contains no AI.
 * The same scenario and the same actions always give the same result, however the time between
 * them is split up, so any run can be replayed from its log.
 */

export type Action =
  /** A crew member said something. Only facts that person really has are accepted. */
  | { type: 'heard'; crew: string; facts: string[] }
  /** The player passed facts on to a crew member. */
  | { type: 'told'; crew: string; facts: string[] }
  | { type: 'inspected'; object: string }
  | { type: 'propose'; order: string }
  | { type: 'confirm' }
  | { type: 'cancel' }
  /** Time passing with nothing else happening. */
  | { type: 'wait' };

export type LogEntry = { minute: number; action: Action };

export type Moment = {
  minute: number;
  kind: 'event' | 'order' | 'learned' | 'told' | 'ending';
  id: string;
  text: string;
  sound: string;
  crew?: string;
};

export type World = {
  minute: number;
  /** Flag name to the minute it turned on. */
  flags: Record<string, number>;
  /** Fact to how the player found it. */
  learned: Record<string, { minute: number; from: string }>;
  /** `crew:fact` to the minute the player passed it on. */
  told: Record<string, number>;
  fired: string[];
  done: string[];
  pending: { order: string; minute: number } | null;
  /** Orders being carried out, with the minute each one finishes. */
  working: { order: string; finishes: number }[];
  moments: Moment[];
  ending: string | null;
};

export type Result = { world: World; ok: boolean; why: string };

const round = (n: number) => Math.round(n * 1000) / 1000;

export function begin(): World {
  return { minute: 0, flags: {}, learned: {}, told: {}, fired: [], done: [], pending: null, working: [], moments: [], ending: null };
}

function holds(world: World, atom: string): boolean {
  const [kind, a, b] = atom.split(':');
  if (kind === 'flag') return a in world.flags;
  if (kind === 'learned') return a in world.learned;
  return `${a}:${b}` in world.told;
}

export function met(world: World, c: Condition): boolean {
  return c.all.every((a) => holds(world, a)) && (c.any.length === 0 || c.any.some((a) => holds(world, a))) && !c.none.some((a) => holds(world, a));
}

function setFlags(world: World, sets: string[], clears: string[]) {
  for (const f of clears) delete world.flags[f];
  for (const f of sets) if (!(f in world.flags)) world.flags[f] = world.minute;
}

function learn(scenario: Scenario, world: World, facts: string[], from: string) {
  for (const id of facts) {
    const fact = scenario.facts.find((f) => f.id === id);
    if (!fact || id in world.learned) continue;
    world.learned[id] = { minute: world.minute, from };
    world.moments.push({ minute: world.minute, kind: 'learned', id, text: fact.statement, sound: 'none', crew: from });
  }
}

function finish(scenario: Scenario, world: World) {
  // The checks require the last ending to have no conditions, so one always matches.
  const ending = (scenario.endings.find((e) => met(world, e.when)) ?? scenario.endings.at(-1)) as Ending;
  world.ending = ending.id;
  world.pending = null;
  world.moments.push({ minute: world.minute, kind: 'ending', id: ending.id, text: ending.title, sound: ending.outcome === 'averted' ? 'calm' : 'none' });
}

/** Moves time forward, carrying out everything due on the way in the order it falls due. */
function advance(scenario: Scenario, world: World, to: number) {
  const target = Math.min(to, scenario.clock.length);
  while (!world.ending) {
    let due: { at: number; run: () => void } | null = null;
    const consider = (at: number, run: () => void) => {
      if (at <= target && (!due || at < due.at)) due = { at, run };
    };
    for (const job of world.working) {
      consider(job.finishes, () => {
        const order = scenario.orders.find((o) => o.id === job.order)!;
        world.working = world.working.filter((w) => w !== job);
        world.done.push(order.id);
        setFlags(world, order.sets, order.clears);
        world.moments.push({ minute: world.minute, kind: 'order', id: order.id, text: order.result, sound: 'radio', crew: order.to });
        learn(scenario, world, order.reveals, order.to);
      });
    }
    for (const e of scenario.events) {
      if (world.fired.includes(e.id) || !met(world, e.when)) continue;
      let at = Math.max(world.minute, e.minute);
      if (e.since) {
        if (!(e.since.flag in world.flags)) continue;
        at = Math.max(at, world.flags[e.since.flag] + e.since.minutes);
      }
      consider(round(at), () => {
        world.fired.push(e.id);
        setFlags(world, e.sets, e.clears);
        if (e.text) world.moments.push({ minute: world.minute, kind: 'event', id: e.id, text: e.text, sound: e.sound });
        if (e.final) finish(scenario, world);
      });
    }
    if (!due) break;
    const next = due as { at: number; run: () => void };
    world.minute = Math.max(world.minute, next.at);
    next.run();
  }
  if (!world.ending) {
    world.minute = Math.max(world.minute, target);
    if (world.minute >= scenario.clock.length) finish(scenario, world);
  }
}

export function canKnow(scenario: Scenario, world: World, crew: string, factId: string): boolean {
  const fact = scenario.facts.find((f) => f.id === factId);
  return !!fact && (fact.known_by.some((k) => k.crew === crew) || `${crew}:${factId}` in world.told);
}

/** Applies one action at a minute. Returns a new world and never changes the one passed in. */
export function act(scenario: Scenario, before: World, minute: number, action: Action): Result {
  const world: World = structuredClone(before);
  advance(scenario, world, round(Math.max(minute, world.minute)));
  const no = (why: string): Result => ({ world, ok: false, why });
  const yes = (): Result => ({ world, ok: true, why: '' });
  if (action.type === 'wait') return yes();
  if (world.ending) return no('The simulation is over.');

  switch (action.type) {
    case 'heard': {
      const allowed = action.facts.filter((f) => canKnow(scenario, world, action.crew, f));
      learn(scenario, world, allowed, action.crew);
      return allowed.length === action.facts.length ? yes() : no('That person could not have known it.');
    }
    case 'told': {
      if (!scenario.crew.some((c) => c.id === action.crew)) return no('There is no such person on this crew.');
      // You can only pass on what you have found out.
      const known = action.facts.filter((f) => f in world.learned);
      for (const f of known) {
        const key = `${action.crew}:${f}`;
        if (key in world.told || scenario.facts.find((x) => x.id === f)!.known_by.some((k) => k.crew === action.crew)) continue;
        world.told[key] = world.minute;
        world.moments.push({ minute: world.minute, kind: 'told', id: f, text: scenario.facts.find((x) => x.id === f)!.statement, sound: 'none', crew: action.crew });
      }
      return known.length === action.facts.length ? yes() : no('You have not found that out yet.');
    }
    case 'inspected': {
      const found = inspectables(scenario).find((o) => o.id === action.object);
      if (!found || !found.inspect) return no('There is nothing to inspect there.');
      learn(scenario, world, found.reveals, 'you');
      return yes();
    }
    case 'propose': {
      const order = scenario.orders.find((o) => o.id === action.order);
      if (!order) return no('That is not something this crew can do.');
      if (world.done.includes(order.id) || world.working.some((w) => w.order === order.id)) return no('That order has already been given.');
      if (!met(world, order.when)) return no(order.blocked || 'That can’t be done yet.');
      world.pending = { order: order.id, minute: world.minute };
      return yes();
    }
    case 'confirm': {
      if (!world.pending) return no('There is no order waiting to be confirmed.');
      const order = scenario.orders.find((o) => o.id === world.pending!.order)!;
      world.pending = null;
      // The world may have changed between the order and the confirmation.
      if (!met(world, order.when)) return no(order.blocked || 'That can’t be done any more.');
      world.working.push({ order: order.id, finishes: round(world.minute + order.minutes) });
      advance(scenario, world, world.minute);
      return yes();
    }
    case 'cancel':
      world.pending = null;
      return yes();
  }
}

export type Inspectable = { id: string; label: string; inspect: string; reveals: string[] };

export function inspectables(s: Pick<Scenario, 'scene'>): Inspectable[] {
  return s.scene.view === '3d_site' ? s.scene.objects : [...s.scene.places, ...s.scene.gauges];
}

/** Rebuilds a run from its log. */
export function replay(scenario: Scenario, log: LogEntry[]): World {
  return log.reduce((w, entry) => act(scenario, w, entry.minute, entry.action).world, begin());
}

/** Plays the scenario to the end with the given orders, each confirmed at once. */
export function playOut(scenario: Scenario, orders: { minute: number; order: string }[], setup: (w: World) => void = () => {}): World {
  let world = begin();
  setup(world);
  for (const { minute, order } of [...orders].sort((a, b) => a.minute - b.minute)) {
    world = act(scenario, world, minute, { type: 'propose', order }).world;
    world = act(scenario, world, minute, { type: 'confirm' }).world;
  }
  return act(scenario, world, scenario.clock.length, { type: 'wait' }).world;
}
