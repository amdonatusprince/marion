import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { checkScenario } from '../shared/check.ts';
import { Scenario } from '../shared/scenario.ts';

const ORDER = ['deer_park', 'challenger', 'john_s_mccain', 'blackout_2003', 'flight_173'];

/** The built-in disasters. A scenario that fails its checks stops the server from starting. */
export function loadLibrary(folder = 'scenarios'): Map<string, Scenario> {
  const found = readdirSync(folder).filter((f) => f.endsWith('.json')).map((f) => {
    const s = Scenario.parse(JSON.parse(readFileSync(join(folder, f), 'utf8')));
    const problems = checkScenario(s);
    if (problems.length) throw new Error(`${f}: ${problems[0].where}: ${problems[0].what}`);
    return s;
  });
  found.sort((a, b) => (ORDER.indexOf(a.id) + 99) % 99 - (ORDER.indexOf(b.id) + 99) % 99);
  return new Map(found.map((s) => [s.id, s]));
}
