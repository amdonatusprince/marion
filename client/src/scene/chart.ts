import { met, type World } from '../../../shared/engine.ts';
import type { Scene2D } from '../../../shared/scenario.ts';
import geo from './geo.json';
import { seeded } from './materials.ts';
import { place as drawPlace, plane, room, ship, shuttle } from './shapes.ts';

type Ring = number[][]; type Geo = { land: Ring[] | Ring[][]; water: Ring[]; borders: Ring[]; rivers: Ring[] };
type P = { x: number; y: number };
type Cam = P & { w: number; h: number };
/** The map is 160 wide and 100 high. Scenario positions run from 0 to 100 both ways. */
const WX = 1.6;
const TAU = Math.PI * 2;
const LOOK = {
  grid: { water: '#0c1216', land: '#1a2125', edge: '#2c373c', border: '#333f45' },
  sea: { water: '#10222a', land: '#232c2b', edge: '#34403e', border: '#34403e' },
  air: { water: '#0b1318', land: '#182023', edge: '#182023', border: '#0b1318' },
  room: { water: '#12181c', land: '#12181c', edge: '#12181c', border: '#12181c' },
};
const ease = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);
const rings = (g: Ring[] | Ring[][]): Ring[] => (Array.isArray((g as Ring[][])[0]?.[0]?.[0]) ? (g as Ring[][]).flat() : (g as Ring[]));
function path(list: Ring[], close: boolean) { const p = new Path2D(); for (const r of list) { r.forEach(([x, y], i) => (i ? p.lineTo(x * WX, y) : p.moveTo(x * WX, y))); if (close) p.closePath(); } return p; }

export function along(path: { minute: number; x: number; y: number }[], minute: number): P {
  const i = path.findIndex((p) => p.minute >= minute); if (i < 0) return path.at(-1)!; if (!i) return path[0];
  const [a, b] = [path[i - 1], path[i]]; const k = (minute - a.minute) / (b.minute - a.minute || 1); return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
}
export function reading(keys: { minute: number; value: number }[], minute: number): number {
  const i = keys.findIndex((k) => k.minute >= minute); if (i < 0) return keys.at(-1)!.value; if (!i) return keys[0].value;
  const [a, b] = [keys[i - 1], keys[i]]; return a.value + ((b.value - a.value) * (minute - a.minute)) / (b.minute - a.minute || 1);
}

/** A 2D scene on a canvas. It has the same controls as the 3D one, so the game treats them alike. */
export class Chart {
  private el = document.createElement('canvas'); private c = this.el.getContext('2d')!; private w = 1; private h = 1; private dpr = 1;
  private cam: Cam = { x: 80, y: 50, w: 160, h: 100 }; private fly: { from: Cam; to: Cam; k: number; time: number } | null = null;
  private world: World | null = null; private minute = 0; private t = 0; private last = 0; private raf = 0; private stop = false; private watch: ResizeObserver;
  private land = new Path2D(); private water = new Path2D(); private borders = new Path2D(); private rivers = new Path2D();
  private lights: Float32Array = new Float32Array(0); private lightCity: string[] = []; private webs: [P, P, string][] = [];
  private dark = new Map<string, number>(); private movers = new Map<string, P & { turn: number; trail: P[] }>();
  private hit = -1; private closeUp = true; private spot = 'wide'; private top = 76; private base = 200; private at = new Map<string, P>(); private words: { text: string; x: number; y: number; size: number; color: string; align: CanvasTextAlign; rank: number }[] = [];
  /** Where and when an aircraft turned for the runway. */
  private turned = new Map<string, P & { minute: number }>();
  /** True when the scene is a picture at the top of a page, with no panels over it. */
  bare = false;
  /** A resting scene keeps its last picture and uses no power. */
  resting = false; private fresh = true; private aside = 0; private under = 0; private quiet = { w: 0, h: 0 };
  /** On the home page the headline stands in the scene, so the action moves to its right or above it, and no name is written behind it. */
  beside({ w, h, wide }: { w: number; h: number; wide: boolean }) { this.aside = wide ? w : 0; this.under = wide ? 0 : h; this.quiet = { w, h }; this.fresh = true; this.cam = this.view(this.spot); }
  private covered = 0;
  /** How much of the bottom a full-width panel hides. */
  cover(px: number) { const was = this.covered; this.covered = px; if (!was !== !px) this.focus(this.spot, px ? 0 : 1.6); }
  onFrame: ((place: (id: string) => { x: number; y: number; seen: boolean } | null) => void) | null = null;

  constructor(private holder: HTMLElement, private data: Scene2D, private opts: { mode: 'home' | 'play'; still: boolean }) {
    this.el.setAttribute('aria-hidden', 'true'); holder.appendChild(this.el); this.map();
    for (const m of data.movers) this.movers.set(m.id, { ...along(m.path, 0), turn: this.heading(m.path, 0), trail: [] });
    this.cam = this.view('wide'); this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(holder); this.resize(); this.cam = this.view('wide'); this.raf = requestAnimationFrame(this.frame);
  }

