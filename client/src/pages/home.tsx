import { useEffect, useState } from 'react';
import type { Card, Scenario } from '../../../shared/scenario.ts';
import { api } from '../api.ts';
import { Stage } from '../scene/stage.tsx';
import { Header, Link } from '../ui.tsx';

const none = new Set<string>(); const nothing = () => {};

export function Home() {
  const [cards, set] = useState<Card[] | null>(null); const [s, setS] = useState<Scenario | null>(null); const [error, setError] = useState('');
  useEffect(() => { document.title = 'Marion'; api.cards().then(set, (e) => setError(e.message)); api.scenario('deer_park').then(setS, nothing); }, []);
  return (
    <div className="home">
      <section className="hero">
        {s && <Stage s={s} run={null} looked={none} onLook={nothing} onCrew={nothing} focus="wide" markers={false} />}
        <Header><Link to="/report" className="button quiet">Upload a report</Link></Header>
        <div className="pitch">
          <h1><span>Real disasters.</span> <span>This time, you’re in charge.</span></h1>
          <p>Talk to a crew played by Gemini, find what nobody said, and change the ending.</p>
          <Link to="/play/deer_park" className="button primary">Play the refinery</Link>
        </div>
      </section>
      <section className="pick">
        <h2>Choose a simulation</h2>
        {error && <p className="problem">{error}</p>}
        <ul className="tiles">{cards ? cards.map((c) => <li key={c.id}><Link to={`/play/${c.id}`}><span className="picture"><img src={`/pictures/${c.id}.jpg`} alt="" width={1400} height={875} loading="lazy" /></span><div><h3>{c.title}</h3><span>{c.industry}</span></div><p>{c.hook}</p></Link></li>) : !error && [0, 1, 2, 3, 4].map((i) => <li key={i} aria-hidden="true"><span className="picture" /><i /></li>)}</ul>
      </section>
      <section className="own">
        <img src="/pictures/dow.jpg" alt="A chemical plant at dusk, built by Marion from the report on the 2023 Dow explosions" width={1400} height={875} loading="lazy" />
        <div><h2>Make one from your own report</h2><p>Marion built this plant from a 52-page report. Upload yours, then check every fact against its page before anyone plays.</p><Link to="/report" className="button quiet">Upload a report</Link></div>
      </section>
      <footer><p>Made from public reports by the CSB, NASA, the NTSB and the U.S.-Canada Power System Outage Task Force. They don’t endorse Marion. For practice, not for running a real site.</p><a href="https://github.com/amdonatusprince/marion" target="_blank" rel="noreferrer">Code on GitHub</a></footer>
    </div>
  );
}
