import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { met, type World } from '../../../shared/engine.ts';
import type { Crew, Scene3D, SceneObject } from '../../../shared/scenario.ts';
import { Gas } from './gas.ts';
import { materials, seeded, type Materials } from './materials.ts';
import { build, KIT, MOVING, mesh, pipe, setDetail, type V3 } from './parts.ts';

const LIGHT = {
  day: { sun: '#ffdcaa', power: 4.4, sky: '#2c6ca6', low: '#bdd3e0', fog: '#c3cfd3', fill: 0.8, at: [-0.71, 0.545, 0.444] as V3, exposure: 0.95 },
  dusk: { sun: '#ff9d5c', power: 2.6, sky: '#3f5670', low: '#e9a06a', fog: '#8d7468', fill: 0.6, at: [-0.9, 0.16, 0.4] as V3, exposure: 1 },
  night: { sun: '#9db8d8', power: 0.9, sky: '#0d151d', low: '#27333d', fog: '#161e25', fill: 0.35, at: [0.5, 0.7, 0.3] as V3, exposure: 1.25 },
};

/** Joins meshes that share a material, writing straight into one set of arrays. Thousands of parts become a few dozen draws. */
function merged(source: THREE.Object3D, shadows: boolean): THREE.Group {
  const by = new Map<THREE.Material, THREE.Mesh[]>();
  source.updateMatrixWorld(true);
  source.traverse((x) => { if (x instanceof THREE.Mesh) { const m = x.material as THREE.Material; const l = by.get(m); if (l) l.push(x); else by.set(m, [x]); } });
  const out = new THREE.Group(); const normal = new THREE.Matrix3();
  for (const [m, list] of by) {
    let nv = 0; let ni = 0; for (const x of list) { nv += x.geometry.attributes.position.count; ni += x.geometry.index!.count; }
    const pos = new Float32Array(nv * 3); const nor = new Float32Array(nv * 3); const uv = new Float32Array(nv * 2); const index = new Uint32Array(ni); let v = 0; let i = 0;
    for (const x of list) {
      const g = x.geometry as THREE.BufferGeometry; const p = g.attributes.position.array; const n = g.attributes.normal.array; const e = x.matrixWorld.elements; const q = normal.getNormalMatrix(x.matrixWorld).elements; const count = g.attributes.position.count;
      uv.set(g.attributes.uv.array as Float32Array, v * 2);
      for (let k = 0; k < count; k++) {
        const a = k * 3; const b = (v + k) * 3; const [X, Y, Z] = [p[a], p[a + 1], p[a + 2]]; const [A, B, C] = [n[a], n[a + 1], n[a + 2]];
        pos[b] = e[0] * X + e[4] * Y + e[8] * Z + e[12]; pos[b + 1] = e[1] * X + e[5] * Y + e[9] * Z + e[13]; pos[b + 2] = e[2] * X + e[6] * Y + e[10] * Z + e[14];
        const nx = q[0] * A + q[3] * B + q[6] * C; const ny = q[1] * A + q[4] * B + q[7] * C; const nz = q[2] * A + q[5] * B + q[8] * C; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nor[b] = nx / l; nor[b + 1] = ny / l; nor[b + 2] = nz / l;
      }
      const ix = g.index!.array; for (let k = 0; k < ix.length; k++) index[i + k] = ix[k] + v;
      i += ix.length; v += count;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(index, 1));
    const x = mesh(g, m); x.castShadow = x.receiveShadow = shadows; out.add(x);
  }
  return out;
}

export type Spot = { id: string; at: THREE.Vector3 };
type Walker = { o: SceneObject; body: THREE.Group; key: string; path: THREE.Vector3[]; phase: number };

