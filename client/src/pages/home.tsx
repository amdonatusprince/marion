import { memo, useEffect, useMemo, useRef, useState } from 'react';
import type { Card, Scenario } from '../../../shared/scenario.ts';
import { api } from '../api.ts';
import { Reel } from '../reel.ts';
import { Stage } from '../scene/stage.tsx';
import { Button, calm, Digits, Header, Icon, IconButton, Link } from '../ui.tsx';

const none = new Set<string>(); const nothing = () => {};
/** How long each simulation stays up. Without motion, it shows one still moment instead. */
const SECONDS = 9; const STILL = 0.3;

/** One simulation behind the headline. Its picture shows until the scene itself is ready. */
const Scene = memo(function Scene({ id, bright, s, on, k, still }: { id: string; bright: boolean; s?: Scenario | null; on: boolean; k: number; still: boolean }) {
  const [up, setUp] = useState(on); const [seen, setSeen] = useState(on); const reel = useMemo(() => (s ? new Reel(s) : null), [s]);
  useEffect(() => { if (on) { setUp(true); setSeen(true); return; } const t = setTimeout(() => setUp(false), 500); return () => clearTimeout(t); }, [on]);
  useEffect(() => { if (on) reel?.go(k); }, [reel, on, k]);
  // The 3D scene takes a moment to build, so it stays in the page and rests. The 2D ones start fresh each time.
  const show = s && reel && (up || (seen && s.scene.view === '3d_site'));
  return (
    <div className={`scene ${bright ? 'bright' : ''} ${on ? 'on' : ''}`} aria-hidden={!on}>
      <img src={`/pictures/${id}.jpg`} alt="" width={1400} height={875} />
      {show && <Stage s={s} run={reel} looked={none} onLook={nothing} onCrew={nothing} focus={id === 'blackout_2003' ? 'above' : 'wide'} markers={false} rest={still || !up} />}
      {show && <div className="clock" aria-hidden="true"><Digits start={s.clock.start} minute={reel.now} /></div>}
    </div>
  );
});

function Hero({ cards }: { cards: Card[] }) {
  const [all, setAll] = useState<Record<string, Scenario | null>>({}); const [{ at, k }, move] = useState({ at: 0, k: calm() ? STILL : 0 });
  /** It goes through them all, stays on the one the visitor picked, or stands still. */
  const [mode, setMode] = useState<'all' | 'one' | 'still'>(calm() ? 'still' : 'all'); const touch = useRef(0);
  const card = cards[at]; const ready = all[card.id] !== undefined;
  useEffect(() => { let off = false; (async () => { for (const c of cards) { const s = await api.scenario(c.id).catch(() => null); if (off) return; setAll((a) => ({ ...a, [c.id]: s })); } })(); return () => { off = true; }; }, [cards]);
  useEffect(() => {
    if (mode === 'still' || !ready) return; let last = performance.now();
    const t = setInterval(() => { const now = performance.now(); const dt = Math.min(0.5, (now - last) / 1000); last = now; if (document.hidden) return; move((p) => { const next = p.k + dt / SECONDS; return next < 1 ? { ...p, k: next } : mode === 'all' ? { at: (p.at + 1) % cards.length, k: 0 } : p.k === 1 ? p : { ...p, k: 1 }; }); }, 100);
    return () => clearInterval(t);
  }, [mode, ready, cards]);
  const pick = (i: number) => { const n = (i + cards.length) % cards.length; if (calm()) move({ at: n, k: STILL }); else { setMode('one'); move({ at: n, k: 0 }); } };
  return (
    <section className="hero">
      <div className="screen" onTouchStart={(e) => { touch.current = e.touches[0].clientX; }} onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - touch.current; if (Math.abs(d) > 48) pick(at + (d < 0 ? 1 : -1)); }}>
        {cards.map((c, i) => <Scene key={c.id} id={c.id} bright={c.view === '3d_site'} s={all[c.id]} on={i === at} k={i === at ? k : 0} still={mode === 'still' && !calm()} />)}
        <Header><Link to="/report" className="button quiet">Upload a report</Link></Header>
        <div className="pitch">
          <h1>Marion turns critical industry disasters into simulations <em>you can play<svg viewBox="0 0 300 80" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M206 7C120 0 10 10 5 40c-5 30 96 37 176 34 78-3 117-19 114-41C292 9 196 3 96 13" /></svg></em>, <span>powered by Gemini.</span></h1>
          <p key={card.id}>{card.hook}</p>
          <Link to={`/play/${card.id}`} className="button primary"><Icon name="play" />Play {card.title}</Link>
        </div>
      </div>
      <div className="dock">
        <ul>{cards.map((c, i) => <li key={c.id}><button type="button" aria-pressed={i === at} onClick={() => pick(i)}><img src={`/pictures/${c.id}.jpg`} alt="" width={1400} height={875} /><span><b>{c.title}</b>{c.industry}</span><i style={{ transform: `scaleX(${i === at ? (mode === 'one' ? 1 : k) : 0})` }} /></button></li>)}</ul>
        {!calm() && <IconButton icon={mode === 'all' ? 'pause' : 'play'} label={mode === 'all' ? 'Pause' : 'Show all five'} onClick={() => setMode(mode === 'all' ? 'still' : 'all')} />}
      </div>
    </section>
  );
}

