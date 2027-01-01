import { useEffect, useMemo, useRef, useState } from 'react';
import { inspectables } from '../../../shared/engine.ts';
import type { Scene3D, Scenario } from '../../../shared/scenario.ts';
import type { Run } from '../run.ts';
import { calm } from '../ui.tsx';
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

/** The 3D scene, with a real button over everything worth looking at. */
export function Site({ s, run, looked, onLook, onCrew, focus, markers }: {
  s: Scenario & { scene: Scene3D }; run: Run | null; looked: Set<string>; onLook: (id: string) => void; onCrew: (id: string) => void; focus: string; markers: boolean;
}) {
  const holder = useRef<HTMLDivElement>(null); const site = useRef<Site3D | null>(null); const layer = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const marks = useMemo<Mark[]>(() => [
    ...s.crew.flatMap((c) => { const f = figureFor(c, s.scene); return f ? [{ id: f.id, label: c.job, crew: c.id }] : []; }),
    ...inspectables(s).filter((o) => o.inspect).map((o) => ({ id: o.id, label: o.label })),
  ], [s]);

  useEffect(() => {
    let x: Site3D;
    try { x = new Site3D(holder.current!, s.scene, { mode: run ? 'play' : 'home', still: calm() }); } catch { setFailed(true); return; }
    site.current = x;
    x.onFrame = (place) => {
      if (!layer.current) return;
      const els = [...layer.current.children] as HTMLElement[];
      const spots = els.map((el) => { const p = place(el.dataset.id!); return { el, x: p?.x ?? 0, y: p?.y ?? 0, seen: !!p?.seen }; });
      spread(spots.filter((p) => p.seen));
      for (const p of spots) { p.el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`; p.el.style.visibility = p.seen ? 'visible' : 'hidden'; }
    };
    const push = () => run && x.update(run.world); push();
    const off = run?.subscribe(push);
    return () => { off?.(); x.dispose(); site.current = null; };
  }, [s, run]);
  useEffect(() => { site.current?.focus(focus.split('#')[0]); }, [focus]);

  return (
    <div className="stage" ref={holder}>
      {failed && <p className="nogl">This browser can’t draw the 3D scene. You can still play with the radio, notes and orders.</p>}
      {markers && !failed && <div className="marks" ref={layer}>{marks.map((m) => (
        <button key={m.id} type="button" data-id={m.id} className={`mark ${m.crew ? 'crew' : ''} ${looked.has(m.id) ? 'done' : ''}`} onClick={() => (m.crew ? onCrew(m.crew) : onLook(m.id))}><span>{m.label}</span></button>
      ))}</div>}
    </div>
  );
}

/** Where the camera goes when a crew member is called. */
export function spotForCrew(s: Scenario, crew: string): string {
  if (s.scene.view !== '3d_site') return 'wide';
  return figureFor(s.crew.find((c) => c.id === crew)!, s.scene)?.id ?? s.scene.objects.find((o) => o.part === 'control_room')?.id ?? 'wide';
}

export function Stage(p: Omit<Parameters<typeof Site>[0], 's'> & { s: Scenario }) {
  return p.s.scene.view === '3d_site' ? <Site {...p} s={p.s as Scenario & { scene: Scene3D }} /> : <div className="stage" />;
}
