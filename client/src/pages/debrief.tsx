import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { debrief, type DebriefFact } from '../../../shared/debrief.ts';
import { clockLabel, type Fact, type Scenario } from '../../../shared/scenario.ts';
import { api, the } from '../api.ts';
import type { Run } from '../run.ts';
import { Button, Link } from '../ui.tsx';

const list = (names: string[]) => (names.length < 2 ? names[0] ?? '' : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** How the player came to know something. An order can turn up what nobody on the crew knew. */
export function source(s: Scenario, f: Fact, from: string): string {
  if (from === 'you') return 'You saw it';
  return f.known_by.some((k) => k.crew === from) ? `From ${the(s.crew.find((c) => c.id === from)!.job)}` : 'Found by your order';
}

export function DebriefView({ run, again }: { run: Run; again: () => void }) {
  const { s, world } = run; const d = useMemo(() => debrief(s, world), [s, world]);
  const [story, setStory] = useState<{ text: string; facts: string[] }[] | 'loading' | 'failed'>('loading');
  useEffect(() => { let on = true; api.debrief(s.id, run.log).then((r) => on && setStory(r.sentences.length ? r.sentences : 'failed'), () => on && setStory('failed')); return () => { on = false; }; }, []);
  useEffect(() => { document.querySelector<HTMLElement>('.debrief h1')?.focus(); }, []);
  const played = world.moments.filter((m) => m.kind === 'order');
  return (
    <div className="debrief"><div className="wrap">
      <section className="lead">
        <h1 tabIndex={-1}>{d.ending.title}</h1>
        <p>{d.ending.text}</p>
        <div className="row"><Button look="primary" onClick={again}>Play it again</Button><Link to="/" className="button quiet">Choose another</Link></div>
      </section>

      {story !== 'failed' && <section><h2>How it came to this</h2>{story === 'loading' ? <div className="skeleton" aria-label="Writing your debrief"><i /><i /><i /></div> : <div className="story">{story.map((x) => <p key={x.text}>{x.text} <Pages facts={x.facts.map((f) => s.facts.find((y) => y.id === f)!)} run={run} /></p>)}</div>}</section>}

      {d.unsaid.length > 0 && <Facts title="They knew, and it never came up" facts={d.unsaid} note={(f) => <>{f.false_belief ? 'Believed by' : 'Known to'} {list(f.holders.map((h) => the(h.job)))}{f.false_belief ? ', and not true' : f.holders.every((h) => h.basis === 'inferred') ? ', most likely' : ''}</>} />}
      {d.unknown.length > 0 && <Facts title="Nobody on the crew knew" facts={d.unknown} />}
      {d.found.length > 0 && <Facts title="What you found out" facts={d.found} note={(f) => <>{source(s, f, f.learned!.from)}, {clockLabel(s.clock.start, f.learned!.minute)}{f.false_belief && '. It wasn’t true'}</>} />}
      {played.length > 0 && <section><h2>What you ordered</h2><ul className="facts">{played.map((m) => <li key={m.id}><p>{s.orders.find((o) => o.id === m.id)!.label}</p><div>{clockLabel(s.clock.start, m.minute)}</div></li>)}</ul></section>}

      <section><h2>Signs to watch for at your own work</h2><ul className="signs">{d.warning_signs.map((w) => <li key={w.text}>{w.text}</li>)}</ul></section>

      <section className="about"><h2>What we changed</h2>
        <ul>{s.liberties.map((l) => <li key={l}>{l}</li>)}</ul>
        <p>Everything else comes from {s.source.url ? <a href={s.source.url} target="_blank" rel="noreferrer">{s.source.title}</a> : s.source.title}, published by {s.source.url && !s.id.startsWith('r_') ? 'the ' : ''}{s.source.publisher}. {s.review.note}</p>
        <p>Crew lines are written by AI as you play. This is for practice, not for running a real site.</p>
      </section>
    </div></div>
  );
}

const Pages = ({ facts, run }: { facts: { page: number }[]; run: Run }) => <span className="pages">{[...new Set(facts.map((f) => f.page))].sort((a, b) => a - b).map((p) => <PageLink key={p} page={p} run={run} />)}</span>;
const PageLink = ({ page, run }: { page: number; run: Run }) => <PageOf s={run.s} page={page} />;
/** A link to the page that supports a fact. Uploaded reports stay with their owner, so those show only the number. */
export const PageOf = ({ s, page }: { s: Scenario; page: number }) => (s.source.url ? <a href={s.source.page_links ? `${s.source.url}#page=${page}` : s.source.url} target="_blank" rel="noreferrer">page {page}</a> : <>page {page}</>);

function Facts({ title, facts, note }: { title: string; facts: DebriefFact[]; note?: (f: DebriefFact) => ReactNode }) {
  const [all, setAll] = useState(false); const shown = all ? facts : facts.slice(0, 5);
  return <section><h2>{title}</h2><ul className="facts">{shown.map((f) => <li key={f.id}><p>{f.statement}</p><div>{note && <span>{note(f)}</span>}<a href={f.link} target="_blank" rel="noreferrer" title={`The report says: “${f.quote}”`}>page {f.page}</a></div></li>)}</ul>
    {facts.length > 5 && !all && <button type="button" className="textlink" onClick={() => setAll(true)}>Show {facts.length - 5} more</button>}</section>;
}
