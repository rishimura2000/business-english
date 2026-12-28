// 相手の後ろの雑音と、電波の悪さ。録音は使わず、その場で音を作る。
const SECONDS = 14;   // この長さの音をくり返す
const between = (a, b) => a + Math.random() * (b - a);

function hiss(c) {
  const buffer = c.createBuffer(1, c.length, c.sampleRate), data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = new AudioBufferSourceNode(c, { buffer });
  source.start();
  return source;
}
function level(c, gain) { const g = new GainNode(c, { gain }); g.connect(c.destination); return g; }
/** 短い音を1つ。 */
function ping(c, out, { type = "sine", frequency, at, length, gain }) {
  const tone = new OscillatorNode(c, { type, frequency }), g = new GainNode(c, { gain: 0 });
  g.gain.setValueAtTime(gain, at);
  g.gain.exponentialRampToValueAtTime(0.0001, at + length);
  tone.connect(g).connect(out);
  tone.start(at); tone.stop(at + length);
}
/** 大勢の話し声。声の高さと口の形にあたる響きを、音節の速さで変える。 */
function chatter(c, out, people) {
  for (let n = 0; n < people; n++) {
    const voice = new OscillatorNode(c, { type: "sawtooth", frequency: between(95, 230) }), volume = new GainNode(c, { gain: 0 });
    const low = new BiquadFilterNode(c, { type: "bandpass", Q: 5 }), high = new BiquadFilterNode(c, { type: "bandpass", Q: 7 });
    voice.connect(low).connect(volume); voice.connect(high).connect(volume); volume.connect(out);
    for (let t = between(0, 1); t < SECONDS;) {
      const length = between(0.09, 0.24);
      voice.frequency.setTargetAtTime(between(95, 230), t, 0.15);
      low.frequency.setValueAtTime(between(320, 800), t);
      high.frequency.setValueAtTime(between(900, 2300), t);
      volume.gain.setTargetAtTime(between(0.4, 1), t, 0.02);
      volume.gain.setTargetAtTime(0, t + length * 0.7, 0.03);
      t += length + (Math.random() < 0.12 ? between(0.4, 1.6) : 0);
    }
    voice.start();
  }
}

const MAKERS = {
  cafe(c) {
    chatter(c, level(c, 0.24), 9);
    const cups = level(c, 0.16);
    for (let t = between(0.3, 1.5); t < SECONDS - 1; t += between(0.7, 2.6)) for (const f of [2100, 2900]) ping(c, cups, { frequency: f * between(0.9, 1.15), at: t, length: between(0.06, 0.2), gain: between(0.3, 1) });
  },
  street(c) {
    const road = level(c, 0.55), low = new BiquadFilterNode(c, { type: "lowpass", frequency: 700 }), swell = new GainNode(c, { gain: 0.35 });
    hiss(c).connect(low).connect(swell).connect(road);
    for (let t = 1; t < SECONDS - 3; t += between(2, 4)) { swell.gain.setTargetAtTime(between(0.7, 1), t, 0.5); swell.gain.setTargetAtTime(0.35, t + 1.3, 0.6); }
    const horn = level(c, 0.07);
    for (const t of [between(3, 5), between(9, 11)]) for (const f of [415, 522]) ping(c, horn, { type: "square", frequency: f, at: t, length: 0.7, gain: 1 });
  },
  office(c) {
    chatter(c, level(c, 0.23), 6);
    const keys = level(c, 0.24);
    for (let t = 0.2; t < SECONDS - 0.5; t += Math.random() < 0.1 ? between(0.5, 1.5) : between(0.07, 0.2)) ping(c, keys, { type: "triangle", frequency: between(1500, 3000), at: t, length: 0.025, gain: between(0.3, 1) });
    const phone = level(c, 0.06);
    for (const start of [4, 6.5]) for (let i = 0; i < 12; i++) ping(c, phone, { frequency: i % 2 ? 1350 : 1100, at: start + i * 0.07, length: 0.09, gain: 1 });
  },
  line(c) {
    hiss(c).connect(level(c, 0.045));
    const crackle = level(c, 0.34);
    for (let t = 0.1; t < SECONDS - 0.2; t += Math.random() < 0.25 ? between(0.5, 1.8) : between(0.02, 0.12)) ping(c, crackle, { type: "square", frequency: between(300, 1200), at: t, length: 0.012, gain: between(0.2, 1) });
  },
};

export async function render(kind, sampleRate = 24000) {
  const c = new OfflineAudioContext(1, SECONDS * sampleRate, sampleRate);
  MAKERS[kind](c);
  return c.startRendering();
}

/** 雑音を流し始める。line は相手の声の音量で、電波が悪いときはときどき途切れさせる。止める関数を返す。 */
export function play(context, buffer, kind, line) {
  const source = new AudioBufferSourceNode(context, { buffer, loop: true });
  source.connect(new BiquadFilterNode(context, { type: "highpass", frequency: 280 }))
    .connect(new BiquadFilterNode(context, { type: "lowpass", frequency: 3600 })).connect(context.destination);
  source.start();
  let timer;
  const drop = () => {
    const now = context.currentTime, length = between(0.08, 0.32);
    line.gain.setTargetAtTime(0.03, now, 0.005);
    line.gain.setTargetAtTime(1, now + length, 0.01);
    timer = setTimeout(drop, between(1200, 4200));
  };
  if (kind === "line") timer = setTimeout(drop, 1500);
  return () => { clearTimeout(timer); source.stop(); };
}
