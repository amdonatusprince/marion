// Turns the microphone into 16 kHz, 16-bit audio, in pieces of about 40 ms.
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.step = sampleRate / 16000; this.at = 0; this.sum = 0; this.n = 0; this.out = new Int16Array(640); this.i = 0; }
  process(inputs) {
    const input = inputs[0][0];
    if (!input) return true;
    for (let k = 0; k < input.length; k++) {
      this.sum += input[k]; this.n++; this.at++;
      if (this.at >= this.step) {
        this.at -= this.step;
        const v = Math.max(-1, Math.min(1, this.sum / this.n)); this.sum = 0; this.n = 0;
        this.out[this.i++] = v < 0 ? v * 32768 : v * 32767;
        if (this.i === this.out.length) { const done = this.out; this.port.postMessage(done.buffer, [done.buffer]); this.out = new Int16Array(640); this.i = 0; }
      }
    }
    return true;
  }
}
registerProcessor('mic', Mic);
