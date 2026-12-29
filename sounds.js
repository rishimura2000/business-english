// ボタンの効果音。音のファイルは使わず、その場で作る。ボタンを押したときに呼ぶ。
let context = null;
let playedAt = -Infinity;

/** notes: [高さ（Hz）, 始まるまでの秒数, 長さの秒数] */
function play(notes, loudness, type) {
  playedAt = performance.now();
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
/** ほかのボタン：スイッチのような「カチッ」。ごく短い雑音を2回、押す音と戻る音として続ける。 */
let noise = null;
function playClick() {
  try {
    context ??= new AudioContext();
    context.resume();
    if (!noise) {
      noise = new AudioBuffer({ length: Math.round(context.sampleRate * 0.02), sampleRate: context.sampleRate });
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    for (const [after, frequency, loudness] of [[0, 2600, 0.5], [0.028, 3800, 0.28]]) {
      const at = context.currentTime + 0.005 + after, volume = new GainNode(context, { gain: 0 });
      volume.gain.setValueAtTime(loudness, at);
      volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.014);
      const source = new AudioBufferSourceNode(context, { buffer: noise });
      source.connect(new BiquadFilterNode(context, { type: "bandpass", frequency, Q: 1.4 })).connect(volume).connect(context.destination);
      source.start(at);
    }
  } catch { /* 音を出せなくても、ボタンは動く */ }
}
/**
 * 自分の音がないボタンに、クリック音を付ける。押したときの処理のあとに呼ばれるので、もう音が鳴っていれば鳴らさない。
 * 通話と会議の間は、マイクが拾って自分の声と間違えるので鳴らさない。声を聞き取るボタンと、お手本を聞くボタンも同じ。
 */
export function clickSounds() {
  document.addEventListener("click", ({ target }) => {
    const pressed = target.closest?.("button, summary, a[href], input[type=radio], input[type=checkbox]");
    if (!pressed || pressed.closest("#call, #room") || pressed.matches(".speak, .waiting, .playing") || performance.now() - playedAt < 60) return;
    playClick();
  });
}
