import * as THREE from 'three';
import type { SceneObject } from '../../../shared/scenario.ts';
import { printed, seeded, type Materials } from './materials.ts';

/**
 * The parts kit. Each part is drawn with its base centre at 0,0,0 to the size it is given,
 * so the same kit builds the refinery and any scene made from an uploaded report.
 */
export type V3 = [number, number, number];

/** A shared shape stretched to size. Reusing a few shapes makes a large site quick to build. */
type Stretched = { shape: THREE.BufferGeometry; size: V3 };
export const mesh = (g: THREE.BufferGeometry | Stretched, m: THREE.Material, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) => {
  const x = new THREE.Mesh('shape' in g ? g.shape : g, m);
  if ('shape' in g) x.scale.set(...g.size);
  x.position.set(...at); x.rotation.set(...rot);
  x.castShadow = x.receiveShadow = true;
  return x;
};
const CUBE = new THREE.BoxGeometry(1, 1, 1);
const RODS = new Map<number, THREE.BufferGeometry>();
const box = (w: number, h: number, d: number): Stretched => ({ shape: CUBE, size: [w, h, d] });
function rod(r: number, h: number, n = 20, r2 = r): THREE.BufferGeometry | Stretched {
  const sides = detail ? n : Math.max(8, Math.round(n * 0.6));
  if (r !== r2) return new THREE.CylinderGeometry(r2, r, h, sides);
  if (!RODS.has(sides)) RODS.set(sides, new THREE.CylinderGeometry(1, 1, 1, sides));
  return { shape: RODS.get(sides)!, size: [r, h, r] };
}
/** Far-off scenery leaves out railings and ladders that nobody could see. */
let detail = true;
export function setDetail(on: boolean) { detail = on; }
const HALF = Math.PI / 2;

/** A pipe through a list of points, with proper bends. */
export function pipe(points: V3[], r: number, m: THREE.Material, bend = r * 3): THREE.Mesh {
  const path = new THREE.CurvePath<THREE.Vector3>();
  const p = points.map((x) => new THREE.Vector3(...x));
  let from = p[0].clone();
  for (let i = 1; i < p.length; i++) {
    const end = p[i];
    if (i < p.length - 1) {
      const back = end.clone().sub(p[i - 1]); const on = p[i + 1].clone().sub(end);
      const k = Math.min(bend, back.length() / 2.1, on.length() / 2.1);
      const a = end.clone().sub(back.normalize().multiplyScalar(k)); const b = end.clone().add(on.normalize().multiplyScalar(k));
      path.add(new THREE.LineCurve3(from, a)); path.add(new THREE.QuadraticBezierCurve3(a, end, b));
      from = b;
    } else path.add(new THREE.LineCurve3(from, end));
  }
  return mesh(new THREE.TubeGeometry(path as unknown as THREE.Curve<THREE.Vector3>, Math.max(8, p.length * (detail ? 16 : 7)), r, detail ? 12 : 7), m);
}

function beam(a: V3, b: V3, t: number, m: THREE.Material) {
  const va = new THREE.Vector3(...a); const vb = new THREE.Vector3(...b);
  const x = mesh(box(t, t, va.distanceTo(vb)), m);
  x.position.copy(va).lerp(vb, 0.5); x.lookAt(vb);
  return x;
}

function railing(points: V3[], m: Materials, closed = false) {
  const g = new THREE.Group();
  if (!detail) { for (let i = 1; i < points.length; i += 2) g.add(beam([points[i - 1][0], points[i - 1][1] + 0.9, points[i - 1][2]], [points[i][0], points[i][1] + 0.9, points[i][2]], 0.12, m.rail)); return g; }
  const p = closed ? [...points, points[0]] : points;
  for (let i = 1; i < p.length; i++) {
    const [a, b] = [p[i - 1], p[i]];
    for (const h of [0.55, 1.07]) g.add(beam([a[0], a[1] + h, a[2]], [b[0], b[1] + h, b[2]], 0.045, m.rail));
    g.add(beam([a[0], a[1] + 0.07, a[2]], [b[0], b[1] + 0.07, b[2]], 0.09, m.rail));
    const len = Math.hypot(b[0] - a[0], b[2] - a[2]); const n = Math.max(1, Math.round(len / 1.5));
    for (let k = 0; k <= n; k++) g.add(mesh(box(0.045, 1.07, 0.045), m.rail, [a[0] + ((b[0] - a[0]) * k) / n, a[1] + 0.535, a[2] + ((b[2] - a[2]) * k) / n]));
  }
  return g;
}

