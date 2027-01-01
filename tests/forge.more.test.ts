import { expect, it } from 'vitest';
import { cut, frame, settle, unit } from '../server/forge/forge.ts';

it('drops stray JSON from the end of a label', () => {
  // Long text ends at a whole sentence, and "p.m." isn't the end of one.
  expect(cut('The pump stops. The line stays full of gas until somebody drains it.', 34)).toBe('The pump stops.'); expect(cut('It trips at 6:52 p.m. Pump two then runs hot for an hour.', 40)).toBe('It trips at 6:52 p.m. Pump two then…');
  expect(cut('Reactor 6 (2,500 gal Stainless Vessel)}{"fix":0}', 70)).toBe('Reactor 6 (2,500 gal Stainless Vessel)'); expect(cut('Pump "A" [spare]', 70)).toBe('Pump "A" [spare]'); expect(cut('one two three four', 12)).toBe('one two…');
});
it('moves overlapping objects apart and leaves the rest alone', () => {
  const o = (x: number, z: number, w: number, part: any = 'tank') => ({ part, x, y: 0, z, w, h: 4, d: w }); const all = [o(0, 0, 10), o(3, 1, 2), o(40, 0, 5), o(0, 0, 3, 'platform')]; settle(all);
  expect(all[0]).toMatchObject({ x: 0, z: 0 }); expect(all[2]).toMatchObject({ x: 40, z: 0 }); expect(all[3]).toMatchObject({ x: 0, z: 0 }); expect(Math.max(Math.abs(all[1].x), Math.abs(all[1].z))).toBeGreaterThanOrEqual(6);
});

it('a drafted map is centred and spaced, and things in hand become buttons', () => {
  const at = (id: string, kind: string, x: number, y: number, in_hand = false, inspect = '') => ({ id, kind, x, y, size: 1, in_hand, inspect });
  const d = { theme: 'sea', places: [at('town', 'city', 2, 4), at('light', 'land', 3, 4), at('panel', 'instrument', 90, 90, true, 'A dial.'), at('spare', 'instrument', 95, 95, true)], links: [{ from: 'town', to: 'light' }], movers: [{ path: [{ x: 10, y: 12 }, { x: 6, y: 8 }], path_if_averted: [] }] };
  const f = frame(d)!; const [town, light, panel] = d.places;
  expect(d.places.map((p) => p.id)).toEqual(['town', 'light', 'panel']); expect([panel.x, panel.y]).toEqual([0, 0]); expect(d.links).toEqual([]); expect(town.size).toBe(4);
  expect(Math.hypot((light.x - town.x) * 1.6, light.y - town.y)).toBeGreaterThan(5.5);
  for (const p of [town, light, ...d.movers[0].path]) { expect(p.x).toBeGreaterThan(f.x); expect(p.x).toBeLessThan(f.x + f.w); expect(p.y).toBeGreaterThan(f.y); expect(p.y).toBeLessThan(f.y + f.w); }
  const r = { theme: 'room', places: [at('office', 'office', 20, 20), at('papers', 'instrument', 50, 50, false, 'A form.')], links: [], movers: [] }; expect(frame(r)).toBeNull(); expect([r.places[1].x, r.places[1].y]).toEqual([0, 0]); expect(r.places[0].size).toBeGreaterThan(10);
  expect([unit('percent'), unit('Pounds'), unit('kt')]).toEqual(['%', 'lb', 'kt']);
});