  private map() {
    const g = this.data.backdrop && (geo as unknown as Record<string, Geo>)[this.data.backdrop];
    if (g) { this.land = path(rings(g.land), true); this.water = path(rings(g.water), true); this.borders = path(rings(g.borders), false); this.rivers = path(rings(g.rivers), false); }
    else if (this.data.theme !== 'sea') this.land.rect(-400, -400, 1000, 1000);
    const cities = this.data.places.filter((p) => p.kind === 'city'); if (!cities.length || this.data.theme === 'room') return;
    const r = seeded(31); const out: number[] = []; const normal = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(TAU * r());
    const on = (x: number, y: number) => !g || this.c.isPointInPath(this.land, x, y) && !this.c.isPointInPath(this.water, x, y);
    const add = (x: number, y: number, s: number, city: string) => { if (on(x, y)) { out.push(x, y, s, r()); this.lightCity.push(city); } };
    // Lights cluster on each city, then thin out into towns that share their nearest city's power.
    const scale = this.data.theme === 'grid' ? 0.3 : 0.62;
    for (const p of cities) for (let i = 0; i < p.size * p.size * 5 + 26; i++) { const spread = p.size * scale * (i % 3 ? 0.5 : 1.15); add(p.x * WX + normal() * spread, p.y + normal() * spread, 0.35 + r() * 0.65, p.id); }
    for (let i = 0; i < 5200; i++) { const x = r() * 160; const y = r() * 100; const near = cities.map((p) => ({ p, d: Math.hypot(p.x * WX - x, p.y - y) - p.size * 0.5 })).sort((a, b) => a.d - b.d)[0]; if (r() < Math.exp(-near.d / (this.data.theme === 'grid' ? 15 : 13))) add(x, y, 0.14 + r() * r() * 0.5, near.p.id); }
    this.lights = new Float32Array(out);
    if (this.data.theme === 'grid') for (const a of cities) for (const b of cities.filter((q) => q !== a).sort((p, q) => Math.hypot(p.x * WX - a.x * WX, p.y - a.y) - Math.hypot(q.x * WX - a.x * WX, q.y - a.y)).slice(0, 3)) if (!this.webs.some(([, , k]) => k === `${b.id}|${a.id}`)) this.webs.push([{ x: a.x * WX, y: a.y }, { x: b.x * WX, y: b.y }, `${a.id}|${b.id}`]);
  }

  private resize() { this.w = this.holder.clientWidth || 1; this.h = this.holder.clientHeight || 1; this.dpr = Math.min(devicePixelRatio, 2); this.el.width = this.w * this.dpr; this.el.height = this.h * this.dpr; this.fresh = true; this.arrange(); if (!this.fly) this.cam = this.view(this.spot); }
  /** Rooms sit side by side on a wide screen. On a phone the biggest goes on top and the rest go below it. */
  private arrange() {
    const { places, theme } = this.data; for (const p of places) this.at.set(p.id, { x: p.x * WX, y: p.y }); if (theme !== 'room' || this.w > this.h * 0.9) return;
    const all = places.filter((p) => p.x || p.y).sort((a, b) => b.size - a.size); const first = all[0]; if (!first) return; const tall = first.kind === 'launch_pad' ? 1.15 : 0.6; this.at.set(first.id, { x: 50, y: first.size * tall * 0.8 });
    let y = first.size * tall * 1.6 + 16; const rest = all.slice(1); for (let i = 0; i < rest.length; i += 2) { const row = rest.slice(i, i + 2); const high = Math.max(...row.map((p) => p.size)) * 1.2; row.forEach((p, k) => this.at.set(p.id, { x: row.length === 1 ? 50 : k ? 76 : 24, y: y + high / 2 })); y += high + 11; }
  }
  private has(flag: string) { return !!this.world && flag in this.world.flags; }
  private get over() { return this.has(this.data.hazard.flag); }

