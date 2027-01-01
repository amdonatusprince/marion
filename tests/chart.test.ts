import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { along, reading } from '../client/src/scene/chart.ts';
import { act, begin } from '../shared/engine.ts';
import { Scenario } from '../shared/scenario.ts';

const all = readdirSync('scenarios').map((f) => Scenario.parse(JSON.parse(readFileSync(`scenarios/${f}`, 'utf8'))));
const flat = all.filter((s) => s.scene.view === '2d');

test('a mover is where its path says it is, and stays at the end of it', () => {
  const path = [{ minute: 0, x: 0, y: 0 }, { minute: 10, x: 20, y: 40 }];
  expect(along(path, -3)).toMatchObject({ x: 0, y: 0 }); expect(along(path, 5)).toEqual({ x: 10, y: 20 }); expect(along(path, 99)).toMatchObject({ x: 20, y: 40 });
});
test('a gauge reads between its known values', () => { expect(reading([{ minute: 0, value: 100 }, { minute: 4, value: 80 }], 1)).toBe(95); expect(reading([{ minute: 2, value: 7 }], 0)).toBe(7); });
test('the four flat simulations are there', () => expect(flat.map((s) => s.id).sort()).toEqual(['blackout_2003', 'challenger', 'flight_173', 'john_s_mccain']));
test.each(flat.map((s) => [s.id, s] as const))('%s shows its real ending when nobody acts', (_, s) => {
  const end = act(s, begin(), s.clock.length, { type: 'wait' }).world;
  expect(s.endings.find((e) => e.id === end.ending)?.outcome).toBe('historical');
  if (s.scene.view === '2d') expect(end.flags).toHaveProperty(s.scene.hazard.flag);
});
test('the two ships meet at the minute the collision happens', () => {
  const s = flat.find((x) => x.id === 'john_s_mccain')!; if (s.scene.view !== '2d') throw new Error(); const [own, tanker] = s.scene.movers; const at = s.events.find((e) => e.id === 'hit')!.minute;
  const a = along(own.path, at); const b = along(tanker.path, at); expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(0.1);
});
