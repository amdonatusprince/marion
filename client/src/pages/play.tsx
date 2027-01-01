import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { inspectables } from '../../../shared/engine.ts';
import { clockLabel, type Scenario } from '../../../shared/scenario.ts';
import { api, the } from '../api.ts';
import { sounds } from '../audio.ts';
import { Run, useRun } from '../run.ts';
import { spotForCrew, Stage } from '../scene/stage.tsx';
import { Button, Header, Icon, IconButton, Link, Message, Page, toast } from '../ui.tsx';
import { Voice } from '../voice.ts';
import { DebriefView, source } from './debrief.tsx';

const OPENERS = ['What are you doing right now?', 'Is anything worrying you?', 'What have you been told?'];

export function Play({ id }: { id: string }) {
  const [s, set] = useState<Scenario | null>(null); const [error, setError] = useState(''); const [round, again] = useState(0);
  useEffect(() => { set(null); setError(''); api.scenario(id).then(set, (e) => setError(e.message)); }, [id]);
  useEffect(() => { if (s) document.title = `${s.title}, Marion`; }, [s]);
  if (error) return <><Header /><Page><Message title="We couldn’t open this simulation" text={error}><Link to="/" className="button primary">See all simulations</Link></Message></Page></>;
  if (!s) return <div className="blank" aria-busy="true" />;
  return <Game key={`${id}${round}`} s={s} again={() => again((n) => n + 1)} />;
}

