/** Drawings for the 2D scenes. Each is drawn around 0,0 on a canvas that is already moved and scaled. */
type C = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const poly = (c: C, p: number[][], close = true) => { c.beginPath(); p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); if (close) c.closePath(); };
const fill = (c: C, color: string, p: number[][]) => { c.fillStyle = color; poly(c, p); c.fill(); };
const rect = (c: C, color: string, x: number, y: number, w: number, h: number) => { c.fillStyle = color; c.fillRect(x, y, w, h); };
const light = (c: C, color: string, x: number, y: number, r: number, a = 1) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, `${color}00`); c.globalAlpha *= a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha /= a; };

/** A ship from above, one unit long, pointing up. */
export function ship(c: C, kind: 'ship' | 'warship', own: boolean) {
  const war = kind === 'warship'; const w = war ? 0.13 : 0.17;
  fill(c, war ? '#8b979d' : '#6f4b3a', war ? [[0, -0.5], [w * 0.45, -0.32], [w * 0.5, -0.05], [w * 0.5, 0.42], [w * 0.38, 0.5], [-w * 0.38, 0.5], [-w * 0.5, 0.42], [-w * 0.5, -0.05], [-w * 0.45, -0.32]] : [[0, -0.5], [w * 0.4, -0.42], [w * 0.5, -0.3], [w * 0.5, 0.46], [w * 0.4, 0.5], [-w * 0.4, 0.5], [-w * 0.5, 0.46], [-w * 0.5, -0.3], [-w * 0.4, -0.42]]);
  if (war) { rect(c, '#b9c2c6', -w * 0.34, -0.16, w * 0.68, 0.15); rect(c, '#a5afb4', -w * 0.3, 0.06, w * 0.6, 0.12); rect(c, '#6c777c', -w * 0.16, -0.1, w * 0.32, 0.06); rect(c, '#525c61', -w * 0.4, 0.3, w * 0.8, 0.15); c.fillStyle = '#5f6a6f'; c.beginPath(); c.arc(0, -0.27, w * 0.2, 0, TAU); c.fill(); rect(c, '#5f6a6f', -0.006, -0.37, 0.012, 0.1); }
  else { for (let i = 0; i < 6; i++) { c.strokeStyle = '#8f6852'; c.lineWidth = 0.008; c.strokeRect(-w * 0.36, -0.34 + i * 0.105, w * 0.72, 0.085); } rect(c, '#d9d4c8', -w * 0.42, 0.32, w * 0.84, 0.1); rect(c, '#b8562c', -w * 0.14, 0.43, w * 0.28, 0.05); }
  light(c, '#ff5148', -w * 0.5, -0.1, 0.05, 0.9); light(c, '#4fe08c', w * 0.5, -0.1, 0.05, 0.9); light(c, '#fff4d6', 0, -0.44, own ? 0.09 : 0.06, 0.9); light(c, '#fff4d6', 0, 0.45, 0.05, 0.7);
}

/** An airliner from above, one unit long, pointing up. */
export function plane(c: C, lit: boolean) {
  const m = lit ? '#eceae4' : '#7d868a';
  fill(c, m, [[0, -0.5], [0.045, -0.4], [0.045, 0.36], [0, 0.5], [-0.045, 0.36], [-0.045, -0.4]]);
  for (const s of [-1, 1]) { fill(c, lit ? '#cfcfc9' : '#6a7377', [[s * 0.03, -0.12], [s * 0.46, 0.17], [s * 0.46, 0.22], [s * 0.03, 0.1]]); fill(c, lit ? '#cfcfc9' : '#6a7377', [[s * 0.02, 0.33], [s * 0.17, 0.44], [s * 0.17, 0.48], [s * 0.02, 0.43]]); for (const [x, y] of [[0.17, -0.02], [0.3, 0.07]]) rect(c, '#8d979b', s * x - 0.018, y - 0.05, 0.036, 0.1); }
  if (lit) { light(c, '#ff5148', -0.46, 0.18, 0.06); light(c, '#4fe08c', 0.46, 0.18, 0.06); light(c, '#fff8e4', 0, -0.48, 0.12); }
}

