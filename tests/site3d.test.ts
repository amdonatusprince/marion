import { expect, test } from 'vitest';
import { wallBehind } from '../client/src/scene/site3d.ts';
import type { SceneObject } from '../shared/scenario.ts';

const office = { part: 'building', x: 0, y: 0, z: 10, w: 8, h: 4, d: 6 } as SceneObject; const tank = { ...office, part: 'tank' } as SceneObject; const person = { x: 0, z: 5 };

test('a camera that looks past someone into a building is turned down', () => expect(wallBehind({ x: 0, z: 0 }, person, [office])).toBe(true));
test('a camera beside them, looking out at the site, is fine', () => expect(wallBehind({ x: -5, z: 5 }, person, [office])).toBe(false));
test('tanks and other equipment are the site, not a wall', () => expect(wallBehind({ x: 0, z: 0 }, person, [tank])).toBe(false));