  private view(name: string): Cam {
    const f = this.data.focus; const box = (x0: number, y0: number, x1: number, y1: number): Cam => ({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 });
    if (this.data.theme === 'room') { const all = this.data.places.filter((p) => p.x || p.y).slice(0, this.covered ? 1 : undefined).map((p) => ({ ...this.at.get(p.id)!, r: p.size * (p.kind === 'launch_pad' ? 0.72 : p.kind === 'city' || p.kind === 'instrument' ? 0.5 : 0.9), up: p.size * (p.kind === 'launch_pad' ? 1.08 : 0.6) })); if (all.length) return box(Math.min(...all.map((p) => p.x - p.r)) - 3, Math.min(...all.map((p) => p.y - p.up)) - 3, Math.max(...all.map((p) => p.x + p.r)) + 3, Math.max(...all.map((p) => p.y + p.up * 0.92)) + 7); }
    const wide = f ? box(f.x * WX, f.y, (f.x + f.w) * WX, f.y + f.w) : box(0, 0, 160, 100); const own = this.data.movers[0]; const m = own && this.movers.get(own.id);
    if (name === 'above' && m && this.data.theme === 'sea') return { x: m.x * WX, y: m.y, w: 7, h: 4.2 };
    if ((name === 'above' || this.world?.ending) && m && this.data.theme === 'air') { const port = this.data.places.find((p) => p.kind === 'airport') ?? m; return box(Math.min(m.x, port.x) * WX - 20, Math.min(m.y, port.y) - 10, Math.max(m.x, port.x) * WX + 20, Math.max(m.y, port.y) + 10); }
    if (!this.data.backdrop) return wide;
    if (name === 'above' && this.under && f) return { x: wide.x + 11, y: wide.y - 12, w: wide.w * 1.5, h: wide.h * 1.5 };
    if (name === 'above' && this.aside) { const gone = this.data.places.filter((p) => p.kind === 'city' && p.lost); if (gone.length) { const [x, y] = [gone.map((p) => p.x * WX), gone.map((p) => p.y)]; return box(Math.min(...x) - 2, Math.min(...y) - 2, Math.max(...x) + 7, Math.max(...y) + 2); } }
    if (name === 'above') { const gone = this.data.places.filter((p) => p.kind === 'city' && p.lost).map((p) => p.x * WX); return { x: this.w < this.h && gone.length ? (wide.x + Math.max(...gone)) / 2 - 2.5 : 80, y: 50, w: 160, h: 100 }; }
    return wide;
  }
  focus(name: string, seconds = 1.6) { const to = this.view(name); this.spot = name; this.closeUp = name === 'wide'; if (this.opts.still || !seconds) { this.cam = to; this.fly = null; } else this.fly = { from: { ...this.cam }, to, k: 0, time: name === 'above' && this.data.theme === 'grid' ? 6 : seconds }; }
  update(world: World) { this.world = world; }

  private heading(p: { minute: number; x: number; y: number }[], minute: number) { minute = Math.max(p[0].minute, Math.min(p.at(-1)!.minute - 0.25, minute)); const a = along(p, minute); const b = along(p, minute + 0.25); const c = along(p, minute - 0.25); const q = Math.hypot(b.x - a.x, b.y - a.y) > 1e-5 ? [a, b] : [c, a]; return Math.atan2((q[1].x - q[0].x) * WX, -(q[1].y - q[0].y)); }

  private frame = (now: number) => {
    if (this.stop) return; this.raf = requestAnimationFrame(this.frame); if (this.resting && !this.fresh) { this.last = now; return; } this.fresh = false;
    const dt = Math.min(0.1, (now - (this.last || now)) / 1000); this.last = now; this.t += dt;
    const goal = this.world?.minute ?? 0; this.minute += (goal - this.minute) * Math.min(1, dt * 7); if (Math.abs(goal - this.minute) > 2) this.minute = goal;
    for (const m of this.data.movers) {
      const s = this.movers.get(m.id)!; const other = this.world && m.alternatives.find((a) => met(this.world!, a.when))?.path; let way = other || m.path;
      if (other && m.kind === 'aircraft') {
        // The player can turn back at any minute, so the way home starts wherever the aircraft is. It arrives as the simulation ends.
        if (!this.turned.has(m.id)) this.turned.set(m.id, { x: s.x, y: s.y, minute: this.minute }); const from = this.turned.get(m.id)!; if (this.world!.ending) from.minute = Math.min(from.minute, this.minute - 9);
        way = [from, { ...other.at(-2)!, minute: from.minute + 6 }, { ...other.at(-1)!, minute: from.minute + 8.5 }];
      }
      const to = along(way, this.minute); const k = Math.min(1, dt * (this.world?.ending && m.kind === 'aircraft' ? 0.9 : 4));
      s.x += (to.x - s.x) * k; s.y += (to.y - s.y) * k; let d = this.heading(way, this.minute) - s.turn; d = Math.atan2(Math.sin(d), Math.cos(d)); s.turn += d * Math.min(1, dt * 3);
      const tail = s.trail.at(-1); if (!tail || Math.hypot(tail.x - s.x, tail.y - s.y) > (this.data.theme === 'sea' ? 0.04 : 0.3)) { s.trail.push({ x: s.x, y: s.y }); if (s.trail.length > 260) s.trail.shift(); }
    }
    // Make room for the message that tells the player what happened.
    this.top += ((this.over && this.data.theme !== 'room' ? 200 : 76) - this.top) * Math.min(1, dt * 2);
    this.base += ((this.world?.ending ? 236 : 200) - this.base) * Math.min(1, dt * 2);
    if (this.over && this.hit < 0) this.hit = this.t; if (!this.over) this.hit = -1;
    if (this.fly) { const f = this.fly; f.k = Math.min(1, f.k + dt / f.time); const e = ease(f.k); this.cam = { x: f.from.x + (f.to.x - f.from.x) * e, y: f.from.y + (f.to.y - f.from.y) * e, w: f.from.w * (f.to.w / f.from.w) ** e, h: f.from.h * (f.to.h / f.from.h) ** e }; if (f.k >= 1) this.fly = null; }
    else if (this.closeUp && this.data.theme === 'sea') this.approach(dt);
    this.draw(); this.onFrame?.(this.place);
  };
  /** At sea the view closes in as two ships do. */
  private approach(dt: number) {
    const own = this.data.movers.find((m) => m.kind === 'warship') ?? this.data.movers[0]; if (!own) return; const a = this.movers.get(own.id)!;
    const b = this.data.movers.filter((m) => m !== own).map((m) => this.movers.get(m.id)!).sort((p, q) => Math.hypot((p.x - a.x) * WX, p.y - a.y) - Math.hypot((q.x - a.x) * WX, q.y - a.y))[0]; const gap = b ? Math.hypot((b.x - a.x) * WX, b.y - a.y) : 99; const wide = this.view('wide').w;
    const w = Math.max(5.5, Math.min(wide, gap * 5 + 4)); const k = Math.min(1, dt * 0.9); const lead = b && gap < 6 ? 0.3 : 0; this.cam.x += (a.x * WX + (b ? (b.x - a.x) * WX * lead : 0) - this.cam.x) * k; this.cam.y += (a.y + (b ? (b.y - a.y) * lead : 0) - this.cam.y) * k; this.cam.w += (w - this.cam.w) * k; this.cam.h = this.cam.w / WX;
  }

