import type { Session } from '@google/genai';
import { api } from './api.ts';
import { sounds } from './audio.ts';
import type { Run } from './run.ts';

const YES = /\b(confirm(ed)?|affirmative|yes|yeah|correct|do it|go ahead|that’?'?s right)\b/i;
const NO = /\b(cancel|negative|no|don’?'?t|wait|hold on|never ?mind)\b/i;
/** Works out whether the player confirmed an order. Code decides this, not the crew member. */
export const answerTo = (said: string): 'yes' | 'no' | null => (NO.test(said) ? 'no' : YES.test(said) ? 'yes' : null);

const to64 = (b: ArrayBuffer) => { let s = ''; for (const x of new Uint8Array(b)) s += String.fromCharCode(x); return btoa(s); };
const from64 = (s: string) => { const b = atob(s); const a = new Int16Array(b.length >> 1); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i * 2) | (b.charCodeAt(i * 2 + 1) << 8); return a; };

type Line = { crew: string; session: Session; input: AudioNode; ctx: AudioContext; at: number; playing: Set<AudioBufferSourceNode>; stale: boolean };
export type VoiceState = 'off' | 'listening' | 'thinking' | 'speaking';

/**
 * A live voice line to one crew member, straight from the browser to Gemini with a one-use pass.
 * Opening a line to someone else closes this one, so two crew members never share a conversation.
 */
export class Voice {
  state: VoiceState = 'off';
  private line: Line | null = null;
  private opening: Promise<Line> | null = null;
  private mic: { stream: MediaStream; ctx: AudioContext } | null = null;
  private held = false;
  private waitingAudio: ArrayBuffer[] = [];
  private sending = false;
  private turn = { said: '', reply: '', saidId: 0, replyId: 0, crew: '', pending: false, settled: false, correcting: false };
  private late = 0;
  private closed = false;

  constructor(private run: Run, private changed: () => void, private trouble: (text: string) => void) {
    run.onTyped = (crew) => this.refresh(crew);
    run.onOrderSettled = (order, done) => { const o = run.s.orders.find((x) => x.id === order)!; if (this.line?.crew === o.to) this.note(done ? `(They confirmed the order: ${o.label}. You are doing it now.)` : `(They cancelled the order: ${o.label}. Don’t do it.)`); };
  }
  private set(s: VoiceState) { if (s === this.state) return; this.state = s; this.run.hold('radio', s === 'thinking'); sounds.duck(s !== 'off'); this.changed(); }
  /** Typed messages change what this person remembers, so the line has to be opened again. */
  refresh(crew: string) { if (this.line?.crew === crew) this.line.stale = true; }
  private note(text: string) { this.line?.session.sendClientContent({ turns: [{ role: 'user', parts: [{ text }] }], turnComplete: false }); }

  private async listen() {
    if (this.mic) { if (this.mic.ctx.state === 'suspended') await this.mic.ctx.resume(); return; }
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    const ctx = new AudioContext(); await ctx.audioWorklet.addModule('/mic.js');
    const node = new AudioWorkletNode(ctx, 'mic', { numberOfOutputs: 0 }); ctx.createMediaStreamSource(stream).connect(node);
    node.port.onmessage = (e) => { if (!this.held) return; if (this.sending) this.send(e.data); else this.waitingAudio.push(e.data); };
    this.mic = { stream, ctx };
  }
  private send(b: ArrayBuffer) { this.line?.session.sendRealtimeInput({ audio: { data: to64(b), mimeType: 'audio/pcm;rate=16000' } }); }

  private async open(crew: string): Promise<Line> {
    if (this.line && this.line.crew === crew && !this.line.stale) return this.line;
    this.hangUp();
    const [{ GoogleGenAI }, pass] = await Promise.all([import('@google/genai'), api.voice(this.run.info(crew))]);
    const out = sounds.speaker(this.run.s.crew.find((c) => c.id === crew)!.place); if (!out) throw new Error('This browser can’t play sound.');
    let line: Line | null = null;
    const session = await new GoogleGenAI({ apiKey: pass.token, httpOptions: { apiVersion: 'v1beta' } }).live.connect({
      model: pass.model, config: {},
      callbacks: { onmessage: (m) => line && this.hear(line, m), onerror: () => line && this.drop(line), onclose: () => line && this.drop(line) },
    });
    line = { crew, session, ...out, at: 0, playing: new Set(), stale: false };
    if (this.closed) { session.close(); throw new Error('closed'); }
    return (this.line = line);
  }
  private drop(line: Line) { if (this.line !== line) return; this.line = null; if (this.state !== 'off') { this.set('off'); this.trouble('The radio cut out. Hold to talk and try again.'); } }
  private hangUp() { const l = this.line; this.line = null; if (!l) return; for (const p of l.playing) p.stop(); try { l.session.close(); } catch { /* already closed */ } }
  private quiet() { if (this.line) { for (const p of this.line.playing) p.stop(); this.line.playing.clear(); this.line.at = 0; } }

  async press() {
    if (this.held || this.run.phase !== 'live' || this.run.waiting) return;
    this.held = true; this.sending = false; this.waitingAudio = []; clearTimeout(this.late); this.quiet(); sounds.moment('radio'); this.set('listening');
    const crew = this.run.crew; this.turn = { said: '', reply: '', saidId: 0, replyId: 0, crew, pending: !!this.run.world.pending, settled: false, correcting: false };
    try { await this.listen(); } catch { this.held = false; this.set('off'); this.trouble('Marion can’t hear you. Allow the microphone in your browser, or type instead.'); return; }
    try {
      this.opening = this.open(crew); const line = await this.opening;
      line.session.sendRealtimeInput({ activityStart: {} }); for (const b of this.waitingAudio) this.send(b); this.waitingAudio = []; this.sending = true;
      if (!this.held) this.finish();
    } catch (e) { this.held = false; if (this.closed) return; this.set('off'); this.trouble((e as Error).message || 'The radio didn’t connect. Try again, or type instead.'); }
  }
  release() {
    if (!this.held) return;
    this.held = false; if (this.state === 'listening') this.set('thinking');
    if (this.sending) this.finish();
  }
  private finish() {
    this.sending = false; this.line?.session.sendRealtimeInput({ activityEnd: {} });
    const t = this.turn; if (!t.saidId) t.saidId = this.run.add(t.crew, 'player', '…').id;
    this.late = window.setTimeout(() => { if (this.state === 'thinking') { this.set('off'); this.trouble('No answer on the radio. Try again.'); } }, 15_000);
  }

  private hear(line: Line, m: any) {
    if (line !== this.line) return;
    const t = this.turn; const run = this.run; const c = m.serverContent;
    if (c?.interrupted) this.quiet();
    if (c?.inputTranscription?.text) {
      t.said += c.inputTranscription.text; if (!t.saidId) t.saidId = run.add(t.crew, 'player', t.said.trim()).id; else run.edit(t.crew, t.saidId, t.said.trim() || '…');
      this.settle();
    }
    for (const p of c?.modelTurn?.parts ?? []) if (p.inlineData?.data && !this.held) { this.play(line, from64(p.inlineData.data)); this.set('speaking'); }
    if (c?.outputTranscription?.text) {
      t.reply += c.outputTranscription.text; const text = t.reply.trim();
      if (text) { if (!t.replyId) t.replyId = run.add(t.crew, 'crew', text).id; else run.edit(t.crew, t.replyId, text); }
    }
    if (m.toolCall) line.session.sendToolResponse({
      functionResponses: (m.toolCall.functionCalls ?? []).map((f: any) => {
        const order = run.s.orders.find((o) => o.id === f.args?.order_id && o.to === line.crew);
        const r = order && f.name === 'propose_order' ? run.propose(order.id, true) : { ok: false, say: 'I can’t do that one.' };
        return { id: f.id, name: f.name, response: r.ok ? { result: 'waiting for them to confirm', say: `Repeat the order back in your own words, then ask them to confirm. The order: ${order!.repeat_back}` } : { result: 'not possible right now', say: `Tell them this, in your own words: ${r.say}` } };
      }),
    });
    if (c?.turnComplete) void this.check(line);
  }
  /** A spoken yes or no to an order that was already waiting when the player started talking. */
  private settle() {
    const t = this.turn; if (!t.pending || t.settled || !this.run.world.pending) return;
    const a = answerTo(t.said); if (!a) return;
    t.settled = true; if (a === 'yes') this.run.confirm(); else this.run.cancel();
  }

  /** The Guard listens after each answer. If something unsupported was said, the crew member corrects themselves out loud. */
  private async check(line: Line) {
    const t = this.turn; if (!t.reply.trim()) return;
    clearTimeout(this.late); const done = { ...t }; t.reply = ''; t.replyId = 0;
    try {
      const v = await api.guard({ ...this.run.info(done.crew), question: done.said.slice(0, 590), answer: done.reply.slice(0, 1190) });
      this.run.heard(done.crew, v.heard, v.told);
      if (v.unsupported.length && !done.correcting && line === this.line && !this.held) { this.turn.correcting = true; line.session.sendClientContent({ turns: [{ role: 'user', parts: [{ text: `(You just said something you don’t know: ${v.unsupported.join('; ')}. Correct yourself out loud in one short sentence, starting with “Correction”.)` }] }], turnComplete: true }); }
    } catch { /* The conversation carries on. The fact just isn’t added to the notes. */ }
  }

  private play(line: Line, pcm: Int16Array) {
    const buffer = line.ctx.createBuffer(1, pcm.length, 24000); const d = buffer.getChannelData(0); for (let i = 0; i < pcm.length; i++) d[i] = pcm[i] / 32768;
    const src = new AudioBufferSourceNode(line.ctx, { buffer }); src.connect(line.input); line.at = Math.max(line.at, line.ctx.currentTime + 0.06); src.start(line.at); line.at += buffer.duration; line.playing.add(src);
    src.onended = () => { line.playing.delete(src); if (!line.playing.size && line === this.line && this.state === 'speaking') this.set('off'); };
  }
  close() { this.closed = true; this.held = false; clearTimeout(this.late); this.hangUp(); this.mic?.stream.getTracks().forEach((x) => x.stop()); void this.mic?.ctx.close(); this.mic = null; this.set('off'); }
}