function ladder(h: number, m: Materials, cage = true) {
  const g = new THREE.Group();
  if (!detail) return g;
  for (const x of [-0.23, 0.23]) g.add(mesh(box(0.05, h, 0.05), m.rail, [x, h / 2, 0]));
  for (let y = 0.3; y < h; y += 0.3) g.add(mesh(box(0.44, 0.03, 0.03), m.rail, [0, y, 0]));
  if (cage) for (let y = 2.3; y < h; y += 0.9) g.add(mesh(new THREE.TorusGeometry(0.38, 0.018, 5, 14, Math.PI), m.rail, [0, y, 0], [HALF, 0, 0]));
  return g;
}

/** The round platform that circles a column. */
function ring(r: number, y: number, m: Materials) {
  const g = new THREE.Group();
  const deck = new THREE.RingGeometry(r, r + 1, 28); 
  g.add(mesh(deck, m.grating, [0, y, 0], [-HALF, 0, 0]));
  const pts: V3[] = Array.from({ length: 14 }, (_, i) => [Math.cos((i / 14) * Math.PI * 2) * (r + 0.95), y, Math.sin((i / 14) * Math.PI * 2) * (r + 0.95)]);
  g.add(railing(pts, m, true));
  return g;
}

type Draw = (o: SceneObject, m: Materials, r: () => number) => THREE.Object3D;

const column: Draw = (o, m, r) => {
  const g = new THREE.Group(); const R = Math.min(o.w, o.d) / 2;
  g.add(mesh(rod(R * 1.12, 1.6, 32), m.concrete, [0, 0.8, 0]));
  g.add(mesh(rod(R, o.h - 1.6 - R, 36), m.shell, [0, 1.6 + (o.h - 1.6 - R) / 2, 0]));
  g.add(mesh(new THREE.SphereGeometry(R, 32, 14, 0, Math.PI * 2, 0, HALF), m.shell, [0, o.h - R, 0]));
  for (let y = 4; y < o.h - R; y += 4.4) g.add(mesh(rod(R * 1.025, 0.16, 36), m.steel, [0, y, 0]));
  for (const f of [0.34, 0.63, 0.9]) g.add(ring(R + 0.05, o.h * f, m));
  const l = ladder(o.h * 0.9, m); l.position.set(0, 0, R + 0.35); g.add(l);
  g.add(pipe([[R * 0.3, o.h - 0.4, 0], [R * 0.3, o.h + 1.1, 0], [R + 0.9, o.h + 1.1, 0], [R + 0.9, 1, 0], [R + 2.4, 1, 0]], R * 0.17, m.pipe));
  g.add(pipe([[-R * 0.6, o.h * 0.5, 0], [-R - 0.7, o.h * 0.5, 0], [-R - 0.7, 1.2 + r(), 0], [-R - 0.7, 0.8, 2.4]], R * 0.13, m.pipeGreen));
  return g;
};

