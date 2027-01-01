import { describe, expect, it } from 'vitest';
import { checkScenario, playChecks, quoteOnPage } from '../shared/check.ts';
import type { Scenario } from '../shared/scenario.ts';
import { fixture, pages } from './fixture.ts';

const broken = (change: (s: any) => void) => {
  const s = fixture() as Scenario;
  change(s);
  return checkScenario(s, pages).map((p) => `${p.where}: ${p.what}`).join('\n');
};

describe('scenario checks', () => {
  it('passes a sound scenario', () => expect(checkScenario(fixture(), pages)).toEqual([]));

  it('finds quotes across line breaks and hyphens, but not invented ones', () => {
    expect(quoteOnPage(pages, 2, 'did not report it to the supervisor')).toBe(true);
    expect(quoteOnPage(pages, 2, 'did not report it to the manager')).toBe(false);
    expect(quoteOnPage(pages, 9, 'the second pump was still running')).toBe(false);
    expect(quoteOnPage(pages, 1, '...')).toBe(false);
  });

  it.each<[string, (s: any) => void, string]>([
    ['an invented quote', (s) => (s.facts[0].quote = 'the second pump had been sabotaged'), 'not on page 1'],
    ['a fact known by nobody real', (s) => (s.facts[0].known_by[0].crew = 'ghost'), '"ghost" does not exist'],
    ['a flag nobody listed', (s) => s.orders[1].sets.push('magic'), 'flag "magic" does not exist'],
    ['a label that gives it away', (s) => (s.scene.objects[1].label = 'Mistakenly running pump'), 'gives the answer away'],
    ['an object marked confirmed without proof', (s) => (s.scene.objects[1].quote = 'five feet from the wall'), 'marked confirmed'],
    ['objects in the same place', (s) => (s.scene.objects[1].x = 0.5), 'same space'],
    ['a changed ending with no support', (s) => (s.endings[0].support = []), 'without a fact from the report'],
    ['a run that could have no ending', (s) => (s.endings[2].when.all = ['flag:released']), 'last ending must have no conditions'],
    ['a history that ends well', (s) => (s.events[1].when.none = ['flag:isolated', 'flag:held'], s.events[1].minute = 10, s.events[1].when.all = ['flag:held']), 'real outcome'],
    ['a disaster nobody can prevent', (s) => (s.orders[0].minutes = 30), 'no set of up to three orders'],
    ['a win without asking anything', (s) => (s.orders[0].when.all = []), 'without finding anything out'],
    ['a win by clicking, with nobody asked', (s) => (s.scene.objects[2].reveals = ['pump_running']), 'without talking to anyone'],
    ['an ending nobody can reach', (s) => (s.endings[1].when.all = ['flag:over']), 'never reached'],
    ['a crew member with nothing to say', (s) => s.facts.forEach((f: any) => (f.known_by = f.known_by.filter((k: any) => k.crew !== 'operator'))), 'knows nothing'],
    ['broken data', (s) => delete s.clock.length, 'clock.length'],
  ])('catches %s', (_, change, expected) => expect(broken(change)).toContain(expected));

  it('reports a way to win', () => expect(playChecks(fixture()).winning).toEqual(['isolate']));
});
