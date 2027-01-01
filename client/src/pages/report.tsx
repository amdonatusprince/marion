import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import type { Scenario } from '../../../shared/scenario.ts';
import { api, ApiError, mine, passes, the, type Report } from '../api.ts';
import { Stage } from '../scene/stage.tsx';
import { Button, go, Header, Icon, Link, Message, Page, toast } from '../ui.tsx';
import { PageOf } from './debrief.tsx';

const none = new Set<string>(); const nothing = () => {};
const say = (e: unknown) => (e instanceof ApiError ? e.message : 'Something went wrong. Try that again.');
const list = (names: string[]) => names.join(', ').replace(/, ([^,]*)$/, ' and $1');

export const ReportPage = ({ id }: { id?: string }) => (id ? <Build id={id} /> : <Upload />);

function Upload() {
  const [busy, setBusy] = useState(''); const [over, setOver] = useState(false); const [error, setError] = useState(''); const input = useRef<HTMLInputElement>(null); const old = mine.all();
  useEffect(() => { document.title = 'Play your own report – Marion'; }, []);
  const start = async (what: string, title: string, run: () => Promise<{ id: string; pass: string }>) => {
    setError(''); setBusy(what);
    try { const r = await run(); passes.add(r.id, r.pass); mine.put({ id: r.id, title }); go(`/report/${r.id}`); } catch (e) { setError(say(e)); setBusy(''); }
  };
  const take = (file?: File) => {
    if (!file || busy) return;
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return setError('Choose a PDF file.'); if (file.size > 25 * 1024 * 1024) return setError('This file is larger than 25 MB.');
    void start(`Uploading ${file.name}`, file.name.replace(/\.pdf$/i, ''), () => api.upload(file));
  };
  const drop = (e: DragEvent) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files[0]); };
  return (
    <><Header /><Page><div className="report">
      <h1>Play your own incident report</h1>
      <p className="lead">Upload an investigation report. In a few minutes you’ll have a draft simulation with its own scene, crew and endings. You check it, then your team can play it.</p>
      <div className={`drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop} aria-busy={!!busy}>
        <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { take(e.target.files?.[0]); e.target.value = ''; }} />
        {busy ? <p role="status">{busy}</p> : <><Button look="primary" icon="upload" onClick={() => input.current?.click()}>Choose a PDF</Button><p>Or drop it here. Up to 25 MB and 320 pages, with text you can select.</p></>}
      </div>
      {error && <p className="problem" role="alert">{error}</p>}
      <p className="small">Google’s Gemini reads the report. Marion keeps the simulation for 30 days and never saves the PDF. Don’t upload anything secret, restricted or personal.</p>
      <section><h2>No report to hand?</h2><p>Use the U.S. Chemical Safety Board’s report on the 2023 explosions at Dow in Plaquemine, Louisiana.</p><Button disabled={!!busy} onClick={() => start('Opening the Dow report', 'Dow Louisiana, 2023', api.sample)}>Build from the Dow report</Button></section>
      {old.length > 0 && <section><h2>Your reports</h2><ul className="mine-list">{old.map((m) => <li key={m.id}><Link to={`/report/${m.id}`}>{m.title}<Icon name="right" /></Link></li>)}</ul></section>}
    </div></Page></>
  );
}

const STEPS = [['reading', 'Read the report and copy out the facts'], ['auditing', 'Check who knew what'], ['writing', 'Write the orders and endings'], ['building', 'Build the scene'], ['testing', 'Play it through and look for giveaways']] as const;

function Build({ id }: { id: string }) {
  const [r, set] = useState<Report | null>(null); const [lost, setLost] = useState('');
  useEffect(() => {
    let timer = 0; let stop = false;
    const look = async () => {
      try { const x = await api.report(id); if (stop) return; set(x); if (x.scenario) mine.put({ id, title: x.scenario.title }); if (x.status === 'queued' || x.status === 'building') timer = window.setTimeout(look, 2000); }
      catch (e) { if (stop) return; if (e instanceof ApiError && e.status === 404) setLost('This simulation isn’t here any more. It may have been deleted, or the build may have stopped.'); else timer = window.setTimeout(look, 5000); }
    };
    void look(); return () => { stop = true; clearTimeout(timer); };
  }, [id]);
  useEffect(() => { document.title = `${r?.scenario?.title ?? 'Your report'} – Marion`; }, [r]);
  const forget = () => { mine.drop(id); passes.drop(id); go('/report'); };
  if (lost) return <><Header /><Page><Message title="Nothing to show" text={lost}><Button look="primary" onClick={forget}>Upload a report</Button></Message></Page></>;
  if (!r) return <><Header /><Page>{null}</Page></>;
  if (r.status === 'declined' || r.status === 'failed') return (
    <><Header /><Page><Message title="Marion couldn’t build this one" text={r.why}>{r.missing.length > 0 && <div><p>What was missing:</p><ul className="plain">{r.missing.map((m) => <li key={m}>{m}</li>)}</ul></div>}<Button look="primary" onClick={forget}>Try another report</Button></Message></Page></>
  );
  return r.scenario ? <Review r={r} s={r.scenario} set={set} forget={forget} /> : <Progress r={r} />;
}

function Progress({ r }: { r: Report }) {
  const at = STEPS.findIndex(([k]) => k === r.step); const [, tick] = useState(0); useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const s = Math.max(0, Math.floor((Date.now() - r.created) / 1000));
  return (
    <><Header /><Page><div className="report">
      <h1>Building your simulation</h1>
      <p className="lead">{r.status === 'queued' ? 'Two other reports are being built. Yours is next.' : 'This takes two to five minutes. You can leave this page and come back.'}</p>
      <ol className="steps">{STEPS.map(([k, label], i) => <li key={k} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}><span>{i < at ? <Icon name="check" /> : i + 1}</span><div><b>{label}</b>{i === at && <p role="status">{r.note}</p>}</div></li>)}</ol>
      <p className="small">{Math.floor(s / 60)}:{String(s % 60).padStart(2, '0')} so far</p>
    </div></Page></>
  );
}

function Review({ r, s, set, forget }: { r: Report; s: Scenario; set: (r: Report) => void; forget: () => void }) {
  const [shown, more] = useState(5); const [by, setBy] = useState(''); const [checked, setChecked] = useState(false); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const ask = useRef<HTMLDialogElement>(null);
  const job = (c: string) => the(s.crew.find((x) => x.id === c)?.job ?? c); const ready = r.status === 'approved'; const play = mine.all().find((m) => m.id === r.id)?.play;
  const approve = async (e: FormEvent) => {
    e.preventDefault(); if (!checked || by.trim().length < 2) return setError('Tick the box and say who checked it.'); setBusy(true); setError('');
    try { const a = await api.approve(r.id, by.trim()); mine.put({ id: r.id, title: s.title, play: a.play }); set(await api.report(r.id)); scrollTo(0, 0); } catch (x) { setError(say(x)); }
    setBusy(false);
  };
  const copy = async () => { const link = `${location.origin}/play/${r.id}#k=${play}`; try { await navigator.clipboard.writeText(link); toast('Link copied. Anyone with it can play.'); } catch { toast('Your browser wouldn’t copy the link.'); } };
  const remove = async () => { ask.current?.close(); try { await api.remove(r.id); toast('Simulation deleted.'); forget(); } catch (x) { toast(say(x)); } };
  const known = (f: Scenario['facts'][number]) => {
    const by = (basis: string) => f.known_by.filter((k) => k.basis === basis).map((k) => job(k.crew)); const [a, b] = [by('confirmed'), by('inferred')]; const verb = f.false_belief ? 'Believed by' : 'Known to';
    return a.length || b.length ? `${[a.length && `${verb} ${list(a)}`, b.length && `${a.length ? 'probably' : 'Probably known to'} ${list(b)}`].filter(Boolean).join(', ')}` : 'Nobody on the crew knew';
  };
  return (
    <>
      <div className="preview"><Stage s={s} run={null} looked={none} onLook={nothing} onCrew={nothing} focus="wide" markers={false} /><Header /></div>
      <Page><div className="report">
        <h1>{s.title}</h1><p className="lead">{s.hook}</p>
        {ready ? <><div className="row"><Link to={`/play/${r.id}`} className="button primary">Play it</Link>{play && <Button onClick={copy}>Copy a link for your team</Button>}</div><p className="small">{s.review.note} It will be deleted {r.days} days after it was made.</p></>
          : <p className="small">This is a draft. Nobody can play it until you’ve checked it against your report.</p>}

        <section><h2>The facts</h2><p>Code found every quote word for word on its page. Check that each sentence says what the quote says.</p>
          <ul className="facts-list">{s.facts.slice(0, shown).map((f) => <Fact key={f.id} r={r} s={s} f={f} known={known(f)} set={set} locked={ready} />)}</ul>
          {shown < s.facts.length && <Button onClick={() => more(shown + 5)}>Show more facts</Button>}</section>

        <section><h2>The orders a player can give</h2><ul className="plain">{s.orders.map((o) => <li key={o.id}><b>{o.label}</b><p>{o.result}</p></li>)}</ul></section>
        <section><h2>How it can end</h2><ul className="plain">{s.endings.map((e) => <li key={e.id}><b>{e.title}</b><p>{e.text}</p></li>)}</ul></section>
        {r.notes.length > 0 && <section><h2>What Marion left out or changed</h2><ul className="plain">{r.notes.slice(0, 12).map((n) => <li key={n}><p>{n}</p></li>)}</ul></section>}

        {!ready && <form className="approve" onSubmit={approve}><h2>Approve it</h2>
          <label className="tick"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} />I compared the facts, orders and endings with the report</label>
          <label className="field">Who checked it?<input value={by} maxLength={80} placeholder="Name and job" autoComplete="name" onChange={(e) => setBy(e.target.value)} /></label><p className="small">Players will see this.</p>
          {error && <p className="problem" role="alert">{error}</p>}
          <div className="row"><Button look="primary" type="submit" disabled={busy}>Approve and make it playable</Button><Button onClick={() => ask.current?.showModal()}>Delete it</Button></div></form>}
        {ready && <div className="row"><Button onClick={() => ask.current?.showModal()}>Delete this simulation</Button></div>}
      </div></Page>
      <dialog ref={ask} aria-labelledby="ask"><h2 id="ask">Delete this simulation?</h2><p>It can’t be brought back, and shared links will stop working.</p><div className="row"><Button look="primary" onClick={remove}>Delete it</Button><Button onClick={() => ask.current?.close()}>Keep it</Button></div></dialog>
    </>
  );
}

function Fact({ r, s, f, known, set, locked }: { r: Report; s: Scenario; f: Scenario['facts'][number]; known: string; set: (r: Report) => void; locked: boolean }) {
  const [text, edit] = useState<string | null>(null); const [error, setError] = useState('');
  const save = async (e: FormEvent) => { e.preventDefault(); try { set(await api.reword(r.id, f.id, text!.trim())); edit(null); setError(''); } catch (x) { setError(say(x)); } };
  return (
    <li>
      {text === null ? <div className="statement"><b>{f.statement}</b>{!locked && <button type="button" className="textlink" onClick={() => edit(f.statement)}>Reword</button>}</div>
        : <form onSubmit={save}><label className="field">What was true<textarea value={text} rows={3} maxLength={320} autoFocus onChange={(e) => edit(e.target.value)} /></label>{error && <p className="problem" role="alert">{error}</p>}<div className="row"><Button type="submit">Save wording</Button><Button onClick={() => { edit(null); setError(''); }}>Cancel</Button></div></form>}
      <blockquote>“{f.quote}”</blockquote><p className="small">From <PageOf s={s} page={f.page} />. {known}.{f.false_belief && ' It wasn’t true.'}</p>
    </li>
  );
}
