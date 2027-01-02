import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { keyFacts, roleCard } from '../server/crew.ts';
import { debrief, pageLink } from '../shared/debrief.ts';
import { act, begin, playOut, replay } from '../shared/engine.ts';
import { factsKnownBy, type Scenario } from '../shared/scenario.ts';
import { fixture } from './fixture.ts';

const none = { told: [], talk: [], minute: 0, orders: [] };
const files = readdirSync('scenarios').filter((f) => f.endsWith('.json'));
const all: Scenario[] = [fixture(), ...files.map((f) => JSON.parse(readFileSync(`scenarios/${f}`, 'utf8')))];

describe('crew memory', () => {
  it.each(all.map((s) => [s.id, s] as const))('gives each person in %s only their own facts', (_, s) => {
    for (const c of s.crew) {
      const mine = new Set(factsKnownBy(s, c.id).map((f) => f.id));
      const card = roleCard(s, c.id, none);
      for (const f of s.facts) expect(card.includes(f.statement), `${c.id} / ${f.id}`).toBe(mine.has(f.id));
      for (const e of s.endings) expect(card).not.toContain(e.text);
    }
  });

  it('never tells anyone that their belief is false', () => {
    for (const s of all) for (const c of s.crew) expect(roleCard(s, c.id, none)).not.toMatch(/false|belief|accident|disaster/i);
  });

  it('adds only what the player passes on', () => {
    const s = fixture();
    expect(roleCard(s, 'mechanic', none)).not.toContain('still running');
    expect(roleCard(s, 'mechanic', { ...none, told: ['pump_running'] })).toContain('The second pump is still running.');
    expect(roleCard(s, 'mechanic', { ...none, told: ['not_a_fact'] })).not.toContain('not_a_fact');
  });

  it('adds what someone saw while carrying out an order, once it is done', () => {
    const s = all.find((x) => x.id === 'deer_park')!; const seen = s.facts.find((f) => f.id === 'tag_on_railing')!.statement;
    const card = (state: 'under_way' | 'done') => roleCard(s, 'boilermakers', { ...none, orders: [{ id: 'point_out', state }] });
    expect(card('under_way')).not.toContain(seen); expect(card('done')).toContain(seen);
    expect(roleCard(s, 'foreman', { ...none, orders: [{ id: 'point_out', state: 'done' }] })).not.toContain(seen);
  });

  it('marks the facts that decide the outcome as answer only when asked', () => {
    expect([...keyFacts(fixture())].sort()).toEqual(['gauge_high', 'pump_running']);
    const card = roleCard(fixture(), 'operator', none);
    expect(card.indexOf('still running')).toBeGreaterThan(card.indexOf('MENTION ONLY WHEN ASKED'));
  });
});

describe('debrief', () => {
  const s = fixture();
  it('lists what someone knew and never said', () => {
    const d = debrief(s, playOut(s, []));
    expect(d.unsaid.map((f) => f.id)).toEqual(['pump_running', 'gauge_high', 'not_reported']);
    expect(d.unknown.map((f) => f.id)).toEqual(['isolation_works']);
    expect(d.ending.outcome).toBe('historical');
  });
  it('never lists something untrue as a thing nobody knew', () => {
    const wrong = fixture(); wrong.facts.find((f) => f.id === 'isolation_works')!.false_belief = true;
    expect(debrief(wrong, playOut(wrong, [])).unknown).toEqual([]);
  });
  it('credits the person who said it', () => {
    const w = act(s, replay(s, [{ minute: 1, action: { type: 'heard', crew: 'mechanic', facts: ['gauge_high'] } }]), 10, { type: 'wait' }).world;
    const d = debrief(s, w);
    expect(d.found.map((f) => [f.id, f.holders[0].said])).toEqual([['gauge_high', true]]);
    expect(d.unsaid.map((f) => f.id)).not.toContain('gauge_high');
  });
  it('links to the page in the official report', () => {
    expect(pageLink(s, 2)).toBe('https://example.com/report.pdf#page=2');
    expect(debrief(s, begin()).support).toEqual([]);
  });
});