  /** On a phone the controls fill the bottom from side to side. */
  private get foot() { return this.opts.mode === 'play' && !this.bare && this.w <= 760 ? 116 : 0; }
  /** The part of the screen that no panel covers. */
  private get clear() {
    if (this.opts.mode === 'home') { const y = this.w > 1000 ? 84 : 136; return { x: this.aside, y, w: this.w - this.aside, h: Math.max(100, this.h - y - 16 - this.under) }; } if (this.bare) return { x: 0, y: 8, w: this.w, h: this.h - 16 }; const low = this.h < 480; const phone = this.w <= 900 || low; const rail = this.data.gauges.length > 0 || this.data.places.some((p) => !p.x && !p.y && p.inspect);
    const x = !phone && rail ? 228 : 0; const y = low ? 76 : phone ? (rail ? 136 : 84) : this.top; const foot = Math.max(low ? 150 : this.base, this.covered); return { x, y, w: this.w - x, h: Math.max(120, this.h - y - foot) };
  }
  /** Fits the view between the panels, but never shows past the edge of a real map. */
  private get scale() { const a = this.clear; return Math.max(Math.min(a.w / this.cam.w, a.h / this.cam.h), this.data.backdrop ? Math.max(this.w / 171, (this.h - this.foot - this.past) / 111) : 0); }
  /** How far above the bottom a map may end. All the land around an airport is plain, so its edge doesn't show behind the headline. */
  private get past() { return this.data.theme === 'air' ? this.under : 0; }
  private get middle() {
    const a = this.clear; const s = this.scale; const m = { x: a.x + a.w / 2, y: a.y + a.h / 2 }; if (!this.data.backdrop) return m; const keep = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    return { x: keep(m.x, this.w - (165.5 - this.cam.x) * s, (this.cam.x + 5.5) * s), y: keep(m.y, this.h - this.foot - this.past - (105.5 - this.cam.y) * s, (this.cam.y + 5.5) * s) };
  }
  private screen(x: number, y: number) { const s = this.scale; const m = this.middle; return { x: m.x + (x - this.cam.x) * s, y: m.y + (y - this.cam.y) * s }; }

