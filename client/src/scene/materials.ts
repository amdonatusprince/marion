import * as THREE from 'three';

/** Seeded random numbers, so a scene always looks the same. */
export function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function canvas(size: number, draw: (c: CanvasRenderingContext2D, r: () => number) => void, seed = 7) {
  const el = document.createElement('canvas');
  el.width = el.height = size;
  draw(el.getContext('2d')!, seeded(seed));
  const t = new THREE.CanvasTexture(el);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Painted steel that has stood outside for years: faint streaks, a few rust runs. */
const painted = () => canvas(512, (c, r) => {
  c.fillStyle = '#fff'; c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 260; i++) {
    const x = r() * 512; const y = r() * 512; const h = 30 + r() * 160;
    const g = c.createLinearGradient(0, y, 0, y + h);
    const tone = r() > 0.82 ? '130,82,48' : '70,72,74';
    g.addColorStop(0, `rgba(${tone},${0.05 + r() * 0.12})`); g.addColorStop(1, `rgba(${tone},0)`);
    c.fillStyle = g; c.fillRect(x, y, 1 + r() * 5, h);
  }
  for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(40,42,44,${r() * 0.08})`; c.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3); }
});

/** Old concrete slabs: mottled, patched and stained, each slab a slightly different shade. */
const concrete = () => canvas(2048, (c, r) => {
  const n = 8; const s = 2048 / n;
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = 150 + r() * 26; c.fillStyle = `rgb(${v},${v - 3},${v - 10})`; c.fillRect(i * s, j * s, s, s); }
  for (let i = 0; i < 26000; i++) { const v = r() > 0.5 ? 255 : 20; c.fillStyle = `rgba(${v},${v},${v},${r() * 0.06})`; c.fillRect(r() * 2048, r() * 2048, 1 + r() * 4, 1 + r() * 4); }
  for (let i = 0; i < 90; i++) {
    const x = r() * 2048; const y = r() * 2048; const q = 20 + r() * r() * 240; const g = c.createRadialGradient(x, y, 0, x, y, q); const light = r() > 0.7;
    g.addColorStop(0, light ? `rgba(225,220,208,${r() * 0.2})` : `rgba(38,36,33,${0.04 + r() * 0.14})`); g.addColorStop(1, 'rgba(90,88,84,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2);
  }
  c.strokeStyle = 'rgba(40,38,34,.42)'; c.lineWidth = 4;
  for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(i * s, 0); c.lineTo(i * s, 2048); c.moveTo(0, i * s); c.lineTo(2048, i * s); c.stroke(); }
  c.strokeStyle = 'rgba(35,33,30,.35)'; c.lineWidth = 1.5;
  for (let i = 0; i < 26; i++) { let x = r() * 2048; let y = r() * 2048; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (r() - 0.5) * 90; y += (r() - 0.5) * 90; c.lineTo(x, y); } c.stroke(); }
}, 21);

/** Short text printed on a tag. */
export function printed(text: string, back: string, ink: string) {
  const t = canvas(256, (c) => { c.fillStyle = back; c.fillRect(0, 0, 256, 256); c.fillStyle = ink; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `700 ${Math.min(120, 380 / Math.max(1, text.length) * 1.5)}px "B612", sans-serif`; c.fillText(text, 128, 136); });
  t.colorSpace = THREE.SRGBColorSpace; return t;
}

const grating = () => {
  const t = canvas(128, (c) => {
    c.clearRect(0, 0, 128, 128);
    c.fillStyle = '#fff';
    for (let i = 0; i < 128; i += 16) c.fillRect(i, 0, 6, 128);
    for (let i = 0; i < 128; i += 64) c.fillRect(0, i, 128, 6);
  });
  return t;
};

export function materials() {
  const paint = painted();
  const std = (color: string, roughness: number, metalness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const ground = concrete(); ground.repeat.set(13, 13); ground.colorSpace = THREE.SRGBColorSpace;
  return {
    shell: std('#d9d7cf', 0.48, 0.35, { map: paint }),
    steel: std('#a7acae', 0.42, 0.75, { map: paint }),
    frame: std('#7d8a8c', 0.62, 0.35, { map: paint }),
    pipe: std('#c3c5c2', 0.36, 0.7),
    pipeGreen: std('#6f8f7a', 0.5, 0.3),
    pipeRust: std('#9a6a4c', 0.72, 0.3),
    dark: std('#33393c', 0.7, 0.3),
    rail: std('#e0b23a', 0.55, 0.2),
    concrete: std('#a8a49a', 0.95, 0),
    ground: std('#e4e0d8', 0.94, 0, { map: ground }),
    gravel: std('#8d877c', 1, 0),
    wood: std('#a98a5e', 0.9, 0),
    asphalt: std('#5a5c5c', 0.95, 0),
    grating: std('#8b9496', 0.5, 0.6, { alphaMap: grating(), alphaTest: 0.5, side: THREE.DoubleSide }),
    glass: std('#20323a', 0.12, 0.6),
    window: std('#20323a', 0.12, 0.6),
    red: std('#c8302e', 0.5, 0.1),
    orange: std('#f0782c', 0.55, 0.05),
    blue: std('#2f6fb3', 0.6, 0.05),
    white: std('#efeee8', 0.6, 0.05),
    green: std('#2f8f5b', 0.6, 0.05),
    yellow: std('#f2c230', 0.55, 0.05),
    skin: std('#8d5f43', 0.8, 0),
    coverall: std('#26466b', 0.85, 0),
    coverallRed: std('#8a3a2a', 0.85, 0),
    vest: std('#e8e04a', 0.7, 0, { emissive: '#3a3800' }),
    boot: std('#25221f', 0.9, 0),
    glove: std('#c9b184', 0.9, 0),
    strip: std('#dfe3e4', 0.35, 0.2),
    line: std('#e5c64a', 0.9, 0),
  };
}
export type Materials = ReturnType<typeof materials>;