const vessel: Draw = (o, m) => {
  const g = new THREE.Group(); const along = o.w >= o.d; const L = Math.max(o.w, o.d); const R = Math.min(o.h * 0.72, Math.min(o.w, o.d)) / 2;
  const y = o.h - R; const t = new THREE.Group();
  t.add(mesh(new THREE.CapsuleGeometry(R, Math.max(0.2, L - R * 2), 10, 32), m.shell, [0, y, 0], [0, 0, HALF]));
  for (const x of [-L * 0.28, L * 0.28]) { t.add(mesh(box(0.5, y - R * 0.45, R * 1.5), m.concrete, [x, (y - R * 0.45) / 2, 0])); t.add(mesh(rod(R * 1.02, 0.14, 32), m.steel, [x, y, 0], [0, 0, HALF])); }
  t.add(mesh(rod(R * 0.28, 0.7, 20), m.steel, [L * 0.12, y + R, 0])); t.add(mesh(rod(R * 0.36, 0.12, 20), m.steel, [L * 0.12, y + R + 0.36, 0]));
  t.add(pipe([[-L * 0.15, y + R * 0.8, 0], [-L * 0.15, y + R + 1.3, 0], [-L * 0.15, y + R + 1.3, R + 1], [-L * 0.15, 0.4, R + 1]], R * 0.14, m.pipe));
  t.add(pipe([[L * 0.2, y - R * 0.8, 0], [L * 0.2, 0.45, 0], [L * 0.2, 0.45, R + 1.4]], R * 0.12, m.pipeRust));
  if (!along) t.rotation.y = HALF;
  g.add(t); return g;
};

const exchanger: Draw = (o, m) => {
  const t = new THREE.Group(); const L = Math.max(o.w, o.d); const R = Math.min(o.h * 0.6, Math.min(o.w, o.d)) / 2; const y = o.h - R;
  t.add(mesh(rod(R, L * 0.86, 30), m.shell, [0, y, 0], [0, 0, HALF]));
  for (const x of [-L * 0.43, L * 0.43, L * 0.28]) t.add(mesh(rod(R * 1.18, 0.14, 30), m.steel, [x, y, 0], [0, 0, HALF]));
  for (const x of [-1, 1]) t.add(mesh(new THREE.SphereGeometry(R, 22, 12), m.steel, [x * L * 0.43, y, 0]));
  for (const x of [-L * 0.25, L * 0.2]) t.add(mesh(box(0.35, y, R * 1.5), m.concrete, [x, y / 2, 0]));
  t.add(pipe([[L * 0.34, y, 0], [L * 0.34, y + R + 1.4, 0], [L * 0.34, y + R + 1.4, -R - 1.8]], R * 0.3, m.pipe));
  if (o.d > o.w) t.rotation.y = HALF;
  return t;
};

const reactor: Draw = (o, m) => {
  const g = new THREE.Group(); const R = Math.min(o.w, o.d) / 2; const base = Math.min(3, o.h * 0.22);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.add(mesh(box(0.35, base + 0.8, 0.35), m.frame, [Math.cos(a) * R * 0.85, (base + 0.8) / 2, Math.sin(a) * R * 0.85])); }
  g.add(mesh(rod(R * 0.35, base, 28, R), m.shell, [0, base / 2 + 0.3, 0]));
  const h = o.h - base - R * 0.5; g.add(mesh(rod(R, h, 40), m.shell, [0, base + 0.3 + h / 2, 0]));
  const dome = mesh(new THREE.SphereGeometry(R, 36, 14, 0, Math.PI * 2, 0, HALF), m.shell, [0, base + 0.3 + h, 0]); dome.scale.y = 0.45; g.add(dome);
  for (let y = base + 1.6; y < base + h; y += 2.6) g.add(mesh(rod(R * 1.02, 0.2, 40), m.steel, [0, y, 0]));
  g.add(ring(R + 0.05, base + h * 0.8, m));
  g.add(pipe([[0, o.h - 0.6, 0], [0, o.h + 1.4, 0], [R + 1.4, o.h + 1.4, 0], [R + 1.4, 0.8, 0]], R * 0.13, m.pipe));
  return g;
};

