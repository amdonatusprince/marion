import { z } from 'zod';

/**
 * One scenario format for every disaster. Built-in and uploaded scenarios use the same file,
 * so a new disaster is new data and not new code.
 */

const id = z.string().regex(/^[a-z][a-z0-9_]{1,40}$/, 'use lowercase letters, numbers and underscores');

/**
 * A condition is three lists of plain statements about the world:
 *   flag:<flag>             the flag is on
 *   learned:<fact>          the player has found this fact
 *   told:<crew>:<fact>      the player has told this crew member the fact
 */
export const Atom = z.string().regex(/^(flag:[a-z0-9_]+|learned:[a-z0-9_]+|told:[a-z0-9_]+:[a-z0-9_]+)$/);
export const Condition = z.object({
  all: z.array(Atom).default([]),
  any: z.array(Atom).default([]),
  none: z.array(Atom).default([]),
});
export type Condition = z.infer<typeof Condition>;

export const Basis = z.enum(['confirmed', 'inferred']);
export type Basis = z.infer<typeof Basis>;

export const Fact = z.object({
  id,
  /** What was true, in one plain sentence, written as it stood before the accident. */
  statement: z.string().min(8).max(320),
  page: z.number().int().positive(),
  quote: z.string().min(12).max(420),
  /** Who knew it at the time. `confirmed` means the report says so. */
  known_by: z.array(z.object({ crew: id, basis: Basis })),
  /** True for something a crew member believed that was wrong. */
  false_belief: z.boolean().default(false),
});
export type Fact = z.infer<typeof Fact>;

export const Crew = z.object({
  id,
  job: z.string().min(3).max(60),
  place: z.string().min(2).max(80),
  manner: z.string().max(200),
  voice: z.string().max(30),
});
export type Crew = z.infer<typeof Crew>;

export const Order = z.object({
  id,
  label: z.string().min(4).max(90),
  to: id,
  repeat_back: z.string().min(4).max(200),
  when: Condition,
  /** Said when the order can't be carried out yet. */
  blocked: z.string().max(200).default(''),
  minutes: z.number().min(0).max(240),
  sets: z.array(id).default([]),
  clears: z.array(id).default([]),
  result: z.string().min(4).max(320),
  /** Facts the player learns from carrying the order out. */
  reveals: z.array(id).default([]),
});
export type Order = z.infer<typeof Order>;

export const Sound = z.enum(['none', 'radio', 'alarm', 'hiss', 'power_down', 'impact', 'engine_out', 'warning', 'calm']);

export const WorldEvent = z.object({
  id,
  /** Earliest minute it can happen. */
  minute: z.number().min(0),
  /** If set, it also waits this long after the flag turned on. */
  since: z.object({ flag: id, minutes: z.number().min(0) }).nullable().default(null),
  when: Condition,
  sets: z.array(id).default([]),
  clears: z.array(id).default([]),
  text: z.string().max(320),
  sound: Sound.default('none'),
  /** Ends the simulation. */
  final: z.boolean().default(false),
});
export type WorldEvent = z.infer<typeof WorldEvent>;

export const Ending = z.object({
  id,
  title: z.string().min(3).max(90),
  outcome: z.enum(['historical', 'reduced', 'averted']),
  when: Condition,
  text: z.string().min(10).max(700),
  /** Facts from the report that support this ending. */
  support: z.array(id),
});
export type Ending = z.infer<typeof Ending>;

const inspectable = {
  /** What the player reads on inspecting it. Empty means it is only scenery. */
  inspect: z.string().max(320).default(''),
  reveals: z.array(id).default([]),
  basis: Basis,
};

export const PARTS = [
  'building', 'control_room', 'platform', 'ladder', 'pipe_rack', 'flange', 'valve', 'tag', 'lock', 'vessel', 'column',
  'reactor', 'tank', 'pump', 'exchanger', 'vent_stack', 'gas_detector', 'alarm_horn', 'console', 'vehicle', 'barrier',
  'assembly_point', 'crew_marker',
] as const;

export const SceneObject = z.object({
  id,
  part: z.enum(PARTS),
  label: z.string().max(70),
  /** Meters. y is the height of the base. */
  x: z.number(), y: z.number(), z: z.number(),
  w: z.number().positive(), h: z.number().positive(), d: z.number().positive(),
  /** Page that gives the position, or 0 when it was placed only so the scene reads clearly. */
  page: z.number().int().min(0),
  quote: z.string().max(420).default(''),
  ...inspectable,
});
export type SceneObject = z.infer<typeof SceneObject>;

export const Scene3D = z.object({
  view: z.literal('3d_site'),
  time_of_day: z.enum(['day', 'dusk', 'night']),
  objects: z.array(SceneObject).min(4).max(60),
  connections: z.array(z.object({ from: id, to: id, kind: z.enum(['pipe', 'cable', 'walkway']) })),
  /** People and things that walk somewhere when a condition becomes true. The first that holds is used. */
  moves: z.array(z.object({
    object: id, when: Condition,
    path: z.array(z.object({ x: z.number(), y: z.number(), z: z.number() })).min(1).max(8),
  })).max(30).default([]),
  hazard: z.object({
    kind: z.enum(['gas', 'fire', 'explosion']),
    source: id,
    /** The flag that starts it. */
    flag: id,
    direction_deg: z.number(),
    reach_m: z.number().positive().max(400),
  }),
});
export type Scene3D = z.infer<typeof Scene3D>;