  private draw() {
    const { c, data } = this; const look = LOOK[data.theme]; const s = this.scale; const m = this.middle; const px = 1 / s; const shake = this.hit >= 0 && data.hazard.kind === 'collision' && !this.opts.still ? Math.max(0, 1 - (this.t - this.hit) / 1.4) * 9 : 0;
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.fillStyle = this.past ? look.land : look.water; c.fillRect(0, 0, this.el.width, this.el.height);
    c.setTransform(s * this.dpr, 0, 0, s * this.dpr, (m.x - this.cam.x * s + Math.sin(this.t * 71) * shake) * this.dpr, (m.y - this.cam.y * s + Math.cos(this.t * 63) * shake) * this.dpr);
    if (data.theme === 'sea') this.waves(px);
    if (data.theme !== 'room') {
      c.fillStyle = look.land; c.fill(this.land); c.strokeStyle = look.edge; c.lineWidth = px * 1.2; if (data.backdrop) c.stroke(this.land); c.fillStyle = look.water; c.fill(this.water); if (data.theme === 'grid') c.stroke(this.water);
      c.strokeStyle = look.water; c.lineWidth = data.theme === 'air' ? Math.max(px * 3, 0.55) : px * 1.2; c.lineCap = 'round'; c.stroke(this.rivers); c.strokeStyle = look.border; c.lineWidth = data.theme === 'air' ? Math.max(px * 4, 0.9) : px; c.stroke(this.borders);
      if (!data.backdrop) this.chartLines(px);
    } else this.stageSet(px);
    this.power(px); this.glow(px); this.links(px); this.things(px); this.ships(px); if (data.hazard.kind === 'flood' && this.hit >= 0) this.flood(); this.names();
  }

  /** An uploaded report comes without a coastline, so the map gets plain chart lines instead. */
  private chartLines(px: number) {
    const { c } = this; const [w, h] = [this.w / this.scale, this.h / this.scale]; const step = 10; const [x0, y0] = [Math.floor((this.cam.x - w) / step) * step, Math.floor((this.cam.y - h) / step) * step]; c.strokeStyle = 'rgba(150,180,190,.1)'; c.lineWidth = px; c.beginPath();
    for (let x = x0; x < this.cam.x + w; x += step) { c.moveTo(x, y0); c.lineTo(x, this.cam.y + h); } for (let y = y0; y < this.cam.y + h; y += step) { c.moveTo(x0, y); c.lineTo(this.cam.x + w, y); } c.stroke();
  }
  private waves(px: number) {
    const { c } = this; const s = this.scale; const m = this.middle; const [w, h] = [this.w / s, this.h / s]; const step = Math.max(0.16, w / 84); c.strokeStyle = 'rgba(150,190,200,.13)'; c.lineWidth = px * 1.3; c.lineCap = 'round'; c.beginPath();
    const x0 = Math.floor((this.cam.x - m.x / s) / step) - 2; const y0 = Math.floor((this.cam.y - m.y / s) / step) - 1;
    for (let i = 0; i < w / step + 4; i++) for (let j = 0; j < h / step + 3; j++) { const q = Math.abs(Math.sin((x0 + i) * 12.99 + (y0 + j) * 78.23) * 43758.5) % 1; if (q > 0.3) continue; const x = (x0 + i + q * 2) * step + Math.sin(this.t * 0.5 + q * 30) * step * 0.25; const y = (y0 + j + q) * step; const l = step * (0.3 + q * 1.6); c.moveTo(x, y); c.quadraticCurveTo(x + l / 2, y - step * 0.16, x + l, y); }
    c.stroke();
  }

