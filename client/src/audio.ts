import type { Scenario } from '../../shared/scenario.ts';

/** Every sound is made here with the Web Audio API. There are no recordings. */
let ctx: AudioContext | null = null;
let main: GainNode; let room: GainNode; let noise: AudioBuffer;
let loops: AudioScheduledSourceNode[] = [];

function ready(): AudioContext | null {
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return null; }
    main = new GainNode(ctx, { gain: sounds.muted ? 0 : 1 }); const limit = new DynamicsCompressorNode(ctx, { threshold: -12, ratio: 6 }); main.connect(limit).connect(ctx.destination);
    room = new GainNode(ctx, { gain: 0.5 }); room.connect(main);
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Noise through a filter, with a volume shape given as [seconds, level] pairs. */
function wash(type: BiquadFilterType, hz: number, shape: [number, number][], q = 0.8, to = hz, out: AudioNode = room) {
  const c = ctx!; const t = c.currentTime; const end = shape.at(-1)![0];
  const src = new AudioBufferSourceNode(c, { buffer: noise, loop: true }); const f = new BiquadFilterNode(c, { type, frequency: hz, Q: q }); const g = new GainNode(c, { gain: 0 });
  if (to !== hz) f.frequency.exponentialRampToValueAtTime(to, t + end);
  for (const [s, v] of shape) g.gain.linearRampToValueAtTime(v, t + s);
  src.connect(f).connect(g).connect(out); src.start(t, Math.random() * 2); src.stop(t + end + 0.05);
}
function tone(type: OscillatorType, hz: number, at: number, len: number, level: number, to = hz) {
  const c = ctx!; const t = c.currentTime + at; const o = new OscillatorNode(c, { type, frequency: hz }); const g = new GainNode(c, { gain: 0 });
  if (to !== hz) o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + 0.012); g.gain.setValueAtTime(level, t + len * 0.6); g.gain.linearRampToValueAtTime(0, t + len);
  o.connect(g).connect(room); o.start(t); o.stop(t + len + 0.02);
}
function loop(type: BiquadFilterType, hz: number, level: number, sway = 0.1) {
  const c = ctx!; const src = new AudioBufferSourceNode(c, { buffer: noise, loop: true }); const f = new BiquadFilterNode(c, { type, frequency: hz, Q: 0.6 }); const g = new GainNode(c, { gain: 0 }); g.gain.linearRampToValueAtTime(level, c.currentTime + 2);
  const slow = new OscillatorNode(c, { frequency: sway }); const depth = new GainNode(c, { gain: level * 0.35 }); slow.connect(depth).connect(g.gain); slow.start(); src.connect(f).connect(g).connect(room); src.start(0, Math.random()); loops.push(src, slow);
}
function hum(hz: number, level: number) { const c = ctx!; for (const [k, v] of [[1, 1], [2, 0.5], [3, 0.2]]) { const o = new OscillatorNode(c, { frequency: hz * k + Math.random() * 0.4 }); const g = new GainNode(c, { gain: 0 }); g.gain.linearRampToValueAtTime(level * v, c.currentTime + 2); o.connect(g).connect(room); o.start(); loops.push(o); } }

const PLAY: Record<string, () => void> = {
  radio: () => { wash('bandpass', 1900, [[0.01, 0.55], [0.09, 0.3], [0.13, 0]]); tone('square', 1150, 0.13, 0.05, 0.08); },
  alarm: () => { for (let i = 0; i < 9; i++) { tone('square', 2350, i * 0.42, 0.16, 0.26); tone('square', 1870, i * 0.42 + 0.18, 0.16, 0.26); } },
  hiss: () => { wash('highpass', 1100, [[0.03, 0.9], [0.5, 0.55], [5, 0.34], [12, 0.16], [18, 0]], 0.4); wash('lowpass', 190, [[0.02, 1], [0.7, 0.25], [2, 0]]); tone('sine', 62, 0, 0.9, 0.5, 30); },
  power_down: () => { tone('sawtooth', 118, 0, 2.4, 0.13, 22); tone('sine', 59, 0, 2.6, 0.3, 14); wash('lowpass', 1400, [[0.02, 0.4], [2.2, 0]], 0.5, 70); },
  impact: () => { tone('sine', 74, 0, 1.6, 0.9, 20); wash('lowpass', 700, [[0.01, 1], [0.5, 0.5], [2.6, 0]], 0.5, 90); wash('bandpass', 2300, [[0.05, 0.3], [1.1, 0.2], [3, 0]], 5, 420); for (const h of [311, 467, 741]) tone('triangle', h, 0.06, 1.5, 0.06, h * 0.93); },
  engine_out: () => { tone('sawtooth', 340, 0, 3.4, 0.07, 42); wash('bandpass', 1500, [[0.02, 0.4], [3.2, 0]], 1.2, 130); },
  warning: () => { tone('triangle', 494, 0, 0.3, 0.14); tone('triangle', 392, 0.34, 0.5, 0.14); },
  calm: () => { for (const [i, h] of [196, 246.9, 293.7, 392].entries()) tone('sine', h, i * 0.16, 3.2 - i * 0.2, 0.08); },
};

export const sounds = {
  muted: false,
  /** Called from a click, because browsers only allow sound after one. */
  begin(s: Scenario) {
    if (!ready()) return;
    this.end();
    const where = s.scene.view === '3d_site' ? 'site' : s.scene.theme;
    if (where === 'site') { loop('lowpass', 210, 0.6, 0.07); loop('bandpass', 620, 0.08, 0.13); hum(59, 0.05); }
    else if (where === 'sea') { loop('lowpass', 150, 0.5, 0.16); loop('bandpass', 900, 0.05, 0.11); hum(41, 0.05); }
    else if (where === 'air') { loop('lowpass', 420, 0.4, 0.05); loop('highpass', 2600, 0.016, 0.07); hum(96, 0.02); }
    else { loop('lowpass', 320, 0.2, 0.04); hum(60, 0.04); }
  },
  moment(kind: string) { if (ready()) PLAY[kind]?.(); },
  ending(outcome: string) { if (ready() && outcome === 'historical') setTimeout(() => { if (ctx) { tone('sine', 98, 0, 5, 0.14, 92); tone('sine', 116.5, 0.4, 5, 0.09, 110); } }, 3500); },
  /** The room drops while someone is on the radio. */
  duck(on: boolean) { if (ctx) room.gain.linearRampToValueAtTime(on ? 0.16 : 0.5, ctx.currentTime + 0.25); },
  mute(on: boolean) { this.muted = on; if (ctx) main.gain.linearRampToValueAtTime(on ? 0 : 1, ctx.currentTime + 0.1); return on; },
  end() { for (const l of loops) { try { l.stop(); } catch { /* not started */ } } loops = []; },
  /** Where a crew member's voice goes: through a radio, a phone line or a breathing mask. */
  speaker(place: string): { ctx: AudioContext; input: AudioNode } | null {
    const c = ready(); if (!c) return null;
    const mask = /mask/i.test(place); const near = /beside you|across the control room|at the|behind you|in the seat/i.test(place);
    const low = new BiquadFilterNode(c, { type: 'highpass', frequency: near ? 90 : 320 }); const high = new BiquadFilterNode(c, { type: 'lowpass', frequency: near ? 9000 : mask ? 1900 : 3300 });
    const bend = new WaveShaperNode(c, { curve: Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * (near ? 1 : 2.2))) }); const g = new GainNode(c, { gain: near ? 1.1 : 0.95 });
    low.connect(high).connect(bend).connect(g).connect(main); return { ctx: c, input: low };
  },
};
