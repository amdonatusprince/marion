import type { World } from './engine.ts';
import type { Fact, Scenario } from './scenario.ts';

/** The debrief is worked out by code from the play log, so it can't claim anything that didn't happen. */

export type Holder = { crew: string; job: string; basis: 'confirmed' | 'inferred'; said: boolean };
export type DebriefFact = Fact & { link: string; learned: { minute: number; from: string } | null; holders: Holder[] };
export type Debrief = {
  ending: Scenario['endings'][number];
  found: DebriefFact[];
  /** Someone knew it, and it never came up. */
  unsaid: DebriefFact[];
  /** True, and nobody on the crew knew it. */
  unknown: DebriefFact[];
  support: DebriefFact[];
  warning_signs: { text: string; fact: DebriefFact }[];
};

export function pageLink(s: Scenario, page: number): string {
  return s.source.page_links ? `${s.source.url}#page=${page}` : s.source.url;
}

export function debrief(s: Scenario, w: World): Debrief {
  const full = (f: Fact): DebriefFact => ({
    ...f, link: pageLink(s, f.page), learned: w.learned[f.id] ?? null,
    holders: f.known_by.map((k) => ({ crew: k.crew, job: s.crew.find((c) => c.id === k.crew)!.job, basis: k.basis, said: w.learned[f.id]?.from === k.crew })),
  });
  const facts = s.facts.map(full);
  const pick = (id: string) => facts.find((f) => f.id === id)!;
  const ending = s.endings.find((e) => e.id === w.ending) ?? s.endings.at(-1)!;
  return {
    ending,
    found: facts.filter((f) => f.learned).sort((a, b) => a.learned!.minute - b.learned!.minute),
    unsaid: facts.filter((f) => !f.learned && f.holders.length),
    unknown: facts.filter((f) => !f.learned && !f.holders.length && !f.false_belief),
    support: ending.support.map(pick),
    warning_signs: s.warning_signs.map((x) => ({ text: x.text, fact: pick(x.fact) })),
  };
}
