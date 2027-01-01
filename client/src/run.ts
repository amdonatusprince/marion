import { useSyncExternalStore } from 'react';
import { act, begin, type Action, type LogEntry, type Moment, type World } from '../../shared/engine.ts';
import { clockLabel, type Scenario } from '../../shared/scenario.ts';
import { api, type CallInfo } from './api.ts';

export type Line = { id: number; who: 'player' | 'crew'; text: string; minute: number; corrected?: boolean };
/** 'show' is the home page, where the disaster runs by itself. */
export type Phase = 'brief' | 'live' | 'ending' | 'debrief' | 'show';

/** Adding ?pace=10 to the address runs the clock ten times faster. It helps when testing or recording. */
const PACE = Math.min(60, Math.max(0.25, Number(new URLSearchParams(location.search).get('pace')) || 1));

/** One play-through. It keeps the clock, sends every action to the World Engine and holds the radio talk. */
export class Run {
  world: World = begin();
  log: LogEntry[] = [];
  phase: Phase = 'brief';
  crew: string;
  talk: Record<string, Line[]> = {};
  /** The crew member whose answer is on its way. */
  waiting: string | null = null;
  news: (Moment & { look?: boolean })[] = [];
  error = '';
  /** Runs the clock at half speed, for anyone who wants more time. */
  slow = false;
  /** How many times faster time runs while the player skips ahead. Zero when they don't. */
  fast = 0;
  /** The minute it ends if the player does nothing more, once they have already changed the ending. */
  safe: number | null = null;
  won = false;
  /** True when the order waiting for confirmation was spoken, so it can be confirmed by voice too. */
  spoken = false;
  private minute = 0;
  private holds = new Set<string>();
  private version = 0;
  private listeners = new Set<() => void>();
  private timer = 0;
  private last = 0;
  private seen = 0;
  private ids = 0;
  onMoment: ((m: Moment) => void) | null = null;
  /** Lets the voice line tell its crew member about a change. */
  onOrderSettled: ((order: string, done: boolean) => void) | null = null;
  onTyped: ((crew: string) => void) | null = null;

  constructor(readonly s: Scenario) {
    this.crew = s.crew[0].id;
    for (const c of s.crew) this.talk[c.id] = [];
  }

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  snapshot = () => this.version;
  changed() { this.version++; for (const f of this.listeners) f(); }

  get now() { return this.minute; }
  get label() { return clockLabel(this.s.clock.start, this.minute); }
  get paused() { return this.holds.has('player'); }
  get name() { return this.s.crew.find((c) => c.id === this.crew)!; }

  start() {
    this.phase = 'live'; this.last = performance.now();
    this.timer = window.setInterval(() => this.tick(), 120);
    document.addEventListener('visibilitychange', this.hidden);
    this.changed();
  }
  slowDown(on: boolean) { this.slow = on; this.changed(); }
  stop() { clearInterval(this.timer); document.removeEventListener('visibilitychange', this.hidden); }
  private hidden = () => { if (document.hidden && this.phase === 'live') this.hold('player', true); };

  /** Time stops while anything holds it: a pause, or an answer on its way. */
  hold(why: string, on: boolean) { if (on === this.holds.has(why)) return; if (on) this.holds.add(why); else this.holds.delete(why); this.last = performance.now(); this.changed(); }

  private tick() {
    const now = performance.now(); const dt = Math.min(1, (now - this.last) / 1000); this.last = now;
    if (this.phase !== 'live' || this.holds.size) return;
    const before = Math.floor(this.minute * 60);
    this.minute += dt / (this.s.clock.seconds_per_minute * (this.slow ? 2 : 1)) * (this.fast || 1) * PACE;
    this.apply({ type: 'wait' }, false);
    if (Math.floor(this.minute * 60) !== before) this.changed();
  }

