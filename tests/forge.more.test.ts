import { expect, it } from 'vitest';
import { cut, settle } from '../server/forge/forge.ts';

it('drops stray JSON from the end of a label', () => {
  // Long text ends at a whole sentence, and "p.m." isn't the end of one.
  expect(cut('The pump stops. The line stays full of gas until somebody drains it.', 34)).toBe('The pump stops.'); expect(cut('It trips at 6:52 p.m. Pump two then runs hot for an hour.', 40)).toBe('It trips at 6:52 p.m. Pump two then…');
  expect(cut('Reactor 6 (2,500 gal Stainless Vessel)}{"fix":0}', 70)).toBe('Reactor 6 (2,500 gal Stainless Vessel)'); expect(cut('Pump "A" [spare]', 70)).toBe('Pump "A" [spare]'); expect(cut('one two three four', 12)).toBe('one two…');
});
it('moves overlapping objects apart and leaves the rest alone', () => {
  const o = (x: number, z: number, w: number, part: any = 'tank') => ({ part, x, y: 0, z, w, h: 4, d: w }); const all = [o(0, 0, 10), o(3, 1, 2), o(40, 0, 5), o(0, 0, 3, 'platform')]; settle(all);
  expect(all[0]).toMatchObject({ x: 0, z: 0 }); expect(all[2]).toMatchObject({ x: 40, z: 0 }); expect(all[3]).toMatchObject({ x: 0, z: 0 }); expect(Math.max(Math.abs(all[1].x), Math.abs(all[1].z))).toBeGreaterThanOrEqual(6);
});
