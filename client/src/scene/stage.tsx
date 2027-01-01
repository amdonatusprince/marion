import { useEffect, useMemo, useRef, useState } from 'react';
import { met, type World } from '../../../shared/engine.ts';
import type { Scenario, Scene2D } from '../../../shared/scenario.ts';
import type { Run } from '../run.ts';
import { calm, Icon } from '../ui.tsx';
import { Chart, reading } from './chart.ts';
import { figureFor, Site3D } from './site3d.ts';

type Mark = { id: string; label: string; crew?: string; seen?: boolean };
const GAP = 46;

/** Nudges markers apart so none of them covers another. */
function spread(list: { x: number; y: number }[]) {
  for (let pass = 0; pass < 6; pass++) for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i]; const b = list[j]; let dx = b.x - a.x; let dy = b.y - a.y; let d = Math.hypot(dx, dy);
    if (d >= GAP) continue; if (d < 0.5) { dx = (i % 2 ? 1 : -1) * 0.6; dy = -0.8; d = 1; }
    const k = (GAP - d) / 2 / d; a.x -= dx * k; a.y -= dy * k; b.x += dx * k; b.y += dy * k;
  }
}

/** What both kinds of scene can do, so the game treats them alike. */
type View = { bare?: boolean; resting: boolean; beside?: (left: number, below: number) => void; cover: (px: number) => void; update(world: World): void; focus(name: string, seconds?: number): void; dispose(): void; onFrame: ((place: (id: string) => { x: number; y: number; seen: boolean } | null) => void) | null };
/** The parts of a play-through a scene needs. The home page has them too, without a player. */
type Show = Pick<Run, 'world' | 'now' | 'phase' | 'subscribe'>;
type Props = { s: Scenario; run: Show | null; looked: Set<string>; onLook: (id: string) => void; onCrew: (id: string) => void; focus: string; markers: boolean; rest?: boolean };

