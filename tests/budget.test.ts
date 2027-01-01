import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';
import { Budget } from '../server/budget.ts';
import { cost } from '../server/gemini.ts';

it('stops builds first, then everything, and remembers the total after a restart', () => {
  const dir = mkdtempSync(join(tmpdir(), 'marion-')); const b = new Budget(1, dir);
  b.add(0.5); expect([b.open, b.roomToBuild]).toEqual([true, true]); b.add(0.2); expect([b.open, b.roomToBuild]).toEqual([true, false]);
  const again = new Budget(1, dir); expect(again.spent).toBeCloseTo(0.7); again.add(0.3); expect(again.open).toBe(false);
});
it('starts again the next day', () => {
  vi.useFakeTimers({ now: new Date('2027-01-05T23:00:00Z') }); const b = new Budget(1, mkdtempSync(join(tmpdir(), 'marion-'))); b.add(2); expect(b.open).toBe(false);
  vi.setSystemTime(new Date('2027-01-06T00:01:00Z')); expect(b.open).toBe(true); expect(b.spent).toBe(0); vi.useRealTimers();
});
it('charges less for text Gemini has just read', () => {
  expect(cost({ total_input_tokens: 1_000_000 })).toBeCloseTo(1.5); expect(cost({ total_input_tokens: 1_000_000, total_cached_tokens: 1_000_000 })).toBeCloseTo(0.075);
  expect(cost({ total_output_tokens: 50_000, total_thought_tokens: 50_000 })).toBeCloseTo(0.75); expect(cost(undefined)).toBe(0);
});