/** A lit room seen from the front, one unit wide and 0.6 high, with people at work in it. */
export function room(c: C, kind: string, lit: boolean, t: number) {
  const warm = kind === 'office'; rect(c, '#0b0f12', -0.52, -0.33, 1.04, 0.68);
  rect(c, lit ? (warm ? '#4a3d2c' : '#22343d') : '#151a1e', -0.5, -0.31, 1, 0.62); rect(c, lit ? (warm ? '#33291e' : '#18262d') : '#101417', -0.5, 0.17, 1, 0.14);
  if (!warm) for (let i = 0; i < 3; i++) { const on = lit ? '#8fb7c4' : '#20282c'; rect(c, '#0e1518', -0.45 + i * 0.31, -0.26, 0.28, 0.17); c.strokeStyle = on; c.lineWidth = 0.006; c.beginPath(); for (let k = 0; k <= 12; k++) { const x = -0.43 + i * 0.31 + k * 0.02; const y = -0.175 + Math.sin(k * 0.9 + i * 2 + t * 0.6) * 0.03 * (lit ? 1 : 0); if (k) c.lineTo(x, y); else c.moveTo(x, y); } c.stroke(); if (lit) for (let k = 0; k < 5; k++) rect(c, '#5bb98b', -0.43 + i * 0.31 + k * 0.03, -0.12, 0.016, 0.012); }
  else { rect(c, lit ? '#c9b78c' : '#23282b', -0.42, -0.25, 0.26, 0.15); rect(c, lit ? '#6f5b3c' : '#1b2023', 0.1, -0.26, 0.2, 0.2); light(c, '#ffdf9e', -0.05, -0.3, 0.34, lit ? 0.42 : 0.001); }
  const n = warm ? 5 : 6; for (let i = 0; i < n; i++) { const x = -0.4 + (i * 0.8) / (n - 1); const y = warm ? 0.1 : 0.06 + (i % 2) * 0.035; const nod = Math.sin(t * 0.5 + i * 1.7) * 0.004; c.fillStyle = lit ? '#0d1215' : '#0a0d0f'; c.beginPath(); c.arc(x + nod, y - 0.06, 0.028, 0, TAU); c.fill(); c.beginPath(); c.ellipse(x, y + 0.035, 0.052, 0.07, 0, Math.PI, TAU); c.fill(); }
  rect(c, lit ? (warm ? '#7b5d38' : '#3a4b53') : '#1a2024', -0.5, warm ? 0.12 : 0.115, 1, 0.05); if (!warm && lit) for (let i = 0; i < 6; i++) rect(c, '#b6d5df', -0.43 + i * 0.16, 0.085, 0.06, 0.03);
}