/** Word for word what Gemini said, from evals/results/memory.json and the README picture. */
const ANSWERS = [
  { ask: 'Ask the boilermakers', who: 'Boilermakers', said: 'We just look for a tag or an unlocked red lock. We don’t use the list.' },
  { ask: 'Ask the day shift operator', who: 'Day shift operator', said: 'We don’t put red flange locks on this unit, so a lock won’t show which flange to open. I don’t know how the boilermakers find each blind, maybe ask the contract foreman.' },
];

/** Two real answers that only make sense together. It's the whole game in two presses. */
function Ask() {
  const [heard, set] = useState([false, false]); const both = heard.every(Boolean);
  return (
    <section className="ask">
      <img src="/pictures/platform.jpg" alt="Two workers on a refinery platform, each facing an identical pipe" width={1600} height={900} loading="lazy" />
      <div className="try">
        <h2>How do they know which pipe to open?</h2>
        <ul aria-live="polite">{ANSWERS.map((a, i) => <li key={a.ask}>{heard[i] ? <p><b>{a.who}</b>{a.said}</p> : <Button onClick={() => set(heard.map((h, j) => h || j === i))}>{a.ask}</Button>}</li>)}</ul>
        {both && <div className="row"><p>Neither has told the other. You still can.</p><Link to="/play/deer_park" className="button primary">Play the refinery</Link></div>}
        <p className="small">Gemini’s own answers, recorded during testing.</p>
      </div>
    </section>
  );
}

/** Kept after the first visit, so coming back from a simulation shows the page at once. */
let kept: Card[] | null = null;

export function Home() {
  const [cards, set] = useState(kept); const [error, setError] = useState('');
  useEffect(() => { document.title = 'Marion'; if (!kept) api.cards().then((c) => set((kept = c)), (e) => setError(e.message)); }, []);
  return (
    <main className="home">
      {cards ? <Hero cards={cards} /> : <section className="hero"><div className="screen"><Header /></div>{error && <p className="pitch problem" role="alert">{error}</p>}</section>}
      <Ask />
      <section className="own">
        <div><h2>Make one from your own report</h2><p>Marion built this plant from a 52-page report. Upload yours, then check every fact against its page before anyone plays.</p><Link to="/report" className="button quiet"><Icon name="upload" />Upload a report</Link></div>
        <img src="/pictures/dow.jpg" alt="A chemical plant at dusk, built by Marion from the report on the 2023 Dow explosions" width={1400} height={875} loading="lazy" />
      </section>
    </main>
  );
}