const Key = z.object({ minute: z.number().min(0), value: z.number() });
const Waypoint = z.object({ minute: z.number().min(0), x: z.number(), y: z.number() });

export const Scene2D = z.object({
  view: z.literal('2d'),
  theme: z.enum(['grid', 'sea', 'air', 'room']),
  /** Real coastlines and borders, for the built-in scenes that have them. */
  backdrop: z.enum(['northeast', 'singapore', 'portland']).nullable().default(null),
  /** The part of the map shown during play: its top left corner and how wide it is. The view pulls back to the whole map at the end. */
  focus: z.object({ x: z.number(), y: z.number(), w: z.number().positive() }).nullable().default(null),
  /** All positions run from 0 to 100, left to right and top to bottom. */
  places: z.array(z.object({
    id, label: z.string().max(60),
    kind: z.enum(['city', 'plant', 'control', 'ship', 'aircraft', 'airport', 'launch_pad', 'office', 'instrument', 'land']),
    x: z.number().min(0).max(100), y: z.number().min(0).max(100),
    size: z.number().min(1).max(40).default(4),
    /** When this holds, the player can see that the place is dark or dead. */
    lost: Condition.nullable().default(null),
    ...inspectable,
  })).max(60),
  links: z.array(z.object({
    id, from: id, to: id, label: z.string().max(60).default(''),
    /** The map shows what people believe, so a dead line can look fine until the player learns about it. */
    lost: Condition.nullable().default(null),
  })).max(80),
  movers: z.array(z.object({
    id, label: z.string().max(60),
    kind: z.enum(['ship', 'warship', 'aircraft']),
    path: z.array(Waypoint).min(2),
    /** The first alternative whose condition holds replaces the path. */
    alternatives: z.array(z.object({ when: Condition, path: z.array(Waypoint).min(2) })).default([]),
  })).max(8),
  gauges: z.array(z.object({
    id, label: z.string().max(40), unit: z.string().max(16),
    min: z.number(), max: z.number(),
    /** The side of this value that is dangerous. */
    danger: z.object({ below: z.number().nullable(), above: z.number().nullable() }),
    keys: z.array(Key).min(1),
    alternatives: z.array(z.object({ when: Condition, keys: z.array(Key).min(1) })).default([]),
    /** Once the player works out how fast it is used up, the gauge also shows the minutes left. */
    rate: z.object({ when: Condition, per_minute: z.number().positive() }).nullable().default(null),
    ...inspectable,
  })).max(6),
  hazard: z.object({ kind: z.enum(['blackout', 'collision', 'fuel', 'launch', 'flood']), flag: id }),
});
export type Scene2D = z.infer<typeof Scene2D>;

export const Scene = z.discriminatedUnion('view', [Scene3D, Scene2D]);
export type Scene = z.infer<typeof Scene>;

export const Scenario = z.object({
  format: z.literal(1),
  id,
  title: z.string().min(3).max(80),
  industry: z.string().min(3).max(40),
  date: z.string().max(40),
  place: z.string().max(80),
  hook: z.string().max(220),
  source: z.object({
    title: z.string().max(200), publisher: z.string().max(120),
    url: z.string().max(400), pages: z.number().int().positive(),
    /** True when the link opens at a page, as a PDF does. */
    page_links: z.boolean().default(true),
  }),
  seat: z.object({ job: z.string().max(80), brief: z.array(z.string().max(320)).min(1).max(5), goal: z.string().max(200) }),
  clock: z.object({
    /** Minutes after midnight when play begins. */
    start: z.number().int().min(0).max(1439),
    /** Length of the simulation in world minutes. */
    length: z.number().positive().max(600),
    /** How many real seconds one world minute lasts. */
    seconds_per_minute: z.number().positive().max(120),
  }),
  facts: z.array(Fact).min(4).max(40),
  crew: z.array(Crew).min(2).max(6),
  flags: z.array(id).max(40),
  orders: z.array(Order).min(3).max(16),
  events: z.array(WorldEvent).min(1).max(30),
  endings: z.array(Ending).min(2).max(8),
  /** What was really ordered, and when. Playing it must end the way it really ended. */
  history: z.array(z.object({ minute: z.number().min(0), order: id })),
  /** What was changed or simplified to make this playable. Shown in the debrief. */
  liberties: z.array(z.string().max(240)).max(8).default([]),
  warning_signs: z.array(z.object({ text: z.string().max(200), fact: id })).min(1).max(6),
  scene: Scene,
  review: z.object({
    status: z.enum(['draft', 'approved']),
    note: z.string().max(300),
  }),
});
export type Scenario = z.infer<typeof Scenario>;

/** The crew member's own facts. This is the only thing a crew member is ever given. */
export function factsKnownBy(scenario: Scenario, crewId: string): Fact[] {
  return scenario.facts.filter((f) => f.known_by.some((k) => k.crew === crewId));
}

/** What the home page needs to list a disaster. */
export function card(s: Scenario) {
  return {
    id: s.id, title: s.title, industry: s.industry, date: s.date, place: s.place, hook: s.hook,
    view: s.scene.view, seat: s.seat.job, review: s.review,
  };
}
export type Card = ReturnType<typeof card>;

export function clockLabel(startMinute: number, elapsed: number): string {
  const t = Math.floor(startMinute + elapsed + 1e-6) % 1440;
  const h = Math.floor(t / 60);
  return `${h % 12 || 12}:${String(t % 60).padStart(2, '0')} ${h < 12 ? 'a.m.' : 'p.m.'}`;
}
