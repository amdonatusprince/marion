import { useEffect, useState } from 'react';
import type { Card, Scenario } from '../../../shared/scenario.ts';
import { api } from '../api.ts';
import { Stage } from '../scene/stage.tsx';
import { Header, Icon, Link } from '../ui.tsx';

const none = new Set<string>(); const nothing = () => {};

export function Home() {
  const [cards, set] = useState<Card[] | null>(null); const [s, setS] = useState<Scenario | null>(null); const [error, setError] = useState('');
  useEffect(() => { document.title = 'Marion'; api.cards().then(set, (e) => setError(e.message)); api.scenario('deer_park').then(setS, nothing); }, []);
  return (
    <div className="home">
      <section className="hero">
        {s && <Stage s={s} run={null} looked={none} onLook={nothing} onCrew={nothing} focus="wide" markers={false} />}
        <Header><Link to="/report" className="button quiet">Use your own report</Link></Header>
        <div className="pitch">
          <p>Marion turns real industry disasters into simulations you can play. You’re in charge. The crew talks back.</p>
          <h1>A crew is about to open a pipe they believe is empty.</h1>
          <Link to="/play/deer_park" className="button primary">Take charge</Link>
        </div>
      </section>
      <section className="pick" aria-label="Simulations">
        <h2>Five days that could have gone differently</h2>
        {error && <p className="problem">{error}</p>}
        <ul>{cards ? cards.map((c) => <li key={c.id}><Link to={`/play/${c.id}`}><img src={`/pictures/${c.id}.jpg`} alt="" width={720} height={450} loading="lazy" /><div><h3>{c.title}</h3><p>{c.hook}</p></div><span>{c.industry}, {c.date.split(' ').at(-1)}</span><Icon name="right" /></Link></li>) : !error && [0, 1, 2, 3, 4].map((i) => <li key={i} className="ghost" />)}</ul>
      </section>
      <section className="own">
        <h2>Play your own incident report</h2>
        <p>Upload an investigation report. Gemini finds who knew what, writes the simulation and shows you the page behind every fact. You approve it before anyone plays.</p>
        <Link to="/report" className="button quiet">Upload a report</Link>
      </section>
      <footer><p>Built from public reports by the CSB, NASA, the NTSB and the U.S.-Canada Power System Outage Task Force, who don’t endorse Marion. For practice, not for running a real site.</p><a href="https://github.com/amdonatusprince/marion" target="_blank" rel="noreferrer">See the code on GitHub</a></footer>
    </div>
  );
}
