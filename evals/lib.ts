import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Scenario } from '../shared/scenario.ts';

export const scenarios: Scenario[] = readdirSync('scenarios').filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(`scenarios/${f}`, 'utf8')));

/** Runs jobs side by side, a fixed number at a time. */
export async function pool<T, R>(items: T[], size: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await run(items[i]); }
  }));
  return out;
}

export function save(name: string, data: unknown) {
  mkdirSync('evals/results', { recursive: true });
  writeFileSync(`evals/results/${name}.json`, `${JSON.stringify(data, null, 1)}\n`);
}