/** The shuttle on an icy pad, about one unit high. `rise` lifts it off. */
export function shuttle(c: C, t: number, rise: number, ice: boolean) {
  // Fixed tower
  c.strokeStyle = '#7e8a90'; c.lineWidth = 0.006; rect(c, '#4b555b', 0.13, -0.42, 0.012, 0.86); rect(c, '#4b555b', 0.27, -0.42, 0.012, 0.86);
  for (let i = 0; i < 14; i++) { const y = -0.42 + i * 0.0615; c.beginPath(); c.moveTo(0.136, y); c.lineTo(0.276, y); c.moveTo(i % 2 ? 0.136 : 0.276, y); c.lineTo(i % 2 ? 0.276 : 0.136, y + 0.0615); c.stroke(); }
  rect(c, '#5d686e', 0.2, -0.56, 0.008, 0.15); if (rise < 0.02) { rect(c, '#6b767c', 0.03, -0.22, 0.11, 0.018); rect(c, '#6b767c', 0.03, -0.38, 0.11, 0.014); }
  rect(c, '#39434a', -0.24, 0.42, 0.56, 0.05); rect(c, '#2a3338', -0.3, 0.47, 0.68, 0.04);
  c.save(); c.translate(0, -rise);
  if (rise > 0) for (const x of [-0.088, 0.062]) { light(c, '#fff3c4', x + 0.01, 0.46, 0.14); c.fillStyle = '#ffe9a8'; c.beginPath(); c.moveTo(x - 0.014, 0.4); c.lineTo(x + 0.036, 0.4); c.lineTo(x + 0.011, 0.62 + Math.sin(t * 40) * 0.02); c.fill(); }
  // External tank, two boosters, orbiter
  c.fillStyle = '#b8682f'; c.beginPath(); c.ellipse(0, -0.31, 0.046, 0.1, 0, Math.PI, TAU); c.fill(); c.fillRect(-0.046, -0.311, 0.092, 0.64); rect(c, '#a35a28', -0.046, -0.1, 0.092, 0.012); rect(c, '#a35a28', 0.02, -0.311, 0.026, 0.64);
  for (const x of [-0.088, 0.062]) { fill(c, '#e6e5df', [[x, -0.2], [x + 0.013, -0.27], [x + 0.026, -0.2], [x + 0.026, 0.4], [x - 0.006, 0.42], [x + 0.032, 0.42], [x, 0.4]]); rect(c, '#e6e5df', x, -0.2, 0.026, 0.6); rect(c, '#c6c6c0', x + 0.017, -0.2, 0.009, 0.6); for (const y of [-0.05, 0.1, 0.25]) rect(c, '#8f8f8a', x, y, 0.026, 0.006); }
  fill(c, '#f3f2ec', [[-0.002, -0.17], [0.022, -0.11], [0.03, 0.05], [0.105, 0.29], [0.105, 0.33], [0.03, 0.34], [-0.034, 0.34], [-0.109, 0.33], [-0.109, 0.29], [-0.034, 0.05], [-0.026, -0.11]]); fill(c, '#23292d', [[-0.016, -0.105], [0.012, -0.105], [0.016, -0.088], [-0.02, -0.088]]); fill(c, '#d8d7d0', [[-0.006, 0.12], [0.002, 0.12], [0.004, 0.345], [-0.008, 0.345]]); for (const x of [-0.022, 0.018]) { c.fillStyle = '#3a4146'; c.beginPath(); c.ellipse(x, 0.355, 0.014, 0.02, 0, 0, TAU); c.fill(); }
  c.restore();
  if (ice) { c.strokeStyle = 'rgba(226,240,246,.92)'; c.lineCap = 'round'; for (let i = 0; i < 44; i++) { const lvl = Math.floor(i / 9); const x = 0.14 + ((i * 37) % 100) / 100 * 0.135; const y = -0.3 + lvl * 0.155; const l = 0.014 + ((i * 53) % 17) / 17 * 0.045; c.lineWidth = 0.0035; c.beginPath(); c.moveTo(x, y); c.lineTo(x, y + l); c.stroke(); } for (let i = 0; i < 18; i++) { const x = -0.22 + i * 0.03; c.lineWidth = 0.004; c.beginPath(); c.moveTo(x, 0.47); c.lineTo(x, 0.48 + ((i * 29) % 11) / 11 * 0.03); c.stroke(); } rect(c, 'rgba(226,240,246,.75)', 0.13, -0.424, 0.152, 0.006); }
}

/** Small marks for places that aren't cities. */
export function place(c: C, kind: string, r: number, dead: boolean) {
  const ink = dead ? '#6b757a' : '#d9dcd8'; c.fillStyle = ink; c.strokeStyle = ink; c.lineWidth = r * 0.2;
  if (kind === 'plant') { for (const x of [-0.55, 0.55]) fill(c, ink, [[x * r - r * 0.5, r * 0.7], [x * r - r * 0.28, -r * 0.1], [x * r - r * 0.36, -r * 0.8], [x * r + r * 0.36, -r * 0.8], [x * r + r * 0.28, -r * 0.1], [x * r + r * 0.5, r * 0.7]]); }
  else if (kind === 'control' || kind === 'office') { c.fillRect(-r * 0.8, -r * 0.7, r * 1.6, r * 1.3); c.fillStyle = '#14181b'; c.fillRect(-r * 0.55, -r * 0.45, r * 1.1, r * 0.55); }
  else if (kind === 'airport') { c.save(); c.rotate(-0.95); c.fillRect(-r * 0.2, -r * 1.5, r * 0.4, r * 3); c.restore(); }
  else if (kind === 'land') { fill(c, ink, [[-r * 0.3, r * 0.8], [-r * 0.18, -r * 0.5], [r * 0.18, -r * 0.5], [r * 0.3, r * 0.8]]); light(c, '#fff0c0', 0, -r * 0.7, r * 1.6); }
  else { c.beginPath(); c.arc(0, 0, r * 0.55, 0, TAU); c.fillStyle = '#14181b'; c.fill(); c.stroke(); }
}
