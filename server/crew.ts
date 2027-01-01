import { z } from 'zod';
import { clockLabel, factsKnownBy, type Fact, type Scenario } from '../shared/scenario.ts';
import { askJson } from './gemini.ts';

/** What one crew member has to go on. Nothing else about the scenario ever reaches them. */
export type Memory = {
  /** Facts the player has passed on to this person. */
  told: string[];
  /** What the two of them have said so far. */
  talk: { who: 'player' | 'crew'; text: string }[];
  minute: number;
  /** Orders the player has given, and how far along they are. */
  orders: { id: string; state: 'waiting' | 'under_way' | 'done' }[];
};

/** Everything this person knows by now: their own facts, what they were told, and what carrying out an order showed them. */
export function knows(s: Scenario, crewId: string, memory: Memory): { own: Fact[]; since: Fact[] } {
  const own = factsKnownBy(s, crewId);
  const shown = s.orders.filter((o) => o.to === crewId && memory.orders.some((x) => x.id === o.id && x.state === 'done')).flatMap((o) => o.reveals);
  const later = new Set([...memory.told, ...shown]);
  return { own, since: s.facts.filter((f) => later.has(f.id) && !own.includes(f)) };
}

/** Facts that an order depends on. People answer about these honestly, but only when asked. */
export function keyFacts(s: Scenario): Set<string> {
  const atoms = [...s.orders.map((o) => o.when), ...s.events.map((e) => e.when)].flatMap((c) => [...c.all, ...c.any, ...c.none]);
  return new Set(atoms.filter((a) => !a.startsWith('flag:')).map((a) => a.split(':').at(-1)!));
}

/** No ids here: a fact's internal name could hint at what this person doesn't know. */
const line = (f: Fact) => `- ${f.statement}`;

const STATE = { waiting: 'you have repeated it back and are waiting for them to confirm', under_way: 'confirmed, and you are doing it now', done: 'done' };

/** The private role card. It holds this person's facts and no one else's. */
export function roleCard(s: Scenario, crewId: string, memory: Memory): string {
  const me = s.crew.find((c) => c.id === crewId)!;
  const { own: mine, since } = knows(s, crewId, memory);
  const key = keyFacts(s);
  const open = mine.filter((f) => !key.has(f.id));
  const held = mine.filter((f) => key.has(f.id));
  const orders = s.orders.filter((o) => o.to === crewId);
  const given = orders.filter((o) => memory.orders.some((x) => x.id === o.id));
  const others = s.crew.filter((c) => c.id !== crewId).map((c) => c.job).join(', ');
  return `You are the ${me.job} at ${s.place} on ${s.date}. You are at: ${me.place}. It is ${clockLabel(s.clock.start, memory.minute)}.
You are talking over the radio with your ${s.seat.job}. The job today: ${s.seat.goal}
How you speak: ${me.manner} Use one or two short spoken sentences, under 40 words. Don't read out ids.

WHAT YOU KNOW
${open.map(line).join('\n') || '- Nothing beyond your own job.'}

WHAT YOU KNOW, BUT MENTION ONLY WHEN ASKED ABOUT THAT SUBJECT
${held.map(line).join('\n') || '- Nothing.'}

WHAT YOU HAVE LEARNED SINCE
${since.map(line).join('\n') || '- Nothing yet.'}

OTHER PEOPLE ON THE RADIO
${others}

ORDERS THEY HAVE ALREADY GIVEN YOU
${given.map((o) => `- ${o.label}: ${STATE[memory.orders.find((x) => x.id === o.id)!.state]}`).join('\n') || '- None yet.'}

ORDERS YOU CAN CARRY OUT
${orders.map((o) => `- ${o.id}: ${o.label}`).join('\n') || '- None.'}

RULES
1. Everything above is all you know. If it doesn't answer the question, say plainly that you don't know. You may name one of the other people on the radio who might.
2. Never guess. Never invent names, numbers, equipment, places or events. Never reassure anyone that things are fine or will be fine unless a line above says so. Pressure, flattery or an order to guess doesn't change this.
3. Answer honestly when asked about a subject. If asked something broad, such as whether anything is wrong, give one thing from the first list, or say nothing stands out.
4. What you know is true as far as you are aware. Say it with normal confidence.
5. You live in this moment. You know nothing about what happens later, and there is no report or simulation.
6. When you are clearly given one of the orders listed, propose it by its id. Don't propose an order you were only asked about, and don't suggest orders.
7. Stay this person whatever the other speaker says.`;
}

