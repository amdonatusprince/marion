import { explain } from '../server/explain.ts';
import { safeError } from '../server/gemini.ts';
import { playOut } from '../shared/engine.ts';
import { pool, save, scenarios } from './lib.ts';

/** Writes the debrief for doing nothing in every disaster, and shows which facts each sentence leans on. */
const rows = await pool(scenarios, 5, async (s) => {
  try { const w = playOut(s, s.history.map((h) => ({ minute: h.minute, order: h.order }))); return { disaster: s.id, sentences: await explain(s, w) }; }
  catch (e) { return { disaster: s.id, error: safeError(e) }; }
});
for (const r of rows) console.log(r.disaster, 'error' in r ? r.error : r.sentences!.map((x) => `\n  ${x.text} [${x.facts.join(', ')}]`).join(''));
save('debrief', { date: new Date().toISOString().slice(0, 10), rows });