const words = (s: string) => s.toLowerCase().split(/\W+/).map((w) => w.replace(/s$/, '')).filter((w) => w.length > 3);
/** True when someone seen from here would stand in front of a building's wall instead of the site. */
export function wallBehind(from: { x: number; z: number }, to: { x: number; z: number }, objects: SceneObject[]): boolean {
  const walls = objects.filter((o) => o.part === 'building' || o.part === 'control_room'); const way = Math.atan2(to.x - from.x, to.z - from.z);
  return [-0.3, 0, 0.3].some((turn) => [1, 2, 3, 4, 6, 8, 10, 12].some((m) => { const x = to.x + Math.sin(way + turn) * m; const z = to.z + Math.cos(way + turn) * m; return walls.some((o) => Math.abs(x - o.x) < o.w / 2 && Math.abs(z - o.z) < o.d / 2); }));
}

/** The figure in the scene that stands for a crew member, found by job title. */
export function figureFor(crew: Crew, scene: Scene3D): SceneObject | undefined {
  const mine = words(crew.job);
  return scene.objects.filter((o) => o.part === 'crew_marker').map((o) => ({ o, n: words(o.label).filter((w) => mine.includes(w)).length })).filter((x) => x.n).sort((a, b) => b.n - a.n)[0]?.o;
}

export class Site3D {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(42, 1, 0.3, 900);
  private controls: OrbitControls;
  private m: Materials = materials();
  private gas: Gas;
  private walkers: Walker[] = [];
  private lamps: { mat: THREE.MeshStandardMaterial; part: string }[] = [];
  private bolts = new Map<string, THREE.Object3D>();
  private flames: THREE.Mesh[] = [];
  private fly: { from: THREE.Vector3; to: THREE.Vector3; lookFrom: THREE.Vector3; look: THREE.Vector3; t: number; time: number } | null = null;
  private world: World | null = null;
  private clock = new THREE.Timer();
  private t = 0;
  private scenery: SceneObject[] = [];
  private stop = false;
  /** A resting scene keeps its last picture and uses no power. */
  resting = false; private fresh = true;
  private raf = 0;
  private size = new THREE.Vector2();
  private watch: ResizeObserver;
  readonly source: THREE.Vector3;
  /** Called every frame with a function that turns a place in the scene into a place on the page. */
  onFrame: ((place: (id: string) => { x: number; y: number; seen: boolean } | null) => void) | null = null;