  /** When each city went dark, so the lights go out one after another and not all at once. */
  private lost(id: string): number {
    const p = this.data.places.find((x) => x.id === id); if (!p?.lost || !this.world || !met(this.world, p.lost)) { this.dark.delete(id); return 0; }
    if (!this.dark.has(id)) { const from = this.data.focus ?? { x: p.x, y: p.y }; const far = Math.hypot((p.x - from.x) * WX, p.y - from.y); this.dark.set(id, this.t + (this.over ? far * 0.07 : 0)); }
    const k = (this.t - this.dark.get(id)!) / 0.5; if (k <= 0) return 0; if (k >= 1) return 1; return Math.sin(k * 31) > 0 ? 0.9 : 0.25;
  }
  private glow(px: number) {
    const { c, lights } = this; if (!lights.length) return; const gone = new Map(this.data.places.filter((p) => p.kind === 'city').map((p) => [p.id, this.lost(p.id)])); const grid = this.data.theme === 'grid';
    c.globalCompositeOperation = 'lighter'; const s = this.scale; const m = this.middle; const { quiet } = this;
    /** Lights behind the headline are turned down, so it stays easy to read. */
    const soft = (x: number, y: number) => (quiet.w && m.x + (x - this.cam.x) * s < quiet.w && m.y + (y - this.cam.y) * s > this.h - quiet.h ? 0.3 : 1);
    for (const p of this.data.places) if (p.kind === 'city') { const on = (1 - gone.get(p.id)!) * soft(p.x * WX, p.y); if (on <= 0) continue; const R = p.size * (grid ? 0.62 : 1.3); const g = c.createRadialGradient(p.x * WX, p.y, 0, p.x * WX, p.y, R); g.addColorStop(0, `rgba(255,190,110,${0.3 * on})`); g.addColorStop(1, 'rgba(255,170,90,0)'); c.fillStyle = g; c.fillRect(p.x * WX - R, p.y - R, R * 2, R * 2); }
    c.fillStyle = '#ffd9a0'; const view = this.cam.w * 0.8;
    for (let i = 0; i < this.lightCity.length; i++) {
      const x = lights[i * 4]; const y = lights[i * 4 + 1]; if (Math.abs(x - this.cam.x) > view || Math.abs(y - this.cam.y) > view) continue; const off = gone.get(this.lightCity[i]) ?? 0; if (off >= 1) continue;
      const q = lights[i * 4 + 3]; c.globalAlpha = lights[i * 4 + 2] * (1 - off) * soft(x, y) * (0.86 + Math.sin(this.t * (0.6 + q) + q * 50) * 0.14); const d = Math.min(px * 2.1, 0.11) * (0.7 + q * 0.7); c.fillRect(x - d / 2, y - d / 2, d, d);
    }
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
  }
  private power(px: number) { const { c } = this; if (!this.webs.length) return; c.lineWidth = px * 0.9; for (const [a, b, k] of this.webs) { const off = k.split('|').some((id) => this.lost(id) > 0.5); c.strokeStyle = off ? 'rgba(90,100,105,.25)' : 'rgba(140,175,190,.24)'; c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.stroke(); } }
  private links(px: number) {
    const { c, data } = this; const at = new Map(data.places.map((p) => [p.id, p]));
    for (const l of data.links) {
      const a = this.at.get(l.from)!; const b = this.at.get(l.to)!; if (!at.has(l.from)) continue; const dead = !!l.lost && !!this.world && met(this.world, l.lost); const [x1, y1, x2, y2] = [a.x, a.y, b.x, b.y]; const roomy = data.theme === 'room'; const mx = (x1 + x2) / 2; const my = (y1 + y2) / 2 + (roomy ? 5 : 0);
      c.strokeStyle = dead ? '#e5614f' : roomy ? '#7f9aa6' : '#a9cbd8'; c.lineWidth = px * (roomy ? 2 : 2.6); c.setLineDash(dead ? [px * 7, px * 8] : []); c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo(mx, my, x2, y2); c.stroke(); c.setLineDash([]);
      if (!dead) for (let i = 0; i < 3; i++) { const k = this.opts.still ? (i + 0.5) / 3 : (this.t * 0.22 + i / 3 + x1) % 1; const u = 1 - k; c.fillStyle = '#f2f6f4'; c.beginPath(); c.arc(u * u * x1 + 2 * u * k * mx + k * k * x2, u * u * y1 + 2 * u * k * my + k * k * y2, px * 2.6, 0, TAU); c.fill(); }
      else { const d = px * 7; c.lineWidth = px * 3.4; c.beginPath(); c.moveTo(mx - d, my - d); c.lineTo(mx + d, my + d); c.moveTo(mx + d, my - d); c.lineTo(mx - d, my + d); c.stroke(); }
      if (l.label && (dead || !data.backdrop) && this.cam.w < 90 && Math.hypot(x2 - x1, y2 - y1) > px * 70) this.write(l.label, mx, my - px * 13, px, 13, dead ? '#ff9a8c' : '#c6d3d8', 'center', dead ? 3 : 1);
    }
  }
  /** Names are collected first and then drawn in order of importance. A name that would cover another is left out. */
  private write(text: string, x: number, y: number, _px: number, size: number, color: string, align: CanvasTextAlign = 'center', rank = 1) { this.words.push({ text, x, y, size, color, align, rank }); }
  private names() {
    const { c } = this; const s = this.scale; const m = this.middle; const used: number[][] = []; c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 4; c.strokeStyle = 'rgba(12,16,19,.85)';
    for (const q of this.words.sort((a, b) => b.rank - a.rank)) {
      c.font = `${q.size}px B612, sans-serif`; const w = c.measureText(q.text).width; const x = m.x + (q.x - this.cam.x) * s; const y = m.y + (q.y - this.cam.y) * s; const left = q.align === 'left' ? x : x - w / 2; const r = [left - 4, y - q.size * 0.7, left + w + 4, y + q.size * 0.7];
      if (r[0] < 0 || r[2] > this.w || r[3] < 0 || r[1] > this.h || (this.quiet.w && (this.w < 350 || r[3] > this.h || (r[0] < this.quiet.w && r[3] > this.h - this.quiet.h))) || used.some((u) => r[0] < u[2] && r[2] > u[0] && r[1] < u[3] && r[3] > u[1])) continue;
      used.push(r); c.textAlign = q.align; c.strokeText(q.text, x, y); c.fillStyle = q.color; c.fillText(q.text, x, y);
    }
    this.words = [];
  }