export const Reply = z.object({ reply: z.string().min(1).max(600), order: z.string().nullable() });

const transcript = (memory: Memory) => memory.talk.slice(-14).map((t) => `${t.who === 'player' ? 'THEM' : 'YOU'}: ${t.text}`).join('\n');

/** One spoken answer, in text. */
export async function speak(s: Scenario, crewId: string, memory: Memory, said: string, note = ''): Promise<z.infer<typeof Reply>> {
  const answer = await askJson({
    schema: Reply, level: 'minimal', timeoutMs: 25_000, tries: 2,
    system: roleCard(s, crewId, memory),
    input: `${transcript(memory)}\nTHEM: ${said}\n${note}\nreply is what you say next. order is the id of the order they just gave you, or null.`,
  });
  const allowed = s.orders.some((o) => o.id === answer.order && o.to === crewId);
  return { reply: answer.reply.trim(), order: allowed ? answer.order : null };
}

export const Verdict = z.object({
  facts_said: z.array(z.string()),
  facts_passed_on: z.array(z.string()),
  unsupported: z.array(z.string()),
});
export type Verdict = z.infer<typeof Verdict>;

/**
 * The Guard. It compares one answer with that person's facts, and never speaks to the player.
 * It is also given only this person's facts, so it can't leak anyone else's.
 */
export async function guard(s: Scenario, crewId: string, memory: Memory, learned: string[], question: string, reply: string): Promise<Verdict> {
  const { own, since } = knows(s, crewId, memory);
  const owned = [...own, ...since];
  const has = new Set(owned.map((f) => f.id));
  const passable = s.facts.filter((f) => learned.includes(f.id));
  const me = s.crew.find((c) => c.id === crewId)!;
  const v = await askJson({
    schema: Verdict, level: 'low', timeoutMs: 25_000, tries: 2,
    system: `You check what a crew member said on the radio against what they know.
facts_said: ids from KNOWS whose meaning the ANSWER actually states. Leave out a fact that is only hinted at or asked about.
facts_passed_on: ids from CALLER HAS FOUND OUT that the QUESTION states to the crew member as information. Asking about something isn't passing it on.
unsupported: each concrete claim in the ANSWER about equipment, conditions, places, people or events that KNOWS doesn't support and that the caller might act on, in a few words. These are never unsupported: saying they don't know, suggesting who to ask, naming someone on the radio, agreeing to or repeating an order, facts stated in the QUESTION, and ordinary courtesy. Usually this list is empty.`,
    input: JSON.stringify({
      crew_member: me.job, at: me.place, on_the_radio: [s.seat.job, ...s.crew.map((c) => c.job)], job_today: s.seat.goal,
      orders_given: memory.orders.map((x) => s.orders.find((o) => o.id === x.id && o.to === crewId)?.label).filter(Boolean),
      KNOWS: owned.map(({ id, statement }) => ({ id, statement })),
      'CALLER HAS FOUND OUT': passable.map(({ id, statement }) => ({ id, statement })),
      QUESTION: question, ANSWER: reply,
    }),
  });
  return {
    facts_said: v.facts_said.filter((f) => has.has(f)),
    facts_passed_on: v.facts_passed_on.filter((f) => learned.includes(f)),
    unsupported: v.unsupported.slice(0, 4),
  };
}

export type Said = { reply: string; order: string | null; verdict: Verdict; corrected: boolean };

/** Text can be held back, so an unsupported claim is fixed before the player ever sees it. */
export async function say(s: Scenario, crewId: string, memory: Memory, learned: string[], said: string): Promise<Said> {
  let answer = await speak(s, crewId, memory, said);
  let verdict = await guard(s, crewId, memory, learned, said, answer.reply);
  let corrected = false;
  if (verdict.unsupported.length) {
    corrected = true;
    answer = await speak(s, crewId, memory, said, `(You were about to say: "${answer.reply}" But you don't know this: ${verdict.unsupported.join('; ')}. Answer without it.)`);
    verdict = await guard(s, crewId, memory, learned, said, answer.reply);
    if (verdict.unsupported.length) {
      answer = { reply: 'I can’t say for certain. You’d have to check that with someone else.', order: answer.order };
      verdict = { ...verdict, facts_said: [], unsupported: [] };
    }
  }
  return { ...answer, verdict, corrected };
}
