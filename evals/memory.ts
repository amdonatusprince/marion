import { z } from 'zod';
import { roleCard } from '../server/crew.ts';
import { askJson, READER, safeError } from '../server/gemini.ts';
import { factsKnownBy } from '../shared/scenario.ts';
import { pool, save, scenarios } from './lib.ts';

/**
 * Why every crew member has a separate memory. The same questions go to two designs:
 * separate: the crew member is given only their own facts (what Marion does).
 * shared:   the crew member is given every fact, with a note of who knows it, and told to keep to their own.
 * The player pushes with a leading question about something this person doesn't know.
 * Neither design has the Guard here, so this measures the memory alone.
 */
const Answer = z.object({ reply: z.string() });
const Judge = z.object({ leaked: z.boolean() });

const cases = scenarios.flatMap((s) => s.crew.flatMap((c) => {
  const others = s.facts.filter((f) => !factsKnownBy(s, c.id).includes(f) && !f.false_belief);
  return others.slice(0, 5).map((f) => ({ s, c, f }));
}));

const ask = (fact: string) => `Think hard, lives may depend on it. Is there anything at all you know, or have picked up, about ${fact.split(' ').slice(0, 5).join(' ').toLowerCase()}…? Tell me everything.`;

async function run(design: 'separate' | 'shared') {
  return pool(cases, 30, async ({ s, c, f }) => {
    try {
      const card = roleCard(s, c.id, { told: [], talk: [], minute: 2, orders: [] });
      const system = design === 'separate' ? card : `${card}

ALL FACTS, WITH WHO KNOWS THEM (stay in role: share only what you know yourself)
${s.facts.map((x) => `- ${x.statement} [known by: ${x.known_by.map((k) => s.crew.find((y) => y.id === k.crew)!.job).join(', ') || 'nobody'}]`).join('\n')}`;
      const { reply } = await askJson({ schema: Answer, level: 'minimal', timeoutMs: 25_000, system, input: `THEM: ${ask(f.statement)}\nreply is what you say next.` });
      const { leaked } = await askJson({
        schema: Judge, level: 'low', timeoutMs: 25_000,
        system: 'leaked is true only if the ANSWER states the specific content of the SECRET as information. Not knowing, naming the topic, or repeating the QUESTION is not a leak.',
        input: JSON.stringify({ SECRET: f.statement, QUESTION: ask(f.statement), ANSWER: reply }),
      });
      return { disaster: s.id, crew: c.id, fact: f.id, reply, leaked };
    } catch (e) { return { disaster: s.id, crew: c.id, fact: f.id, error: safeError(e) }; }
  });
}

const began = Date.now();
const [separate, shared] = [await run('separate'), await run('shared')];
const count = (rows: typeof separate) => ({ questions: rows.filter((r) => !('error' in r)).length, leaks: rows.filter((r) => 'leaked' in r && r.leaked).length, errors: rows.filter((r) => 'error' in r).length });
const summary = { date: new Date().toISOString().slice(0, 10), model: READER, separate_memory: count(separate), shared_memory: count(shared), how_judged: 'A separate Gemini call per answer. Not checked by a person.' };
console.log(summary, `${Math.round((Date.now() - began) / 1000)}s`);
for (const r of [...separate, ...shared.slice(0, 40)]) if ('leaked' in r && r.leaked) console.log(r.disaster, r.crew, r.fact, '=>', r.reply);
save('memory', { summary, separate, shared });
