import { describe, expect, it } from 'vitest';
import { act, begin, playOut, replay, type LogEntry, type World } from '../shared/engine.ts';
import { clockLabel } from '../shared/scenario.ts';
import { fixture } from './fixture.ts';

const s = fixture();
const run = (log: LogEntry[], upTo = s.clock.length) => act(s, replay(s, log), upTo, { type: 'wait' }).world;
const give = (minute: number, order: string): LogEntry[] => [{ minute, action: { type: 'propose', order } }, { minute, action: { type: 'confirm' } }];
const hear = (minute: number, crew: string, ...facts: string[]): LogEntry => ({ minute, action: { type: 'heard', crew, facts } });

describe('World Engine', () => {
  it('ends the way it really ended when nobody acts', () => {
    const w = playOut(s, []);
    expect(w.ending).toBe('real');
    expect(w.minute).toBe(8);
  });

  it('lets the right question change the ending', () => {
    expect(run([hear(1, 'operator', 'pump_running'), ...give(2, 'isolate')]).ending).toBe('safe');
  });

  it('refuses an order until the player has found out why', () => {
    const r = act(s, begin(), 1, { type: 'propose', order: 'isolate' });
    expect(r.ok).toBe(false);
    expect(r.why).toContain('Which pump?');
    expect(r.world.pending).toBeNull();
  });

  it('changes nothing until an order is confirmed', () => {
    const w = run([hear(1, 'operator', 'pump_running'), { minute: 2, action: { type: 'propose', order: 'isolate' } }]);
    expect(w.ending).toBe('real');
  });

  it('carries an order out only after the time it takes', () => {
    expect(run([hear(1, 'operator', 'pump_running'), ...give(5.9, 'isolate')]).ending).toBe('safe');
    expect(run([hear(1, 'operator', 'pump_running'), ...give(6.5, 'isolate')]).ending).toBe('real');
  });

  it('starts work again when nobody can explain a hold', () => {
    const w = run(give(1, 'hold'));
    expect(w.fired).toContain('resume');
    expect(w.ending).toBe('real');
    expect(run([hear(0.5, 'mechanic', 'gauge_high'), ...give(1, 'hold')]).ending).toBe('delayed');
  });

  it('never accepts a fact from someone who could not know it', () => {
    const r = act(s, begin(), 1, { type: 'heard', crew: 'mechanic', facts: ['pump_running'] });
    expect(r.ok).toBe(false);
    expect(r.world.learned).toEqual({});
  });

  it('only lets the player pass on what they have found out', () => {
    expect(act(s, begin(), 1, { type: 'told', crew: 'mechanic', facts: ['pump_running'] }).ok).toBe(false);
    const w = act(s, replay(s, [hear(1, 'operator', 'pump_running')]), 2, { type: 'told', crew: 'mechanic', facts: ['pump_running'] }).world;
    expect(w.told).toEqual({ 'mechanic:pump_running': 2 });
    expect(act(s, w, 3, { type: 'heard', crew: 'mechanic', facts: ['pump_running'] }).ok).toBe(true);
  });

  it('gives the same result however the clock is split up', () => {
    const log = [hear(1.234, 'operator', 'pump_running'), ...give(3.3, 'hold'), ...give(4.4, 'isolate')];
    const whole = run(log);
    let w: World = begin();
    let i = 0;
    for (let t = 0; t <= 10.0001; t += 0.016) {
      while (i < log.length && log[i].minute <= t) { w = act(s, w, log[i].minute, log[i].action).world; i++; }
      w = act(s, w, t, { type: 'wait' }).world;
    }
    w = act(s, w, s.clock.length, { type: 'wait' }).world;
    expect(w).toEqual(whole);
  });

  it('never changes the world it was given', () => {
    const before = begin();
    act(s, before, 9, { type: 'wait' });
    expect(before).toEqual(begin());
  });

  it('ignores everything after the end', () => {
    const over = playOut(s, []);
    const r = act(s, over, 9, { type: 'propose', order: 'hold' });
    expect(r.ok).toBe(false);
    expect(r.world.ending).toBe('real');
  });

  it('writes the time the way people say it', () => {
    expect(clockLabel(0, 0)).toBe('12:00 a.m.');
    expect(clockLabel(970, 13)).toBe('4:23 p.m.');
    expect(clockLabel(1439, 2)).toBe('12:01 a.m.');
  });
});
