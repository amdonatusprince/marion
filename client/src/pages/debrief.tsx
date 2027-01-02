import { useEffect, useMemo, useState } from 'react';
import { debrief, type DebriefFact } from '../../../shared/debrief.ts';
import type { Fact, Scenario } from '../../../shared/scenario.ts';
import { api, the } from '../api.ts';
import type { Run } from '../run.ts';
import { Button, Link } from '../ui.tsx';

const upper = (x: string) => x[0].toUpperCase() + x.slice(1);
const list = (names: string[]) => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** Where the player learned something. An order can turn up what nobody on the crew knew. */
export function source(s: Scenario, f: Fact, from: string): string {
  if (from === 'you') return 'What you saw';
  return f.known_by.some((k) => k.crew === from) ? s.crew.find((c) => c.id === from)!.job : 'Found by your orders';
}

export function DebriefView({ run, again }: { run: Run; again: () => void }) {
  const { s, world } = run; const d = useMemo(() => debrief(s, world), [s, world]);
  const [story, setStory] = useState<{ text: string; facts: string[] }[] | 'loading' | 'failed'>('loading');
  useEffect(() => { let on = true; api.debrief(s.id, run.log).then((r) => on && setStory(r.sentences.length ? r.sentences : 'failed'), () => on && setStory('failed')); return () => { on = false; }; }, []);
  useEffect(() => { document.querySelector<HTMLElement>('.debrief h1')?.focus(); }, []);
  const wrong = d.found.filter((f) => f.false_belief);
  return (
    <div className="debrief split">
      <section className="lead">
        <h1 tabIndex={-1}>{d.ending.title}</h1>
        <p>{d.ending.text}</p>
        <div className="row"><Button look="primary" onClick={again}>Play it again</Button><Link to="/" className="button quiet">All simulations</Link></div>
      </section>

      {story !== 'failed' && <section><h2>How it came to this</h2>{story === 'loading' ? <div className="skeleton" aria-label="Writing your debrief"><i /><i /><i /></div> : <div className="story">{story.map((x) => <p key={x.text}>{x.text} <Pages facts={x.facts.map((f) => s.facts.find((y) => y.id === f)!)} run={run} /></p>)}</div>}</section>}

      {d.unsaid.length > 0 && <Facts s={s} title="They knew, and it never came up" facts={d.unsaid} note={(f) => `${f.holders.every((h) => h.basis === 'inferred') ? 'Probably ' : ''}${list(f.holders.map((h) => the(h.job)))}${f.false_belief ? ', who had it wrong' : ''}`} />}
      {wrong.length > 0 && <Facts s={s} title="You were told this, and it wasn’t true" facts={wrong} note={(f) => source(s, f, f.learned!.from)} />}
      {d.unknown.length > 0 && <Facts s={s} title="Nobody on the crew knew" facts={d.unknown} />}
      <section><h2>Watch for these at work</h2><ul className="signs">{d.warning_signs.map((w) => <li key={w.text}>{w.text}</li>)}</ul></section>
      <section className="about"><h2>What Marion changed</h2>
        <ul>{s.liberties.map((l) => <li key={l}>{l}</li>)}</ul>
        <p>The rest comes from {s.source.url ? <a href={s.source.url} target="_blank" rel="noreferrer">{s.source.title}</a> : s.source.title}. {s.review.note} For practice, not for running a real site.</p>
      </section>
    </div>
  );
}

const Pages = ({ facts, run }: { facts: { page: number }[]; run: Run }) => <span className="pages">{[...new Set(facts.map((f) => f.page))].sort((a, b) => a - b).map((p) => <PageLink key={p} page={p} run={run} />)}</span>;
const PageLink = ({ page, run }: { page: number; run: Run }) => <PageOf s={run.s} page={page} />;
/** A link to the page that supports a fact. Uploaded reports stay with their owner, so those show only the number. */
export const PageOf = ({ s, page }: { s: Scenario; page: number }) => (s.source.url ? <a href={s.source.page_links ? `${s.source.url}#page=${page}` : s.source.url} target="_blank" rel="noreferrer">page {page}</a> : <span>page {page}</span>);

function Facts({ s, title, facts, note }: { s: Scenario; title: string; facts: DebriefFact[]; note?: (f: DebriefFact) => string }) {
  const [all, setAll] = useState(false); const shown = all ? facts : facts.slice(0, 5);
  return <section><h2>{title}</h2><ul className="facts">{shown.map((f) => <li key={f.id}><p>{f.statement}</p>{note && <span>{upper(note(f))}</span>}<span className="cite" title={`The report says: “${f.quote}”`}><PageOf s={s} page={f.page} /></span></li>)}</ul>
    {facts.length > 5 && !all && <button type="button" className="textlink" onClick={() => setAll(true)}>Show {facts.length - 5} more</button>}</section>;
}