  constructor(private holder: HTMLElement, private data: Scene3D, private opts: { mode: 'home' | 'play'; still: boolean }) {
    const light = LIGHT[data.time_of_day];
    // Somebody is working inside after dark.
    if (data.time_of_day !== 'day') { this.m.window.color.set('#6b5330'); this.m.window.emissive.set('#ffc46b'); this.m.window.emissiveIntensity = 0.85; this.m.window.metalness = 0; }
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, opts.mode === 'home' ? 1.5 : 1.75));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = light.exposure;
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.domElement.setAttribute('aria-hidden', 'true');
    holder.appendChild(this.renderer.domElement);

    const src = data.objects.find((o) => o.id === data.hazard.source)!;
    this.source = new THREE.Vector3(src.x, src.y + src.h / 2, src.z);
    this.sky(light);
    this.ground();
    this.objects();
    this.backdrop();
    this.gas = new Gas(this.source, data.hazard.direction_deg, data.hazard.reach_m);
    this.scene.add(this.gas.group);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    Object.assign(this.controls, { enableDamping: true, dampingFactor: 0.07, minDistance: 4, maxDistance: 130, maxPolarAngle: 1.5, enabled: opts.mode === 'play', screenSpacePanning: true });
    this.controls.addEventListener('start', () => { this.fly = null; });
    const [p, l] = this.view('wide'); this.camera.position.copy(p); this.controls.target.copy(l); this.controls.update();

    this.watch = new ResizeObserver(() => this.resize()); this.watch.observe(holder); this.resize();
    this.raf = requestAnimationFrame(this.frame);
    performance.mark('scene-built');
  }

  private sky(light: (typeof LIGHT)['day']) {
    const sun = new THREE.Vector3(...light.at).normalize();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(700, 40, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color(light.sky) }, low: { value: new THREE.Color(light.low) }, haze: { value: new THREE.Color(light.fog) }, sun: { value: sun }, glow: { value: new THREE.Color(light.sun) } },
      vertexShader: 'varying vec3 d; void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d; uniform vec3 top,low,haze,sun,glow;
        float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);} float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
        float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*n(p);p*=2.1;a*=.5;}return v;}
        void main(){float y=max(d.y,0.);vec3 c=mix(haze,low,smoothstep(0.,.07,y));c=mix(c,top,smoothstep(.0,.42,y));
          float s=max(dot(normalize(d),sun),0.);c+=glow*(pow(s,7.)*.20+pow(s,260.)*1.4);
          if(d.y>.02){vec2 q=d.xz/(d.y+.16);float k=smoothstep(.46,.78,fbm(q*vec2(.8,1.9)+3.));c=mix(c,mix(low,vec3(1.15,1.1,1.02),.8),k*.8*smoothstep(.03,.24,d.y));}
          gl_FragColor=vec4(c,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }));
    const env = new THREE.Scene(); const copy = dome.clone(); env.add(copy);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(600, 24), new THREE.MeshBasicMaterial({ color: '#8b857a' })); floor.rotation.x = -Math.PI / 2; floor.position.y = -8; env.add(floor);
    const pm = new THREE.PMREMGenerator(this.renderer); this.scene.environment = pm.fromScene(env, 0.02, 1, 1000).texture; pm.dispose();
    this.scene.environmentIntensity = light.fill;
    this.scene.fog = new THREE.FogExp2(light.fog, 0.0042);
    this.scene.add(dome);
    const key = new THREE.DirectionalLight(light.sun, light.power); key.position.copy(sun).multiplyScalar(140);
    key.castShadow = true; const c = key.shadow.camera; c.left = -62; c.right = 62; c.top = 62; c.bottom = -62; c.near = 20; c.far = 300;
    key.shadow.mapSize.set(4096, 4096); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.05;
    this.scene.add(key, new THREE.HemisphereLight(light.sky, '#8a7a63', light.fill * 0.9));
  }

  private ground() {
    const m = this.m;
    const far = mesh(new THREE.CircleGeometry(690, 48), m.asphalt, [0, -0.06, 0], [-Math.PI / 2, 0, 0]); far.castShadow = false;
    const pad = mesh(new THREE.PlaneGeometry(520, 520), m.ground, [0, 0, 0], [-Math.PI / 2, 0, 0]); pad.castShadow = false;
    this.scene.add(far, pad);
    const lines = new THREE.Group();
    for (const [x, z, w, d] of [[-20, 0, 7, 460], [0, -24, 460, 7]] as const) {
      const road = mesh(new THREE.PlaneGeometry(w, d), m.asphalt, [x, 0.015, z], [-Math.PI / 2, 0, 0]); road.castShadow = false; lines.add(road);
      for (let k = -150; k < 150; k += 6) { const dash = mesh(new THREE.PlaneGeometry(w < d ? 0.16 : 2.6, w < d ? 2.6 : 0.16), m.line, [w < d ? x : k, 0.03, w < d ? k : z], [-Math.PI / 2, 0, 0]); dash.castShadow = false; lines.add(dash); }
    }
    this.scene.add(lines);
  }

  private objects() {
    const still = new THREE.Group(); const { objects, connections } = this.data;
    for (const o of objects) {
      const g = build(o, this.m);
      if (!MOVING.has(o.part)) { still.add(g); continue; }
      this.scene.add(g);
      g.traverse((x) => { if (x.name === 'lamp') this.lamps.push({ mat: (x as THREE.Mesh).material as THREE.MeshStandardMaterial, part: o.part }); if (x.name === 'bolts') this.bolts.set(o.id, x); });
      if (o.part === 'crew_marker') {
        const body = g.children[0] as THREE.Group;
        const near = objects.filter((f) => f.part === 'flange' || f.part === 'valve').map((f) => ({ f, d: Math.hypot(f.x - o.x, f.z - o.z) + Math.abs(f.y - o.y - 1) })).sort((a, b) => a.d - b.d)[0];
        const to = near && near.d < 5 ? near.f : this.source; body.rotation.y = Math.atan2(to.x - o.x, to.z - o.z);
        this.walkers.push({ o, body: g as THREE.Group, key: '', path: [], phase: o.x * 3 + o.z });
      }
    }
    // Every flange sits in a real run of pipe: down through the deck on one side, over to its own rack on the other.
    const racks = objects.filter((o) => o.part === 'pipe_rack');
    for (const f of objects.filter((o) => o.part === 'flange')) {
      const y = f.y + Math.min(f.w, f.h) / 2; const R = Math.min(f.w, f.h) * 0.3; const side = f.x - this.source.x >= 0.2 ? 1 : -1;
      const rack = racks.filter((r) => Math.sign(r.x - f.x) === side).sort((a, b) => Math.abs(a.x - f.x) - Math.abs(b.x - f.x))[0];
      still.add(pipe([[f.x, y, f.z - 0.1], [f.x, y, f.z - 1.15], [f.x, 0.5, f.z - 1.15], [f.x, 0.5, f.z - 3.2]], R, this.m.pipe));
      if (rack) still.add(pipe([[f.x, y, f.z + 0.1], [f.x, y, f.z + 2.9], [f.x, rack.h + 0.75, f.z + 2.9], [rack.x, rack.h + 0.75, f.z + 2.9], [rack.x, rack.h + 0.75, rack.z + rack.d / 2 + 1]], R, this.m.pipe));
      else still.add(pipe([[f.x, y, f.z + 0.1], [f.x, y, f.z + 3], [f.x, 0.4, f.z + 3], [f.x, 0.4, f.z + 9]], R, this.m.pipe));
    }
    const by = new Map(objects.map((o) => [o.id, o]));
    for (const c of connections) {
      const a = by.get(c.from); const b = by.get(c.to); if (!a || !b) continue;
      if (c.kind === 'walkway') { const len = Math.hypot(b.x - a.x, b.z - a.z); still.add(mesh(new THREE.BoxGeometry(1.2, 0.03, len), this.m.line, [(a.x + b.x) / 2, 0.02, (a.z + b.z) / 2], [0, Math.atan2(b.x - a.x, b.z - a.z), 0])); continue; }
      const y = c.kind === 'pipe' ? Math.min(6.5, Math.max(3.4, a.y + a.h * 0.6)) : 0.1;
      still.add(pipe([[a.x, a.y + a.h * 0.55, a.z], [a.x, y + 1.2, a.z], [b.x, y + 1.2, a.z], [b.x, y + 1.2, b.z]], c.kind === 'pipe' ? 0.17 : 0.05, c.kind === 'pipe' ? this.m.pipe : this.m.dark));
    }
    this.scene.add(merged(still, true));
    for (const o of objects.filter((x) => x.part === 'vent_stack')) this.flame(o.x, o.y + o.h, o.z, 1);
  }

  private flame(x: number, y: number, z: number, s: number) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.75 * s, 4.2 * s, 14, 1, true), new THREE.MeshBasicMaterial({ color: '#ffb45a', transparent: true, opacity: 0.85, toneMapped: false, fog: false }));
    f.position.set(x, y + 1.9 * s, z); this.scene.add(f); this.flames.push(f);
  }

  /** The rest of the refinery, in unit blocks with roads between them. It is scenery, and nothing in it matters to play. */
  private backdrop() {
    const r = seeded(11); const near = new THREE.Group(); const far = new THREE.Group(); const m = this.m;
    const taken = this.data.objects.filter((o) => o.part !== 'crew_marker').map((o) => ({ x: o.x, z: o.z, r: Math.max(o.w, o.d) / 2 }));
    const put = (part: SceneObject['part'], x: number, z: number, w: number, h: number, d: number) => {
      const size = Math.max(w, d) / 2;
      if (Math.abs(x + 20) < size + 4 || Math.abs(z + 24) < size + 4 || taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + size + 2.4)) return;
      const o: SceneObject = { id: 'scenery', part, label: '', x, y: 0, z, w, h, d, page: 0, quote: '', inspect: '', reveals: [], basis: 'inferred' };
      this.scenery.push(o);
      const close = Math.hypot(x, z) < 80; setDetail(close);
      const g = new THREE.Group(); g.add(KIT[part](o, m, r)); g.position.set(x, 0, z); (close ? near : far).add(g); setDetail(true);
      if (part === 'vent_stack') this.flame(x, h, z, 0.9);
    };
    const B = 46;
    for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
      const cx = i * B + 3; const cz = j * B - 1; const away = Math.hypot(cx, cz);
      if (away > 235 || away < 20) continue;
      const pad = mesh(new THREE.PlaneGeometry(B - 9, B - 9), r() > 0.45 ? m.concrete : m.gravel, [cx, 0.02, cz], [-Math.PI / 2, 0, 0]); pad.castShadow = false; if (away > 62) near.add(pad);
      const type = r();
      if (type < 0.24) { const s = 13 + r() * 5; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) if (r() > 0.14) put('tank', cx + a * 9.6, cz + b * 9.6, s, 8 + r() * 6, s); continue; }
      const turn = r() > 0.5; const at = (u: number, v: number): [number, number] => (turn ? [cx + v, cz + u] : [cx + u, cz + v]);
      const [rx, rz] = at(0, 0); put('pipe_rack', rx, rz, turn ? 34 : 3.4, 6.6, turn ? 3.4 : 34);
      for (let v = -13; v <= 13; v += 6.5) {
        const [x1, z1] = at(-8 - r() * 2, v); const tall = r();
        if (tall < 0.5) { const w = 1.8 + r() * 1.9; put('column', x1, z1, w, 13 + r() * 24, w); } else if (tall < 0.68) put('reactor', x1, z1, 4.2, 9 + r() * 8, 4.2); else put('vessel', x1, z1, turn ? 3 : 7.5, 3.4, turn ? 7.5 : 3);
        const [x2, z2] = at(9 + r() * 2, v); if (r() < 0.62) put('exchanger', x2, z2, turn ? 1.8 : 7.4, 2.2 + (r() > 0.6 ? 2 : 0), turn ? 7.4 : 1.8); else put('pump', x2, z2, 2.4, 1.3, 1.1);
      }
      if (r() > 0.86 && away > 90) { const [x, z] = at(16, 15); put('vent_stack', x, z, 1.7, 36 + r() * 24, 1.7); }
    }
    // Small things people leave around a working site.
    for (let i = 0; i < 46; i++) { const a = r() * Math.PI * 2; const d = 9 + r() * 34; const x = Math.cos(a) * d; const z = Math.sin(a) * d; if (taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 1.6) || Math.abs(x + 20) < 4) continue;
      const g = new THREE.Group(); const k = r();
      if (k < 0.45) { g.add(mesh(new THREE.ConeGeometry(0.17, 0.62, 16), m.orange, [0, 0.33, 0]), mesh(new THREE.BoxGeometry(0.4, 0.04, 0.4), m.orange, [0, 0.02, 0])); }
      else if (k < 0.72) for (let n = 0; n < 3; n++) g.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.88, 20), [m.blue, m.frame, m.red][Math.floor(r() * 3)], [n * 0.66, 0.44, (n % 2) * 0.4]));
      else g.add(mesh(new THREE.BoxGeometry(1.2, 0.14, 1), m.wood, [0, 0.07, 0]), mesh(new THREE.BoxGeometry(1, 0.5 + r() * 0.5, 0.8), [m.frame, m.white, m.wood][Math.floor(r() * 3)], [0, 0.45, 0]));
      g.position.set(x, 0, z); g.rotation.y = r() * 3; near.add(g); }
    this.scene.add(merged(near, true), merged(far, false));
  }

  /** Camera places: where to stand and what to look at. */
  private view(name: string): [THREE.Vector3, THREE.Vector3] {
    const s = this.source; const a = THREE.MathUtils.degToRad(this.data.hazard.direction_deg); const d = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)); const side = new THREE.Vector3(-d.z, 0, d.x);
    const narrow = this.size.x && this.size.x < this.size.y ? 1.5 : 1;
    if (name === 'wide') return [s.clone().addScaledVector(d, -13.5 * narrow).addScaledVector(side, -6.5).add(new THREE.Vector3(0, 4.3 * narrow, 0)), s.clone().addScaledVector(d, 9).addScaledVector(side, 1.5).setY(s.y + 0.6)];
    if (name === 'above') return [s.clone().addScaledVector(d, -34 * narrow).addScaledVector(side, -26).setY(46 * narrow), s.clone().addScaledVector(d, this.data.hazard.reach_m * 0.42).setY(0)];
    const o = this.data.objects.find((x) => x.id === name);
    if (!o) return this.view('wide');
    const w = this.walkers.find((x) => x.o === o); const at = w ? w.body.position : new THREE.Vector3(o.x, o.y, o.z);
    const big = Math.max(o.w, o.h, o.d); const person = o.part === 'crew_marker'; const back = Math.max(person ? 5 : 5.2, big * 2.1) * narrow; const look = at.clone().add(new THREE.Vector3(0, person ? 1.1 : o.h * 0.5, 0));
    // People at work are seen over the shoulder, with what they are working on. Everyone else is seen from the front.
    const faces = w ? w.body.children[0].rotation.y : 0; const busy = person && this.data.objects.some((f) => f.part === 'flange' && Math.hypot(f.x - at.x, f.z - at.z) < 2.2 && Math.abs(f.y - at.y) < 2.5);
    const best = o.part === 'tag' ? Math.PI - 0.3 : person ? faces + (busy ? 2.5 : 0.5) : Math.atan2(-d.x - side.x * 0.35, -d.z - side.z * 0.35);
    const stand = (angle: number) => look.clone().add(new THREE.Vector3(Math.sin(angle) * back, back * 0.34, Math.cos(angle) * back));
    const clear = [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.5, -1.5, 2, -2, 2.6, -2.6].map((turn) => stand(best + turn)).filter((p) => this.open(look, p, o));
    return [(person && clear.find((p) => !wallBehind(p, look, this.data.objects))) || clear[0] || stand(best), look];
  }

  private drift: [number, number] | null = null;
  /** How far the camera may swing to each side on the home page before something tall gets in the way. */
  private clearArc(p: THREE.Vector3, l: THREE.Vector3): [number, number] {
    const tall = [...this.data.objects, ...this.scenery].filter((o) => o.h > 6 && !['platform', 'pipe_rack', 'crew_marker'].includes(o.part)); const way = new THREE.Vector3(); const to = new THREE.Vector3();
    const blocked = (a: number) => { const at = p.clone().sub(l).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a).add(l); way.copy(l).sub(at).setY(0).normalize(); return tall.some((o) => { to.set(o.x - at.x, 0, o.z - at.z); const gap = to.length() - Math.max(o.w, o.d) / 2; return gap < 3 || (gap < 14 && way.angleTo(to) < 0.5); }); };
    const reach = (side: number) => { let a = 0; while (a < 0.36 && !blocked(side * (a + 0.04))) a += 0.04; return side * a; }; return [reach(-1), reach(1)];
  }
  /** True when nothing solid stands between two points. */
  private open(a: THREE.Vector3, b: THREE.Vector3, except: SceneObject): boolean {
    const way = b.clone().sub(a); const far = way.length(); const ray = new THREE.Ray(a, way.normalize()); const box = new THREE.Box3(); const hit = new THREE.Vector3(); 
    return ![...this.data.objects, ...this.scenery].some((o) => {
      if (o === except || ['crew_marker', 'tag', 'lock', 'platform', 'assembly_point', 'ladder', 'barrier', 'flange'].includes(o.part) || o.h < 1) return false;
      const gap = o.part === 'column' || o.part === 'pump' ? 2.5 : 0.8; // both have pipes that reach out
      box.min.set(o.x - o.w / 2 - gap, o.y, o.z - o.d / 2 - gap); box.max.set(o.x + o.w / 2 + gap, o.y + o.h + gap * 1.6, o.z + o.d / 2 + gap);
      if (box.containsPoint(b)) return true;
      return !box.containsPoint(a) && !!ray.intersectBox(box, hit) && hit.distanceTo(a) < far;
    });
  }

  focus(name: string, seconds = 1.9) {
    const [to, look] = this.view(name);
    if (this.opts.still || !seconds) { this.camera.position.copy(to); this.controls.target.copy(look); this.fly = null; return; }
    this.fly = { from: this.camera.position.clone(), to, lookFrom: this.controls.target.clone(), look, t: 0, time: seconds };
  }

  update(world: World) { this.world = world; }

  private has(flag: string) { return !!this.world && flag in this.world.flags; }

  private covered = 0;
  private resize() {
    const w = this.holder.clientWidth || 1; const h = this.holder.clientHeight || 1;
    this.fresh = true; this.drift = null; this.size.set(w, h); this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.fov = w < h ? 54 : 42;
    // When a panel covers the bottom from side to side, the picture moves up into what is left. Beside the headline it moves right.
    if (this.covered || this.aside) this.camera.setViewOffset(w, h, -this.aside, this.covered / 2, w, h); else this.camera.clearViewOffset(); this.camera.updateProjectionMatrix();
  }
  private aside = 0;
  beside({ w, h, wide }: { w: number; h: number; wide: boolean }) { this.aside = wide ? w * 0.3 : 0; this.covered = wide ? 0 : h; this.resize(); }
  cover(px: number) { if (px !== this.covered) { this.covered = px; this.resize(); } }

  private people(dt: number) {
    for (const w of this.walkers) {
      const limb = (n: string) => w.body.children[0].children.find((c) => c.name === n);
      const move = this.world && this.data.moves.find((m) => m.object === w.o.id && met(this.world!, m.when));
      const key = move ? JSON.stringify(move.when) : '';
      if (move && key !== w.key) { w.key = key; w.path = move.path.map((p) => new THREE.Vector3(p.x, p.y, p.z)); }
      const next = w.path[0]; let walking = false;
      if (next) {
        const gap = next.clone().sub(w.body.position); const step = Math.min(gap.length(), dt * 3.1); walking = gap.length() > 0.05;
        if (walking) { if (Math.hypot(gap.x, gap.z) > 0.1) w.body.children[0].rotation.y = Math.atan2(gap.x, gap.z); w.body.position.addScaledVector(gap.normalize(), this.opts.still ? gap.length() : step); } else w.path.shift();
      }
      const near = this.data.objects.find((o) => o.part === 'flange' && Math.hypot(o.x - w.body.position.x, o.z - w.body.position.z) < 2.2 && Math.abs(o.y - w.body.position.y) < 2.5);
      if (near && !walking) w.body.children[0].rotation.y = Math.atan2(near.x - w.body.position.x, near.z - w.body.position.z);
      const s = this.t * 7 + w.phase; const working = near && !walking;
      const turn = working && (this.has('bolts_turning') || this.opts.mode === 'home') ? Math.sin(this.t * 3 + w.phase) * 0.22 : 0;
      for (const [n, sign] of [['legL', 1], ['legR', -1], ['armL', -1], ['armR', 1]] as const) {
        const l = limb(n); if (!l) continue;
        const goal = walking ? Math.sin(s) * 0.7 * sign : n.startsWith('arm') && working ? -1.25 + turn * sign : Math.sin(this.t * 0.9 + w.phase) * 0.03 * sign;
        l.rotation.x += (goal - l.rotation.x) * Math.min(1, dt * 9);
      }
      const head = limb('head'); if (head) head.rotation.y = Math.sin(this.t * 0.35 + w.phase) * 0.35;
    }
  }

  private frame = (now: number) => {
    if (this.stop) return;
    this.raf = requestAnimationFrame(this.frame);
    this.clock.update(now); if (this.resting && !this.fresh) return; this.fresh = false;
    const dt = Math.min(0.1, this.clock.getDelta()); this.t += dt;
    const on = this.has(this.data.hazard.flag);
    this.gas.update(this.t, on);
    this.people(dt);
    const alarm = on || this.has('crew_out') || !!this.world?.fired.some((e) => e.includes('alarm'));
    for (const l of this.lamps) { const lit = alarm && (this.opts.still || Math.sin(this.t * 9) > 0); l.mat.emissive.set(lit ? '#ff2a1f' : '#000'); l.mat.emissiveIntensity = lit ? 5 : 0; }
    const turning = this.has('bolts_turning') && !on; for (const [id, b] of this.bolts) if (id === this.data.hazard.source && turning && !this.opts.still) b.children.forEach((x, i) => { if (i % 3) x.rotation.y = this.t * 1.5 + i; });
    for (const f of this.flames) { f.scale.set(1 + Math.sin(this.t * 13) * 0.08, 1 + Math.sin(this.t * 9 + f.position.x) * 0.16, 1); f.rotation.z = 0.25 + Math.sin(this.t * 3) * 0.06; }
    if (this.fly) {
      const f = this.fly; f.t = Math.min(1, f.t + dt / f.time); const k = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      this.camera.position.lerpVectors(f.from, f.to, k); this.controls.target.lerpVectors(f.lookFrom, f.look, k);
      if (f.t >= 1) this.fly = null;
    } else if (this.opts.mode === 'home' && !this.opts.still) {
      const [p, l] = this.view('wide'); const [lo, hi] = this.drift ??= this.clearArc(p, l); const a = (hi + lo) / 2 + ((hi - lo) / 2) * Math.sin(this.t * 0.09); p.sub(l).applyAxisAngle(THREE.Object3D.DEFAULT_UP, a).add(l); p.y += Math.sin(this.t * 0.05) * 1.6; this.camera.position.copy(p); this.controls.target.copy(l);
    }
    this.controls.update(); if (this.camera.position.y < 0.7) this.camera.position.y = 0.7;
    this.renderer.render(this.scene, this.camera);
    this.onFrame?.(this.place);
  };

  private place = (id: string) => {
    const o = this.data.objects.find((x) => x.id === id); if (!o) return null;
    const w = this.walkers.find((x) => x.o === o); const v = w ? w.body.position.clone() : new THREE.Vector3(o.x, o.y, o.z);
    v.y += o.part === 'crew_marker' ? 2.15 : o.h + 0.12; v.project(this.camera);
    return { x: ((v.x + 1) / 2) * this.size.x, y: ((1 - v.y) / 2) * this.size.y, seen: v.z < 1 && Math.abs(v.x) < 1.02 && Math.abs(v.y) < 1.02 };
  };

  dispose() {
    this.stop = true; cancelAnimationFrame(this.raf); this.watch.disconnect(); this.controls.dispose();
    this.scene.traverse((x) => { if (x instanceof THREE.Mesh || x instanceof THREE.Points) x.geometry.dispose(); });
    for (const m of Object.values(this.m)) { (m.map as THREE.Texture | null)?.dispose(); m.dispose(); }
    this.scene.environment?.dispose(); this.renderer.dispose(); this.renderer.domElement.remove();
  }
}