const tank: Draw = (o, m) => {
  const g = new THREE.Group(); const R = Math.min(o.w, o.d) / 2;
  g.add(mesh(rod(R, o.h, 56), m.shell, [0, o.h / 2, 0])); g.add(mesh(rod(R * 1.03, 0.3, 56), m.concrete, [0, 0.15, 0]));
  for (const f of [0.35, 0.68, 0.985]) g.add(mesh(rod(R * 1.012, 0.16, 56), m.steel, [0, o.h * f, 0]));
  const n = 34; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 0.9; g.add(mesh(box(1.1, 0.06, 0.32), m.grating, [Math.cos(a) * (R + 0.55), (i / n) * o.h, Math.sin(a) * (R + 0.55)], [0, -a, 0])); if (i % 2) g.add(mesh(box(0.05, 1, 0.05), m.rail, [Math.cos(a) * (R + 1.05), (i / n) * o.h + 0.5, Math.sin(a) * (R + 1.05)])); }
  return g;
};

const pipeRack: Draw = (o, m, r) => {
  const g = new THREE.Group(); const t = new THREE.Group(); const L = Math.max(o.w, o.d); const W = Math.min(o.w, o.d); const n = Math.max(2, Math.round(L / 4) + 1);
  const levels = [o.h * 0.6, o.h * 0.92];
  for (let i = 0; i < n; i++) {
    const z = -L / 2 + (L * i) / (n - 1);
    for (const x of [-W / 2, W / 2]) { t.add(mesh(box(0.26, o.h, 0.26), m.frame, [x, o.h / 2, z])); t.add(mesh(box(0.6, 0.35, 0.6), m.concrete, [x, 0.17, z])); }
    for (const y of levels) t.add(mesh(box(W + 0.26, 0.24, 0.24), m.frame, [0, y, z]));
    if (i && i % 2) for (const x of [-W / 2, W / 2]) t.add(beam([x, 0.4, z], [x, o.h * 0.6, z - L / (n - 1)], 0.12, m.frame));
  }
  for (const y of levels) { let x = -W / 2 + 0.3; while (x < W / 2 - 0.16) { const R = 0.09 + r() * 0.13; t.add(mesh(rod(R, L + 1.6, 14), [m.pipe, m.pipe, m.pipeGreen, m.pipeRust][Math.floor(r() * 4)], [x + R, y + 0.12 + R, 0], [HALF, 0, 0])); x += R * 2 + 0.14; } }
  if (o.w > o.d) t.rotation.y = HALF;
  g.add(t); return g;
};

const platform: Draw = (o, m) => {
  const g = new THREE.Group(); const [w, d] = [o.w, o.d]; const top = o.h;
  const deck = new THREE.PlaneGeometry(w, d); const uv = deck.attributes.uv as THREE.BufferAttribute; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w * 2, uv.getY(i) * d * 2);
  g.add(mesh(deck, m.grating, [0, top, 0], [-HALF, 0, 0]));
  for (const z of [-d / 2, 0, d / 2]) g.add(mesh(box(w, 0.24, 0.16), m.frame, [0, top - 0.14, z]));
  for (let x = -w / 2; x <= w / 2 + 0.01; x += w / Math.max(2, Math.round(w / 3))) g.add(mesh(box(0.14, 0.2, d), m.frame, [x, top - 0.14, 0]));
  for (const x of [-w / 2 + 0.3, 0, w / 2 - 0.3]) for (const z of [-d / 2 + 0.25, d / 2 - 0.25]) { g.add(mesh(box(0.24, o.y, 0.24), m.frame, [x, -o.y / 2, z])); g.add(mesh(box(0.7, 0.3, 0.7), m.concrete, [x, -o.y + 0.15, z])); }
  if (o.y > 3) for (const z of [-d / 2 + 0.25, d / 2 - 0.25]) { g.add(beam([-w / 2 + 0.3, -o.y + 0.4, z], [0, -0.3, z], 0.12, m.frame)); g.add(beam([w / 2 - 0.3, -o.y + 0.4, z], [0, -0.3, z], 0.12, m.frame)); }
  const [x, z] = [w / 2 - 0.04, d / 2 - 0.04];
  g.add(railing([[x, top, -0.55], [x, top, -z], [-x, top, -z], [-x, top, z], [x, top, z], [x, top, 0.55]], m));
  return g;
};

