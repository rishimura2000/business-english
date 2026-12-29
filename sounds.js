// 復習のボタンの効果音。音のファイルは使わず、その場で作る。ボタンを押したときに呼ぶ。
let context = null;

/** notes: [高さ（Hz）, 始まるまでの秒数, 長さの秒数] */
function play(notes, loudness, type) {
  try {
    context ??= new AudioContext();
    context.resume();
    for (const [frequency, after, length] of notes) {
      const at = context.currentTime + 0.02 + after, volume = new GainNode(context, { gain: 0 }), note = new OscillatorNode(context, { frequency, type });
      volume.gain.setValueAtTime(0, at);
      volume.gain.linearRampToValueAtTime(loudness, at + 0.01);
      volume.gain.exponentialRampToValueAtTime(0.0001, at + length);
      note.connect(volume).connect(context.destination);
      note.start(at);
      note.stop(at + length);
    }
  } catch { /* 音を出せなくても、復習は続けられる */ }
}
/** 覚えた：明るく上がる3つの音。 */
export const playDone = () => play([[784, 0, 0.25], [988, 0.09, 0.25], [1319, 0.18, 0.55]], 0.2, "triangle");
/** まだ：低く短い、やわらかい音。 */
export const playNotYet = () => play([[330, 0, 0.18]], 0.16, "sine");