function Game({ s, again }: { s: Scenario; again: () => void }) {
  const run = useRun(useMemo(() => new Run(s), [s]));
  const [focus, setFocus] = useState('wide'); const [panel, setPanel] = useState<'notes' | 'orders' | null>(null); const open = useRef(panel); open.current = panel;
  const [looked, setLooked] = useState(new Set<string>()); const [text, setText] = useState('');
  const [muted, setMuted] = useState(sounds.muted); const box = useRef<HTMLInputElement>(null);
  const [, redraw] = useState(0); const voice = useMemo(() => new Voice(run, () => redraw((n) => n + 1), toast), [run]);
  useEffect(() => () => { voice.close(); run.stop(); sounds.end(); }, [run]);
  useEffect(() => { run.onMoment = (m) => sounds.moment(m.sound); }, [run]);

  const call = (crew: string) => { run.select(crew); setFocus(`${spotForCrew(s, crew)}#${Date.now()}`); };
  const look = (object: string) => {
    run.look(object); setLooked((l) => new Set(l).add(object)); setFocus(`${object}#${Date.now()}`);
    const o = inspectables(s).find((x) => x.id === object)!; run.news.push({ minute: run.now, kind: 'event', id: object, text: o.inspect, sound: 'none', look: true }); run.changed();
  };
  const begin = (slow: boolean) => { sounds.begin(s); run.start(slow); call(run.crew); };
  const send = (e?: FormEvent, say = text) => { e?.preventDefault(); if (!say.trim() || run.waiting) return; setText(''); void run.ask(say); };

  // At the end, pull back and let the player take it in before the debrief.
  useEffect(() => {
    if (run.phase !== 'ending') return;
    voice.close(); setPanel(null); setFocus(`${s.endings.find((e) => e.id === run.world.ending)?.outcome === 'averted' ? 'wide' : 'above'}#end`); sounds.ending(s.endings.find((e) => e.id === run.world.ending)!.outcome);
    const t = setTimeout(() => run.show('debrief'), 9000); return () => clearTimeout(t);
  }, [run.phase]);
  useEffect(() => {
    // Space talks, unless it is being typed or is pressing some other button.
    const talks = (e: KeyboardEvent) => { const x = e.target as HTMLElement; return e.code === 'Space' && (x === document.body || !!x.closest('.talk, .people, .mark') || (x === box.current && !box.current!.value)); };
    const down = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.repeat) { if (open.current) setPanel(null); else run.hold('player', !run.paused); } if (talks(e)) { e.preventDefault(); if (!e.repeat) void voice.press(); } };
    const up = (e: KeyboardEvent) => { if (e.code === 'Space' && voice.state === 'listening') { e.preventDefault(); voice.release(); } };
    addEventListener('keydown', down); addEventListener('keyup', up); return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); };
  }, [voice]);

  const live = run.phase === 'live'; const ending = s.endings.find((e) => e.id === run.world.ending);
  const talk = run.talk[run.crew]; const mine = talk.findLast((l) => l.who === 'player'); const theirs = talk.at(-1)?.who === 'crew' ? talk.at(-1) : null;
  const pending = run.world.pending && s.orders.find((o) => o.id === run.world.pending!.order)!;
  const found = Object.keys(run.world.learned).length;

  return (
    <div className={`game ${run.phase} ${panel ? 'with-panel' : ''}`}>
      <Stage s={s} run={run} looked={looked} onLook={look} onCrew={call} focus={focus} markers={live} />
      {run.phase === 'brief' && <Brief s={s} begin={begin} />}
      {(live || run.phase === 'ending') && <div className="hud">
        <div className="clock" role="timer" aria-label={run.label}><Digits run={run} /><span>{s.seat.job}</span></div>
        {live && <nav className="tools">
          <IconButton icon={run.paused ? 'play' : 'pause'} label={run.paused ? 'Resume' : 'Pause'} onClick={() => run.hold('player', !run.paused)} />
          <IconButton className="button icon sound" icon={muted ? 'mute' : 'sound'} label={muted ? 'Turn sound on' : 'Turn sound off'} onClick={() => setMuted(sounds.mute(!muted))} />
          <Button aria-expanded={panel === 'notes'} onClick={() => setPanel(panel === 'notes' ? null : 'notes')}>Notes{found > 0 && <em>{found}</em>}</Button>
          <Button aria-expanded={panel === 'orders'} onClick={() => setPanel(panel === 'orders' ? null : 'orders')}>Orders</Button>
        </nav>}
      </div>}
      <World run={run} />
      {run.phase === 'ending' && ending && <div className="finale"><h1>{ending.title}</h1><Button look="primary" onClick={() => run.show('debrief')}>See what happened</Button></div>}
      {live && run.paused && <div className="paused"><p>Paused</p><Button look="primary" icon="play" autoFocus onClick={() => run.hold('player', false)}>Resume</Button><Button icon={muted ? 'mute' : 'sound'} onClick={() => setMuted(sounds.mute(!muted))}>{muted ? 'Turn sound on' : 'Turn sound off'}</Button><Link to="/">Leave this simulation</Link></div>}
      {live && panel && <aside className="panel" aria-label={panel === 'notes' ? 'Notes' : 'Orders'}>
        <div className="panel-head"><h2>{panel === 'notes' ? 'What you know' : 'Orders you can give'}</h2><IconButton icon="close" label="Close" onClick={() => setPanel(null)} /></div>
        {panel === 'notes' ? <Notes run={run} pass={(t) => { send(undefined, t); if (innerWidth < 900) setPanel(null); }} /> : <Orders run={run} give={(o) => { run.give(o); setFocus(`${spotForCrew(s, run.crew)}#${Date.now()}`); setPanel(null); }} />}
      </aside>}
      {live && <section className="radio" aria-label="Radio">
        {(run.world.working.length > 0 || run.safe !== null) && !run.waiting && !pending && <Button className="skip" aria-pressed={!!run.fast} onClick={() => run.skip()}>{run.fast ? 'Skipping ahead' : run.safe !== null ? (run.won ? 'See how it ends' : 'Leave it there and see how it ends') : 'Skip ahead until it’s done'}</Button>}
        <div className="lines" aria-live="polite">
          {mine && <p className="mine">{mine.text}</p>}
          {voice.state === 'listening' ? <p className="theirs">Listening</p> : run.waiting === run.crew || voice.state === 'thinking' ? <p className="theirs wait"><b>{run.name.job}</b><span className="dots" aria-label="is answering"><i /><i /><i /></span></p> : theirs && <p className="theirs"><b>{run.name.job}</b>{theirs.text}</p>}
          {run.error && <p className="problem" role="alert">{run.error}</p>}
          {!talk.length && <div className="openers">{OPENERS.map((q) => <button type="button" key={q} className="button quiet" onClick={() => send(undefined, q)}>{q}</button>)}</div>}
        </div>
        <div className="people" role="group" aria-label="Who you’re talking to">{s.crew.map((c) => <button type="button" key={c.id} aria-pressed={c.id === run.crew} onClick={() => call(c.id)}><b>{c.job}</b><span>{c.place}</span></button>)}</div>
        {pending ? <div className="confirm" role="alertdialog" aria-label="Confirm this order"><p>{pending.label}</p><Talk voice={voice} quiet /><Button look="primary" icon="check" autoFocus={!run.spoken} onClick={() => run.confirm()}>Confirm</Button><Button onClick={() => { run.cancel(); box.current?.focus(); }}>Cancel</Button></div>
          : <form className="say" onSubmit={send}>
            <Talk voice={voice} />
            <input ref={box} value={text} onChange={(e) => setText(e.target.value)} maxLength={400} placeholder={`Ask ${the(run.name.job)} something`} aria-label={`Message to ${the(run.name.job)}`} autoComplete="off" enterKeyHint="send" />
            <IconButton icon="send" label="Send" type="submit" disabled={!text.trim() || !!run.waiting} />
          </form>}
      </section>}
      {run.phase === 'debrief' && <DebriefView run={run} again={again} />}
    </div>
  );
}

