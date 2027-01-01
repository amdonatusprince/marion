import { z } from 'zod';
import { debrief } from '../shared/debrief.ts';
import type { World } from '../shared/engine.ts';
import { clockLabel, type Scenario } from '../shared/scenario.ts';
import { askJson } from './gemini.ts';

const Draft = z.object({ sentences: z.array(z.object({ text: z.string(), facts: z.array(z.string()) })) });
export type Explained = { text: string; facts: string[] }[];

/** Three or four plain sentences on this run. Any sentence without a real fact behind it is thrown away. */
export async function explain(s: Scenario, w: World): Promise<Explained> {
  const d = debrief(s, w);
  const real = new Set(s.facts.map((f) => f.id));
  const { sentences } = await askJson({
    schema: Draft, level: 'low', timeoutMs: 40_000, tries: 2,
    system: `You write the debrief after a training simulation of a real accident. Write 3 or 4 short, plain sentences to the player, using "you". Say what they found out, what someone knew and never said, and how that led to this ending.
Use only the facts given. Anything listed as untrue was a mistaken belief: never state it as a fact, only as something a person believed wrongly. Every sentence lists the ids of the facts it relies on. Don't praise, scold or score. Don't name people. Don't claim that something would certainly have saved lives.`,
    input: JSON.stringify({
      player: s.seat.job, ending: { title: d.ending.title, text: d.ending.text, outcome: d.ending.outcome },
      found_out: d.found.map((f) => ({ id: f.id, [f.false_belief ? 'told_this_but_it_was_untrue' : 'fact']: f.statement, from: f.learned!.from === 'you' ? 'seen by the player' : s.crew.find((c) => c.id === f.learned!.from)?.job, at: clockLabel(s.clock.start, f.learned!.minute) })),
      known_but_never_said: d.unsaid.filter((f) => !f.false_belief).map((f) => ({ id: f.id, fact: f.statement, known_by: f.holders.map((h) => h.job) })),
      untrue_things_people_believed: s.facts.filter((f) => f.false_belief).map((f) => ({ id: f.id, belief: f.statement, believed_by: f.known_by.map((k) => s.crew.find((c) => c.id === k.crew)!.job) })),
      known_to_nobody: d.unknown.map((f) => ({ id: f.id, fact: f.statement })),
      orders: w.moments.filter((m) => m.kind === 'order').map((m) => ({ at: clockLabel(s.clock.start, m.minute), result: m.text })),
    }),
  });
  return sentences
    .map((x) => ({ text: x.text.trim().slice(0, 400), facts: [...new Set(x.facts)].filter((f) => real.has(f)) }))
    .filter((x) => x.text && x.facts.length)
    .slice(0, 5);
}
