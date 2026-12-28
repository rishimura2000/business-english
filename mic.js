// マイクの音を 16bit の細切れにして送り出す（1回 40ミリ秒ぶん）。
class Mic extends AudioWorkletProcessor {
  constructor() { super(); this.buffer = new Int16Array(640); this.n = 0; this.sum = 0; }
  process([input]) {
    const samples = input[0];
    if (!samples) return true;
    for (const s of samples) {
      const v = Math.max(-1, Math.min(1, s));
      this.sum += v * v;
      this.buffer[this.n++] = v < 0 ? v * 32768 : v * 32767;
      if (this.n === this.buffer.length) {
        const pcm = this.buffer.slice().buffer;
        this.port.postMessage({ pcm, level: Math.sqrt(this.sum / this.n) }, [pcm]);
        this.n = 0; this.sum = 0;
      }
    }
    return true;
  }
}
registerProcessor("mic", Mic);
