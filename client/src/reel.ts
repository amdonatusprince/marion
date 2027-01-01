import { act, begin, type World } from '../../shared/engine.ts';
import type { Scenario } from '../../shared/scenario.ts';
import type { Run } from './run.ts';

/** The part of each disaster the home page shows, in minutes, and how much of its time on screen that takes. Where people were hurt, it stops before that moment. */
const PART: Record<string, [number, number, number]> = { deer_park: [9, 16.8, 0.8], challenger: [12, 52, 0.8], john_s_mccain: [5, 12.9, 0.8], blackout_2003: [14, 30.5, 0.4], flight_173: [1, 30, 0.8] };

/** A disaster running by itself, sped up, with nobody stepping in. It uses the same engine and the same scene as the game. */
export class Reel implements Pick<Run, 'world' | 'now' | 'phase' | 'subscribe'> {
  world: World = begin(); now = 0; readonly phase: Run['phase'] = 'show';
  private listeners = new Set<() => void>(); private part: [number, number, number];
  constructor(private s: Scenario) { this.part = PART[s.id] ?? [0, s.clock.length * 0.8, 0.8]; this.go(0); }
  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };
  /** Moves to a point between 0, when it comes on screen, and 1, when it leaves. */
  go(k: number) {
    const minute = this.part[0] + (this.part[1] - this.part[0]) * Math.min(1, k / this.part[2]); if (minute < this.now) this.world = begin();
    this.now = minute; this.world = act(this.s, this.world, minute, { type: 'wait' }).world; for (const f of this.listeners) f();
  }
}