/** Two bolted plates on a pipe. The bolts are separate so they can turn. */
const flange: Draw = (o, m) => {
  const g = new THREE.Group(); const R = Math.min(o.w, o.h) / 2; const y = R;
  for (const z of [-0.075, 0.075]) g.add(mesh(rod(R, 0.1, 36), m.steel, [0, y, z], [HALF, 0, 0]));
  g.add(mesh(rod(R * 0.72, 0.06, 30), m.orange, [0, y, 0], [HALF, 0, 0]));
  const bolts = new THREE.Group(); bolts.name = 'bolts'; bolts.position.y = y;
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; const b = mesh(rod(0.03, 0.36, 6), m.dark, [Math.cos(a) * R * 0.82, Math.sin(a) * R * 0.82, 0], [HALF, 0, 0]); bolts.add(b); for (const z of [-0.155, 0.155]) bolts.add(mesh(rod(0.05, 0.05, 6), m.dark, [Math.cos(a) * R * 0.82, Math.sin(a) * R * 0.82, z], [HALF, 0, 0])); }
  g.add(bolts); return g;
};

const tag: Draw = (o, m) => {
  const g = new THREE.Group();
  // If the description quotes what the tag says, print its number on the tag.
  const says = /[“"]([^”"]+)[”"]/.exec(o.inspect)?.[1].match(/[A-Z]*-?\d+/)?.[0];
  const top = says ? new THREE.MeshStandardMaterial({ map: printed(says, '#f0782c', '#1d1410'), roughness: 0.6 }) : m.orange;
  g.add(mesh(box(o.w, o.h * 0.55, 0.02), top, [0, o.h * 0.7, 0])); g.add(mesh(box(o.w, o.h * 0.42, 0.02), m.blue, [0, o.h * 0.21, 0]));
  g.add(mesh(box(0.02, 0.22, 0.02), m.dark, [0, o.h + 0.06, 0])); return g;
};
const lock: Draw = (o, m) => {
  const g = new THREE.Group(); g.add(mesh(box(o.w, o.h * 0.62, o.d), m.red, [0, o.h * 0.31, 0]));
  g.add(mesh(new THREE.TorusGeometry(o.w * 0.32, 0.025, 8, 18, Math.PI * 1.25), m.steel, [0.05, o.h * 0.68, 0], [0, 0, 0.5])); return g;
};
const pump: Draw = (o, m) => {
  const g = new THREE.Group(); const t = new THREE.Group(); const L = Math.max(o.w, o.d);
  t.add(mesh(box(L, 0.3, Math.min(o.w, o.d)), m.concrete, [0, 0.15, 0])); t.add(mesh(rod(o.h * 0.27, L * 0.42, 22), m.blue, [-L * 0.2, o.h * 0.58, 0], [0, 0, HALF]));
  t.add(mesh(rod(o.h * 0.34, L * 0.16, 26), m.steel, [L * 0.27, o.h * 0.58, 0], [0, 0, HALF])); t.add(mesh(rod(0.06, L * 0.4, 10), m.dark, [L * 0.08, o.h * 0.58, 0], [0, 0, HALF]));
  t.add(pipe([[L * 0.27, o.h * 0.6, 0], [L * 0.27, o.h + 1.4, 0], [L * 0.27, o.h + 1.4, -2.2], [L * 0.27, 0.2, -2.2]], 0.13, m.pipe)); g.add(t); return g;
};
const valve: Draw = (o, m) => {
  const g = new THREE.Group(); const y = o.h * 0.45;
  g.add(mesh(rod(0.16, 3, 16), m.pipe, [0, y, 0], [0, 0, HALF])); g.add(mesh(rod(0.25, 0.3, 20), m.green, [0, y, 0])); for (const x of [-0.3, 0.3]) g.add(mesh(rod(0.27, 0.08, 20), m.steel, [x, y, 0], [0, 0, HALF]));
  g.add(mesh(rod(0.04, o.h * 0.5, 8), m.steel, [0, y + o.h * 0.25, 0])); g.add(mesh(new THREE.TorusGeometry(0.28, 0.03, 8, 24), m.red, [0, o.h * 0.96, 0], [HALF, 0, 0])); for (const a of [0, HALF]) g.add(mesh(box(0.54, 0.03, 0.03), m.red, [0, o.h * 0.96, 0], [0, a, 0]));
  return g;
};
const stack: Draw = (o, m) => {
  const g = new THREE.Group(); const R = Math.min(o.w, o.d) / 2;
  g.add(mesh(rod(R * 0.55, o.h, 20, R * 0.35), m.steel, [0, o.h / 2, 0]));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; for (let k = 0; k < 7; k++) { const at = (f: number, q: number): V3 => [Math.cos(q) * R * 2.2 * (1 - f * 0.65), f * o.h * 0.94, Math.sin(q) * R * 2.2 * (1 - f * 0.65)]; g.add(beam(at(k / 7, a), at((k + 1) / 7, a), 0.16, m.frame)); g.add(beam(at(k / 7, a), at((k + 1) / 7, a + (Math.PI * 2) / 3), 0.08, m.frame)); } }
  for (const f of [0.55, 0.72]) g.add(mesh(rod(R * 0.5, 1.6, 20), m.red, [0, o.h * f, 0])); return g;
};
const detector: Draw = (o, m) => {
  const g = new THREE.Group(); const tripod = o.h < 2;
  if (tripod) for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; g.add(beam([Math.cos(a) * 0.38, 0, Math.sin(a) * 0.38], [0, o.h * 0.75, 0], 0.035, m.dark)); } else { g.add(mesh(box(0.1, o.h, 0.1), m.frame, [0, o.h / 2, 0])); g.add(mesh(box(0.5, 0.15, 0.5), m.concrete, [0, 0.07, 0])); }
  const head = mesh(box(0.42, 0.5, 0.26), tripod ? m.yellow : m.white, [0, o.h - 0.2, 0]); g.add(head); g.add(mesh(box(0.26, 0.16, 0.02), m.glass, [0, o.h - 0.12, 0.14])); g.add(mesh(box(0.26, 0.16, 0.02), m.glass, [0, o.h - 0.12, -0.14]));
  const lamp = mesh(new THREE.SphereGeometry(0.08, 14, 10), new THREE.MeshStandardMaterial({ color: '#4a2323', roughness: 0.4 }), [0, o.h + 0.1, 0]); lamp.name = 'lamp'; g.add(lamp); return g;
};
const horn: Draw = (o, m) => {
  const g = new THREE.Group(); g.add(mesh(box(0.12, o.h, 0.12), m.frame, [0, o.h / 2, 0]));
  for (const x of [-1, 1]) g.add(mesh(rod(0.07, 0.5, 18, 0.24), m.white, [x * 0.32, o.h - 0.2, 0], [0, 0, -x * HALF]));
  const lamp = mesh(new THREE.SphereGeometry(0.15, 16, 12), new THREE.MeshStandardMaterial({ color: '#4a2323', roughness: 0.4 }), [0, o.h + 0.12, 0]); lamp.name = 'lamp'; g.add(lamp); return g;
};
const building: Draw = (o, m) => {
  const g = new THREE.Group(); g.add(mesh(box(o.w, o.h, o.d), m.concrete, [0, o.h / 2, 0])); g.add(mesh(box(o.w + 0.5, 0.3, o.d + 0.5), m.white, [0, o.h, 0]));
  for (let x = -o.w / 2 + 1.6; x < o.w / 2 - 1; x += 2.6) for (const z of [-1, 1]) g.add(mesh(box(1.5, 1, 0.08), m.window, [x, o.h * 0.62, (z * o.d) / 2]));
  g.add(mesh(box(1.1, 2.1, 0.1), m.dark, [o.w * 0.1, 1.05, o.d / 2 + 0.02])); for (const x of [-0.25, 0.22]) g.add(mesh(box(2, 1.1, 1.6), m.steel, [o.w * x, o.h + 0.65, 0])); g.add(mesh(rod(0.05, 5, 8), m.steel, [o.w * 0.42, o.h + 2.5, 0])); return g;
};
const vehicle: Draw = (o, m) => {
  const g = new THREE.Group(); const t = new THREE.Group(); const L = Math.max(o.w, o.d); const W = Math.min(o.w, o.d); const wheel = (x: number, z: number) => t.add(mesh(rod(0.36, 0.26, 20), m.boot, [x, 0.36, z], [HALF, 0, 0]));
  if (/air|bottle|trailer|cart/i.test(o.label)) { t.add(mesh(box(L, 0.18, W), m.dark, [0, 0.62, 0])); for (const z of [-W / 2, W / 2]) wheel(0, z); for (let i = 0; i < 6; i++) t.add(mesh(new THREE.CapsuleGeometry(0.17, 1, 6, 16), i % 2 ? m.green : m.white, [-L * 0.38 + i * L * 0.15, 1.35, 0])); t.add(mesh(box(L * 0.94, 0.06, 0.06), m.rail, [0, 1.45, W * 0.2])); } else {
    t.add(mesh(box(L, 0.62, W), m.white, [0, 0.82, 0])); t.add(mesh(box(L * 0.34, 0.66, W * 0.92), m.white, [L * 0.06, 1.44, 0])); t.add(mesh(box(L * 0.3, 0.46, W * 0.95), m.glass, [L * 0.06, 1.46, 0])); t.add(mesh(box(L * 0.35, 0.36, W * 0.8), m.dark, [-L * 0.3, 1.1, 0])); for (const x of [-L * 0.31, L * 0.31]) for (const z of [-W / 2, W / 2]) wheel(x, z); }
  if (o.d > o.w) t.rotation.y = HALF; g.add(t); return g;
};
const barrier: Draw = (o, m) => {
  const g = new THREE.Group(); const t = new THREE.Group(); const L = Math.max(o.w, o.d); for (const y of [0.55, 0.95]) for (let i = 0; i < 8; i++) t.add(mesh(box(L / 8, 0.2, 0.05), i % 2 ? m.orange : m.white, [-L / 2 + (L * (i + 0.5)) / 8, y, 0])); for (const x of [-L * 0.42, 0, L * 0.42]) t.add(mesh(box(0.07, 1.1, 0.5), m.dark, [x, 0.55, 0])); if (o.d > o.w) t.rotation.y = HALF; g.add(t); return g;
};
const assembly: Draw = (o, m) => { const g = new THREE.Group(); g.add(mesh(box(o.w, 0.03, o.d), m.green, [0, 0.03, 0])); g.add(mesh(box(0.08, 2.6, 0.08), m.frame, [o.w / 2, 1.3, 0])); g.add(mesh(box(1.1, 0.9, 0.06), m.green, [o.w / 2, 2.3, 0])); g.add(mesh(box(0.42, 0.42, 0.08), m.white, [o.w / 2, 2.3, 0])); return g; };
const console_: Draw = (o, m) => { const g = new THREE.Group(); g.add(mesh(box(o.w, o.h * 0.6, o.d), m.dark, [0, o.h * 0.3, 0])); g.add(mesh(box(o.w, o.h * 0.4, 0.08), m.glass, [0, o.h * 0.8, 0], [-0.2, 0, 0])); return g; };
const ladderPart: Draw = (o, m) => { const g = ladder(o.h, m, o.h > 4); g.rotation.y = HALF; return g; };