/** Hold it while you talk, or tap once to start and once to stop. */
function Talk({ voice, quiet }: { voice: Voice; quiet?: boolean }) {
  const since = useRef(0); const on = voice.state === 'listening';
  return <button type="button" className={`button talk ${quiet ? 'quiet' : 'primary'} ${on ? 'on' : ''}`} aria-pressed={on}
    onPointerDown={(e) => { if (e.button) return; e.preventDefault(); if (on) { voice.release(); since.current = 0; return; } since.current = Date.now(); e.currentTarget.setPointerCapture(e.pointerId); void voice.press(); }}
    onPointerUp={() => { if (since.current && Date.now() - since.current > 350) voice.release(); since.current = 0; }} onPointerCancel={() => voice.release()} onContextMenu={(e) => e.preventDefault()}
    onKeyDown={(e) => { if (e.key === 'Enter' && !e.repeat) { e.preventDefault(); if (on) voice.release(); else void voice.press(); } }}><Icon name="mic" /><span>{on ? 'Listening' : 'Hold to talk'}</span></button>;
}

function Digits({ run }: { run: Run }) {
  const [h, m] = run.label.split(' ')[0].split(':');
  return <b aria-hidden="true">{h}<i>:</i>{m}<small><i>:</i>{String(run.seconds).padStart(2, '0')}</small></b>;
}

function Brief({ s, begin }: { s: Scenario; begin: (slow: boolean) => void }) {
  const [slow, setSlow] = useState(false); const row = useRef<HTMLDivElement>(null);
  // Enter starts the game, but a long briefing still opens at the top.
  useEffect(() => row.current?.querySelector('button')?.focus({ preventScroll: true }), []);
  return (
    <div className="brief"><div className="sheet">
      <Link to="/" className="backlink"><Icon name="back" size={18} />All simulations</Link>
      <h1 className={s.hook.length > 90 ? 'long' : ''}>{s.hook}</h1>
      <p className="where">{s.place[0].toUpperCase() + s.place.slice(1)}, {s.date}, {clockLabel(s.clock.start, 0)}</p>
      <div className="text">{s.seat.brief.map((b) => <p key={b}>{b}</p>)}<p>Ask your crew what they know. Each of them knows something the others don’t. Then give your orders.</p><p>Hold Space to talk on the radio, or type. What you say goes to Google’s Gemini, which plays the crew.</p></div>
      <div className="row" ref={row}><Button look="primary" onClick={() => begin(slow)}>Take charge</Button><label className="tick"><input type="checkbox" checked={slow} onChange={(e) => setSlow(e.target.checked)} />Run the clock at half speed</label></div>
    </div></div>
  );
}

/** What the world just did, in a line of plain text. When much happens at once, each line still gets time to be read. */
function World({ run }: { run: Run }) {
  const [at, show] = useState(0); const since = useRef(0); const { news } = run; const m = news[at]; const last = news.length - 1; const jump = at < last && (news[last].look || run.phase === 'ending');
  useEffect(() => { since.current = Date.now(); }, [at, !!m]);
  useEffect(() => { if (jump) { show(last); return; } if (!m) return; const t = setTimeout(() => show(at + 1), at < last ? Math.max(0, 2600 - (Date.now() - since.current)) : Math.max(6000, m.text.length * 75)); return () => clearTimeout(t); }, [at, last, jump]);
  return <div className="world" role="status">{m && run.phase !== 'debrief' && <p key={at}>{m.text}</p>}</div>;
}

function Notes({ run, pass }: { run: Run; pass: (text: string) => void }) {
  const { s, world } = run; const list = Object.entries(world.learned).sort((a, b) => b[1].minute - a[1].minute);
  if (!list.length) return <p className="none">Nothing yet. Ask your crew, or look around the site.</p>;
  return <ul className="notes">{list.map(([id, l]) => {
    const f = s.facts.find((x) => x.id === id)!; 
    const knows = f.known_by.some((k) => k.crew === run.crew) || `${run.crew}:${id}` in world.told;
    return <li key={id}><p>{f.statement}</p><div><span>{source(s, f, l.from)}, {clockLabel(s.clock.start, l.minute)}</span>{!knows && <button type="button" className="textlink" disabled={!!run.waiting} onClick={() => pass(f.statement)}>Tell {the(run.name.job)}</button>}</div></li>;
  })}</ul>;
}

function Orders({ run, give }: { run: Run; give: (order: string) => void }) {
  const { s, world } = run;
  return <div className="orders">{s.crew.map((c) => {
    const list = s.orders.filter((o) => o.to === c.id); if (!list.length) return null;
    return <section key={c.id}><h3>{c.job}</h3>{list.map((o) => {
      const busy = world.working.find((w) => w.order === o.id); const done = world.done.includes(o.id);
      return <button type="button" key={o.id} className="order" disabled={!!busy || done || !!world.pending} onClick={() => give(o.id)}><span>{o.label}</span>{busy ? <em>Under way</em> : done ? <em>Done</em> : <Icon name="right" size={18} />}</button>;
    })}</section>;
  })}</div>;
}
