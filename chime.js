// 正しく言えたときの「ピンポン」。音のファイルは使わず、その場で作る。
let context = null;

/** ボタンを押したときに呼ぶ。押した瞬間に準備しないと、音を止められるブラウザがある。 */
export function readyChime() {
  context ??= new AudioContext();
  context.resume();
}
export function chime() {
  if (!context) return;
  for (const [frequency, after] of [[1319, 0], [1047, 0.2]]) {
    const at = context.currentTime + 0.03 + after, volume = new GainNode(context, { gain: 0 }), note = new OscillatorNode(context, { frequency });
    volume.gain.setValueAtTime(0, at);
    volume.gain.linearRampToValueAtTime(0.25, at + 0.01);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.6);
    note.connect(volume).connect(context.destination);
    note.start(at);
    note.stop(at + 0.6);
  }
}