  private things(px: number) {
    const { c, data } = this; const far = this.cam.w > 90 && data.theme !== 'room';
    // On the power map a station is only named once one of its lines is down, so the names show where the trouble is.
    const down = new Set(data.links.filter((l) => l.lost && this.world && met(this.world, l.lost)).flatMap((l) => [l.from, l.to])); const quiet = (p: Scene2D['places'][number]) => !!data.backdrop && data.theme === 'grid' && p.kind === 'instrument' && !p.inspect && !down.has(p.id);
    for (const p of data.places) {
      if (!p.x && !p.y) continue; const { x, y } = this.at.get(p.id)!; const off = this.lost(p.id); c.save(); c.translate(x, y);
      if (p.kind === 'launch_pad') { c.scale(p.size * 1.9, p.size * 1.9); shuttle(c, this.t, this.hit < 0 ? 0 : Math.min(4, (this.t - this.hit) ** 2 * 0.028), true); }
      else if (data.theme === 'room' && p.kind !== 'city' && p.kind !== 'instrument') { c.scale(p.size * 1.7, p.size * 1.7); room(c, p.kind, off < 0.5, this.t); }
      else if (p.kind !== 'city' && !(far && p.kind === 'instrument')) drawPlace(c, p.kind, px * (p.kind === 'instrument' ? 7 : 10), off > 0.5);
      c.restore();
      if (p.label && !quiet(p) && !(far && (p.size < 6 || p.kind !== 'city'))) { const dy = data.theme === 'room' ? p.size * (p.kind === 'launch_pad' ? 0.99 : 0.66) + px * 12 : px * (p.kind === 'city' ? 4 : 20); this.write(p.label, x + (p.kind === 'city' ? px * (far ? 8 : 12) : 0), y + (p.kind === 'city' ? 0 : dy), px, p.kind === 'city' ? (far ? 12 : 15) : data.theme === 'room' ? 15 : 13, off > 0.5 ? '#7d878c' : p.kind === 'city' ? '#f0e6d4' : '#c6d3d8', p.kind === 'city' ? 'left' : 'center', p.kind === 'city' ? 4 + p.size / 10 : 2); }
    }
  }
  /** An early winter morning behind a launch pad, or a plain dark room. */
  private stageSet(px: number) {
    const { c } = this; const found = this.data.places.find((p) => p.kind === 'launch_pad'); if (!found) return; const pad = { ...this.at.get(found.id)!, size: found.size }; const floor = pad.y + pad.size * 0.95; const w = Math.max(this.cam.w * 6, (this.w / this.scale) * 3); const x0 = this.cam.x - w / 2;
    const g = c.createLinearGradient(0, floor - 90, 0, floor); const sky = this.quiet.w ? ['#16222b', '#2a3f4c', '#5a504b', '#7d6552'] : ['#16222b', '#3c5666', '#b58f74', '#e0b184']; [0, 0.62, 0.9, 1].forEach((k, i) => g.addColorStop(k, sky[i])); c.fillStyle = g; c.fillRect(x0, floor - 200, w, 200); c.fillStyle = '#16222b'; c.fillRect(x0, floor - 260, w, 171);
    c.fillStyle = '#2c3d47'; c.fillRect(x0, floor - 3.4, w, 3.4); c.fillStyle = '#12181c'; c.fillRect(x0, floor, w, 200);
    if (this.hit >= 0) { const k = this.t - this.hit; const top = pad.y + pad.size * 0.8; const up = Math.min(190, k * k * 0.028 * pad.size * 1.9); c.fillStyle = 'rgba(236,232,222,.9)'; for (let i = 0; i < 46; i++) { const f = i / 46; const y = top - up * f; if (up * f > up) continue; c.globalAlpha = 0.5; c.beginPath(); c.arc(pad.x + Math.sin(i * 2.4 + this.t * 0.4) * (1 + (1 - f) * 2), y, (1.2 + (1 - f) * 3.4) * Math.min(1, k / 3), 0, TAU); c.fill(); } for (let i = 0; i < 18; i++) { const d = Math.min(26, k * 7) * (i / 18); c.globalAlpha = 0.42; for (const q of [-1, 1]) { c.beginPath(); c.arc(pad.x + q * d, floor - 1.5 - Math.sin(i) * 1.2, 2.2 + Math.min(4, k * 0.8), 0, TAU); c.fill(); } } c.globalAlpha = 1; }
    void px;
  }
  private ships(px: number) {
    const { c, data } = this; const sea = data.theme === 'sea';
    const big = (own: boolean) => (sea ? Math.max(px * (own ? 70 : 62) * (this.w < 720 || this.h < 480 ? 0.72 : 1), own ? 0.55 : 0.6) : Math.max(px * 46, 1)); const first = data.movers[0] && this.movers.get(data.movers[0].id)!;
    for (const m of data.movers) {
      const s = this.movers.get(m.id)!; const own = m === data.movers[0]; const size = big(own); let [x, y] = [s.x * WX, s.y]; let near = 0;
      if (sea && !own) {
        // Ships are drawn larger than life, so as two meet, the other's bow is placed against the side it strikes.
        const d = Math.hypot(x - first.x * WX, y - first.y); near = Math.max(0, Math.min(1, (0.85 - d) / 0.5)); near = near * near * (3 - 2 * near); const [fx, fy] = [Math.sin(first.turn), -Math.cos(first.turn)]; const side = Math.sin(s.turn - first.turn) >= 0 ? -1 : 1; const q = big(true);
        const tx = first.x * WX - fx * q * 0.14 - fy * side * q * 0.07 - Math.sin(s.turn) * size * 0.5; const ty = first.y - fy * q * 0.14 + fx * side * q * 0.07 + Math.cos(s.turn) * size * 0.5; x += (tx - x) * near; y += (ty - y) * near;
      }
      c.lineJoin = 'round'; if (s.trail.length > 2) { if (sea) { c.lineCap = 'butt'; for (let i = 1; i < s.trail.length; i++) { const k = i / s.trail.length; c.strokeStyle = `rgba(190,215,220,${k * 0.26})`; c.lineWidth = size * 0.1 * (1.7 - k); c.beginPath(); c.moveTo(s.trail[i - 1].x * WX, s.trail[i - 1].y); c.lineTo(s.trail[i].x * WX, s.trail[i].y); c.stroke(); } } else { c.lineCap = 'round'; c.strokeStyle = 'rgba(88,196,214,.8)'; c.lineWidth = px * 2.4; c.beginPath(); s.trail.forEach((p, i) => (i ? c.lineTo(p.x * WX, p.y) : c.moveTo(p.x * WX, p.y))); c.stroke(); } }
      // Where it is heading, as a radar plot shows it.
      if (sea && !this.over) { c.strokeStyle = own ? 'rgba(88,196,214,.95)' : 'rgba(169,203,216,.5)'; c.lineWidth = px * 1.8; c.setLineDash([px * 6, px * 6]); c.beginPath(); c.moveTo(x + Math.sin(s.turn) * size * 0.56, y - Math.cos(s.turn) * size * 0.56); c.lineTo(x + Math.sin(s.turn) * size * (own ? 2.6 : 1.5), y - Math.cos(s.turn) * size * (own ? 2.6 : 1.5)); c.stroke(); c.setLineDash([]); }
      c.save(); c.translate(x, y); c.rotate(s.turn); c.scale(size, size); if (m.kind === 'aircraft') plane(c, !(own && this.over)); else ship(c, m.kind, own); c.restore();
      // "Cargo ship" three times tells the player nothing.
      if (own || data.movers.filter((o) => o.label === m.label).length === 1) this.write(m.label, x, y + (near > 0.3 ? -1 : 1) * (size * 0.5 + px * 14), px, own ? 15 : 13, own ? '#8fdbe8' : '#c6d3d8', 'center', own ? 9 : 6);
    }
    if (this.hit >= 0 && data.hazard.kind === 'collision' && data.movers[0]) { const s = this.movers.get(data.movers[0].id)!; const k = (this.t - this.hit) / 2.6; if (k < 1) for (const d of [0, 0.18]) { const q = Math.max(0, k - d); c.strokeStyle = `rgba(236,234,228,${(1 - k) * 0.8})`; c.lineWidth = px * 4; c.beginPath(); c.arc(s.x * WX, s.y, q * this.cam.w * 0.34, 0, TAU); c.stroke(); } }
  }
  private flood() { const { c, data } = this; const from = data.places.find((p) => p.kind === 'land' || p.kind === 'plant') ?? data.places[0]; const r = Math.min(70, (this.t - this.hit) * 7); c.fillStyle = 'rgba(70,120,150,.5)'; c.beginPath(); for (let i = 0; i <= 60; i++) { const a = (i / 60) * TAU; const q = r * (1 + Math.sin(a * 5 + this.t) * 0.06 + Math.sin(a * 3) * 0.14); c.lineTo(from.x * WX + Math.cos(a) * q, from.y + Math.sin(a) * q * 0.7); } c.fill(); }

  private place = (id: string) => {
    const p = this.data.places.find((x) => x.id === id); if (!p || (!p.x && !p.y)) return null; const q = this.at.get(id)!; const at = this.screen(q.x, q.y - (this.data.theme === 'room' ? p.size * (p.kind === 'launch_pad' ? 0.3 : 0.62) : 0));
    return { x: at.x, y: at.y - (this.data.theme === 'room' ? 0 : 20), seen: at.x > -10 && at.y > 70 && at.x < this.w + 10 && at.y < this.h - (this.opts.mode === 'play' ? 120 : 0) };
  };
  dispose() { this.stop = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.el.remove(); }
}