/** A person in work clothes. Limbs are named so they can move. */
export function person(m: Materials, look: { suit: THREE.Material; hat: THREE.Material; mask: boolean }): THREE.Group {
  const g = new THREE.Group();
  const limb = (name: string, x: number, y: number, len: number, r: number, mat: THREE.Material, end: THREE.Material, endSize: V3, endY: number) => { const p = new THREE.Group(); p.name = name; p.position.set(x, y, 0); p.add(mesh(new THREE.CapsuleGeometry(r, len, 5, 12), mat, [0, -len / 2, 0])); p.add(mesh(box(...endSize), end, [0, endY, endSize[2] * 0.18])); g.add(p); return p; };
  for (const x of [-0.1, 0.1]) limb(x < 0 ? 'legL' : 'legR', x, 0.86, 0.62, 0.085, look.suit, m.boot, [0.13, 0.13, 0.28], -0.79);
  g.add(mesh(new THREE.CapsuleGeometry(0.17, 0.36, 6, 18), look.suit, [0, 1.13, 0])); g.add(mesh(rod(0.188, 0.36, 22, 0.2), m.vest, [0, 1.19, 0]));
  for (const x of [-0.27, 0.27]) limb(x < 0 ? 'armL' : 'armR', x, 1.38, 0.42, 0.055, look.suit, m.glove, [0.075, 0.13, 0.09], -0.54);
  const head = new THREE.Group(); head.name = 'head'; head.position.y = 1.6; head.add(mesh(new THREE.SphereGeometry(0.125, 20, 16), m.skin, [0, 0, 0]));
  const hat = mesh(new THREE.SphereGeometry(0.155, 22, 12, 0, Math.PI * 2, 0, HALF), look.hat, [0, 0.045, 0]); head.add(hat); head.add(mesh(rod(0.19, 0.02, 22), look.hat, [0, 0.05, 0.025]));
  if (!look.mask) head.add(mesh(box(0.19, 0.05, 0.07), m.glass, [0, 0.01, 0.095]));
  if (look.mask) { head.add(mesh(new THREE.SphereGeometry(0.1, 16, 12), m.glass, [0, -0.015, 0.06])); head.add(mesh(rod(0.045, 0.08, 12), m.dark, [0, -0.08, 0.13], [HALF, 0, 0])); g.add(mesh(new THREE.CapsuleGeometry(0.075, 0.34, 5, 12), m.yellow, [0, 1.18, -0.24])); }
  g.add(mesh(rod(0.192, 0.05, 22), m.strip, [0, 1.1, 0])); g.add(mesh(rod(0.19, 0.06, 20), m.boot, [0, 0.93, 0]));
  g.add(head); return g;
}
const crew: Draw = (o, m) => person(m, { suit: /boilermaker/i.test(o.label) ? m.coverallRed : m.coverall, hat: /foreman|supervis/i.test(o.label) ? m.white : /safety|technician/i.test(o.label) ? m.green : m.yellow, mask: /boilermaker/i.test(o.label) });

export const KIT: Record<SceneObject['part'], Draw> = {
  building, control_room: building, platform, ladder: ladderPart, pipe_rack: pipeRack, flange, valve, tag, lock, vessel, column, reactor, tank, pump, exchanger,
  vent_stack: stack, gas_detector: detector, alarm_horn: horn, console: console_, vehicle, barrier, assembly_point: assembly, crew_marker: crew,
};
/** Parts that move or change are kept apart. Everything else is merged, which keeps the scene fast. */
export const MOVING = new Set<SceneObject['part']>(['crew_marker', 'flange', 'gas_detector', 'alarm_horn', 'lock', 'tag']);

export function build(o: SceneObject, m: Materials): THREE.Object3D {
  let h = 9; for (const c of o.id) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const g = new THREE.Group(); g.add(KIT[o.part](o, m, seeded(h))); g.position.set(o.x, o.y, o.z); g.name = o.id; return g;
}