  /** Every change to the world goes through the engine and into the log. */
  private apply(action: Action, keep = true): { ok: boolean; why: string } {
    const at = Math.round(this.minute * 1000) / 1000;
    const r = act(this.s, this.world, at, action);
    this.world = r.world;
    if (keep || r.world.ending) this.log.push({ minute: at, action });
    for (const m of this.world.moments.slice(this.seen)) {
      this.onMoment?.(m);
      if (m.kind === 'event' || m.kind === 'order') this.news.push(m);
    }
    if (this.world.moments.length !== this.seen) { this.seen = this.world.moments.length; this.ahead(); this.changed(); } else if (keep) this.ahead();
    if (this.world.ending && this.phase === 'live') { this.phase = 'ending'; this.stop(); this.changed(); }
    return r;
  }

/** Lets the engine run on without the player, to see whether the ending has already changed. */
  private ahead() {
    if (this.world.ending || this.world.working.length || this.world.pending) { this.safe = null; if (!this.world.working.length) this.fast = 0; return; }
    const was = this.safe; const end = act(this.s, this.world, this.s.clock.length, { type: 'wait' }).world; this.won = this.s.endings.find((e) => e.id === end.ending)?.outcome === 'averted';
    this.safe = this.s.endings.find((e) => e.id === end.ending)?.outcome !== 'historical' ? end.minute : null;
    // Skipping stops when the order is done. Going on to the ending is the player's choice.
    if (this.safe === null || was === null) this.fast = 0;
  }
  skip() { this.fast = this.world.working.length ? 12 : this.safe === null ? 0 : Math.max(4, ((this.safe - this.minute) * this.s.clock.seconds_per_minute) / 5); this.changed(); }
  select(crew: string) { if (crew !== this.crew) { this.crew = crew; this.error = ''; this.changed(); } }
  look(object: string) { this.apply({ type: 'inspected', object }); this.changed(); }

  info(crew = this.crew): CallInfo {
    return {
      scenario: this.s.id, crew, minute: Math.round(this.minute * 100) / 100, learned: Object.keys(this.world.learned),
      told: Object.keys(this.world.told).filter((k) => k.startsWith(`${crew}:`)).map((k) => k.slice(crew.length + 1)),
      orders: [
        ...this.world.done.map((id) => ({ id, state: 'done' as const })), ...this.world.working.map((w) => ({ id: w.order, state: 'under_way' as const })),
        ...(this.world.pending ? [{ id: this.world.pending.order, state: 'waiting' as const }] : []),
      ],
      talk: this.talk[crew].slice(-14).map(({ who, text }) => ({ who, text: text.slice(0, 690) })),
    };
  }
  add(crew: string, who: Line['who'], text: string, corrected = false): Line {
    const line = { id: ++this.ids, who, text, minute: this.minute, corrected };
    this.talk[crew] = [...this.talk[crew], line]; this.changed(); return line;
  }
  edit(crew: string, id: number, text: string) { this.talk[crew] = this.talk[crew].map((l) => (l.id === id ? { ...l, text } : l)); this.changed(); }

  /** What the Guard confirmed was really said. */
  heard(crew: string, heard: string[], told: string[]) {
    if (this.phase !== 'live') return;
    if (told.length) this.apply({ type: 'told', crew, facts: told });
    if (heard.length) this.apply({ type: 'heard', crew, facts: heard });
  }

  /** Typed radio. The reply is checked before it is shown. */
  async ask(text: string) {
    const crew = this.crew; const info = this.info(crew);
    if (!text.trim() || this.waiting || this.phase !== 'live') return;
    this.error = ''; this.add(crew, 'player', text.trim()); this.waiting = crew; this.hold('radio', true);
    try {
      const a = await api.say({ ...info, text: text.trim() });
      this.heard(crew, a.heard, a.told);
      this.add(crew, 'crew', a.order ? this.propose(a.order).say : a.reply, a.corrected);
    } catch (e) { this.error = (e as Error).message; }
    finally { this.onTyped?.(crew); this.waiting = null; this.hold('radio', false); this.changed(); }
  }

  /** An order only ever becomes a proposal here. The player has to confirm it. */
  propose(order: string, spoken = false): { ok: boolean; say: string } {
    this.spoken = spoken;
    const o = this.s.orders.find((x) => x.id === order)!;
    const r = this.apply({ type: 'propose', order }); this.changed();
    return r.ok ? { ok: true, say: `${o.repeat_back} Confirm?` } : { ok: false, say: r.why };
  }
  /** An order given from the list instead of by voice. */
  give(order: string) {
    const o = this.s.orders.find((x) => x.id === order)!;
    this.select(o.to); this.add(o.to, 'player', `${o.label}.`); this.add(o.to, 'crew', this.propose(order).say);
  }
  confirm() {
    const order = this.world.pending?.order; if (!order) return;
    const r = this.apply({ type: 'confirm' }); this.onOrderSettled?.(order, r.ok);
    if (!r.ok) this.add(this.s.orders.find((o) => o.id === order)!.to, 'crew', r.why);
    this.changed();
  }
  cancel() { const order = this.world.pending?.order; this.apply({ type: 'cancel' }); if (order) this.onOrderSettled?.(order, false); this.changed(); }
  show(phase: Phase) { this.phase = phase; this.changed(); }
}

export function useRun(run: Run) { useSyncExternalStore(run.subscribe, run.snapshot); return run; }