/** The scene, with a real button over everything worth looking at. */
export function Stage({ s, run, looked, onLook, onCrew, focus, markers, rest = false }: Props) {
  const holder = useRef<HTMLDivElement>(null); const view = useRef<View | null>(null); const layer = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false); const { scene } = s;
  const inHand = useMemo(() => (scene.view === '2d' ? scene.places.filter((p) => !p.x && !p.y && p.inspect) : []), [scene]);
  const marks = useMemo<Mark[]>(() => [
    ...(scene.view === '3d_site' ? s.crew.flatMap((c) => { const f = figureFor(c, scene); return f ? [{ id: f.id, label: c.job, crew: c.id }] : []; }) : []),
    ...(scene.view === '3d_site' ? scene.objects : scene.places.filter((p) => p.x || p.y)).filter((o) => o.inspect).map((o) => ({ id: o.id, label: o.label })),
  ], [s]);

  useEffect(() => {
    let x: View;
    try { const opts = { mode: run && run.phase !== 'show' ? 'play' as const : 'home' as const, still: calm() }; x = scene.view === '3d_site' ? new Site3D(holder.current!, scene, opts) : new Chart(holder.current!, scene, opts); } catch { setFailed(true); return; }
    view.current = x;
    x.onFrame = (place) => {
      if (!layer.current) return;
      const els = [...layer.current.children] as HTMLElement[];
      const spots = els.map((el) => { const p = place(el.dataset.id!); return { el, x: p?.x ?? 0, y: p?.y ?? 0, seen: !!p?.seen }; });
      spread(spots.filter((p) => p.seen));
      for (const p of spots) { p.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`; p.el.style.visibility = p.seen ? 'visible' : 'hidden'; }
    };
    const push = () => run && x.update(run.world); push();
    const off = run?.subscribe(push);
    return () => { off?.(); x.dispose(); view.current = null; };
  }, [s, run]);
  useEffect(() => { view.current?.focus(focus.split('#')[0], run?.phase === 'show' ? 0 : undefined); }, [focus]);
  useEffect(() => { if (view.current) view.current.resting = rest; }, [rest]);
  useEffect(() => {
    const sheet = run?.phase === 'brief' ? document.querySelector<HTMLElement>('.sheet') : null; const fit = () => { const box = holder.current; if (box) view.current?.cover(sheet && sheet.offsetWidth > box.clientWidth * 0.7 ? Math.min(sheet.offsetHeight, box.clientHeight - 140) : 0); };
    fit(); const pitch = run?.phase === 'show' ? document.querySelector<HTMLElement>('.pitch') : null;
    if (pitch) { // The headline covers a corner on a wide screen, the lower part on a tablet, and nothing on a phone.
      const aside = () => { const over = getComputedStyle(pitch).position === 'absolute'; const wide = innerWidth > 1000; view.current?.beside?.(over && wide ? pitch.offsetWidth : 0, over && !wide ? pitch.offsetHeight : 0); }; aside(); const w = new ResizeObserver(aside); w.observe(pitch); w.observe(holder.current!); return () => w.disconnect(); }
    if (!sheet) return; const w = new ResizeObserver(fit); w.observe(sheet); w.observe(holder.current!); return () => w.disconnect();
  }, [run?.phase, s]);
  const over = run?.phase === 'debrief'; useEffect(() => { if (view.current) view.current.bare = over; }, [over]);

  return (
    <div className={`stage ${scene.view === '2d' ? scene.theme : 'site'}`} ref={holder}>
      {failed && <p className="nogl">This browser can’t draw the scene. You can still play with the radio, notes and orders.</p>}
      {markers && !failed && <div className="marks" ref={layer}>{marks.map((m) => (
        <button key={m.id} type="button" data-id={m.id} className={`mark ${m.crew ? 'crew' : ''} ${looked.has(m.id) ? 'done' : ''}`} onClick={() => (m.crew ? onCrew(m.crew) : onLook(m.id))}><span>{m.label}</span></button>
      ))}</div>}
      {run && run.phase !== 'brief' && run.phase !== 'debrief' && scene.view === '2d' && (scene.gauges.length > 0 || inHand.length > 0) && <div className="rail">
        {scene.gauges.filter((g) => run.phase !== 'show' || reading(g.keys, run.now) >= g.min).map((g) => <Gauge key={g.id} g={g} run={run} seen={looked.has(g.id)} onLook={markers && g.inspect ? () => onLook(g.id) : undefined} />)}
        {markers && inHand.length > 0 && <div className="inhand">{inHand.map((p) => <button key={p.id} type="button" className={looked.has(p.id) ? 'done' : ''} onClick={() => onLook(p.id)}><Icon name="eye" />{p.label}</button>)}</div>}
      </div>}
    </div>
  );
}

/** A dial with a needle. It shows what the crew's own instruments said, right or wrong. */
function Gauge({ g, run, seen, onLook }: { g: Scene2D['gauges'][number]; run: Show; seen: boolean; onLook?: () => void }) {
  const keys = g.alternatives.find((a) => met(run.world, a.when))?.keys ?? g.keys; const v = reading(keys, run.now); const none = v < g.min;
  const at = (x: number) => Math.PI * (1 - Math.min(1, Math.max(0, (x - g.min) / (g.max - g.min)))); const on = (a: number, r: number) => `${(50 + Math.cos(a) * r).toFixed(2)} ${(50 - Math.sin(a) * r).toFixed(2)}`;
  const arc = (from: number, to: number, r: number) => `M${on(at(from), r)}A${r} ${r} 0 0 1 ${on(at(to), r)}`;
  const bad = !none && ((g.danger.below !== null && v < g.danger.below) || (g.danger.above !== null && v > g.danger.above));
  const digits = Math.abs(g.max - g.min) > 400 ? 0 : Math.abs(g.max - g.min) < 30 ? 1 : 0; const round = Math.abs(g.max - g.min) > 2000 ? Math.round(v / 50) * 50 : Number(v.toFixed(digits));
  const text = none ? 'No reading' : `${round.toLocaleString('en-US')}${/^[%°]/.test(g.unit) ? '' : ' '}${g.unit}`; const left = g.rate && met(run.world, g.rate.when) ? Math.max(0, Math.round(v / g.rate.per_minute)) : null;
  const Tag = onLook ? 'button' : 'div';
  return (
    <Tag className={`gauge ${bad ? 'bad' : ''} ${seen ? 'done' : ''}`} {...(onLook ? { type: 'button' as const, onClick: onLook } : {})}>
      <svg viewBox="0 0 100 58" aria-hidden="true"><path d={arc(g.min, g.max, 42)} className="face" />
        {g.danger.below !== null && g.danger.below > g.min && <path d={arc(g.min, Math.min(g.danger.below, g.max), 42)} className="danger" />}{g.danger.above !== null && g.danger.above < g.max && <path d={arc(Math.max(g.danger.above, g.min), g.max, 42)} className="danger" />}
        {!none && <path d={`M${on(at(v) + Math.PI / 2, 2.4)}L${on(at(v), 36)}L${on(at(v) - Math.PI / 2, 2.4)}Z`} className="needle" />}<circle cx="50" cy="50" r="4" className="pin" /></svg>
      <b>{text}</b><span>{g.label}</span>{left !== null && <strong>{left} min left</strong>}
    </Tag>
  );
}

/** Where the camera goes when a crew member is called. */
export function spotForCrew(s: Scenario, crew: string): string {
  if (s.scene.view !== '3d_site') return 'wide';
  return figureFor(s.crew.find((c) => c.id === crew)!, s.scene)?.id ?? 'wide';
}
