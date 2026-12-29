// Gemini Live との音声のやり取り。
const MODEL = "gemini-live-1";
const ENDPOINT = "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";

function toBase64(buffer) {
  let text = "";
  for (const b of new Uint8Array(buffer)) text += String.fromCharCode(b);
  return btoa(text);
}
function toSamples(base64) {
  const raw = atob(base64), bytes = new Uint8Array(raw.length & ~1);
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
  return Float32Array.from(new Int16Array(bytes.buffer), v => v / 32768);
}

export function explain(code, reason) {
  if (/api.?key|credential|permission|unauth/i.test(reason)) return "APIキーを確認できませんでした。キーが正しいか、もう一度確かめてください。";
  if (/quota|exhaust|rate.?limit|too many/i.test(reason)) return "無料枠の上限に達したようです。1日の上限なら、日本時間の夕方ごろに戻ります。";
  return `Gemini との接続が切れました（${code}${reason ? "：" + reason : ""}）。`;
}

/** 相手の声。電話では高い音と低い音を削り、会議ではほぼそのまま流す。 */
export class Voice {
  /** lead は、話し始めにためておく秒数。長いほど、届くのが遅れても途切れにくい。 */
  constructor(context, [low, high], lead = 0.06) {
    this.context = context;
    this.lead = lead;
    this.end = 0;
    this.playing = new Set();
    this.input = new BiquadFilterNode(context, { type: "highpass", frequency: low });
    this.meter = new AnalyserNode(context, { fftSize: 512 });
    this.wave = new Float32Array(512);
    this.line = new GainNode(context);   // 電波が悪いときに、ここで声を途切れさせる
    this.input.connect(new BiquadFilterNode(context, { type: "lowpass", frequency: high })).connect(this.line).connect(this.meter).connect(context.destination);
  }
  get busy() { return this.end > this.context.currentTime; }
  get level() {
    this.meter.getFloatTimeDomainData(this.wave);
    return Math.min(1, Math.sqrt(this.wave.reduce((sum, v) => sum + v * v, 0) / this.wave.length) * 6);
  }
  add(base64, rate) {
    const samples = toSamples(base64);
    if (!samples.length) return;
    const buffer = this.context.createBuffer(1, samples.length, rate);
    buffer.copyToChannel(samples, 0);
    this.play(buffer);
  }
  play(buffer) {
    const source = new AudioBufferSourceNode(this.context, { buffer });
    source.connect(this.input);
    const now = this.context.currentTime, late = now - this.end;
    if (this.end && late > 0 && late < 0.5) this.lead = Math.min(0.5, this.lead * 1.5);   // 話の途中で足りなくなったら、次からは多めにためる
    const at = late > 0 ? now + this.lead : this.end;
    source.start(at);
    this.end = at + buffer.duration;
    this.playing.add(source);
    source.onended = () => this.playing.delete(source);
  }
  /** 止まった音の出口から、まだ流し終えていない声を引き継ぐ。 */
  take(other) { for (const { buffer } of other.playing) this.play(buffer); }
  stop() {
    for (const source of this.playing) source.stop();
    this.playing.clear();
    this.end = 0;
  }
}

/** on: { ready(), audio(data, rate), interrupted(), closed(message) } */
export class Live {
  constructor(key, call, on) {
    this.on = on;
    this.turns = [];
    this.current = null;
    this.isClosed = false;
    this.socket = new WebSocket(`${ENDPOINT}?key=${encodeURIComponent(key)}`);
    this.socket.onopen = () => this.send({ setup: {
      model: `models/${MODEL}`,
      generationConfig: {
        responseModalities: ["AUDIO"],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: call.caller.voice } }, languageCode: call.caller.language },
      },
      systemInstruction: { parts: [{ text: call.instruction }] },
      realtimeInputConfig: { automaticActivityDetection: { prefixPaddingMs: 200, silenceDurationMs: 600 } },
      inputAudioTranscription: { customVocabulary: [call.scenario.company ?? "Aoba Training", call.caller.name, call.caller.company].filter(Boolean) },
      outputAudioTranscription: {},
    } });
    // 届いた順に処理する（Blob の読み取りで順番が入れ替わらないように）。
    let queue = Promise.resolve();
    this.socket.onmessage = event => {
      queue = queue.then(async () => {
        this.receive(JSON.parse(typeof event.data === "string" ? event.data : await event.data.text()));
      }).catch(error => console.error(error));
    };
    this.socket.onclose = event => {
      if (this.isClosed) return;
      this.isClosed = true;
      this.on.closed(explain(event.code, event.reason));
    };
  }

  send(message) { if (this.socket.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message)); }
  sendAudio(pcm) { this.send({ realtimeInput: { audio: { data: toBase64(pcm), mimeType: "audio/pcm;rate=16000" } } }); }
  /** 相手役にだけ伝える状況（沈黙など）。 */
  direct(text) { this.send({ realtimeInput: { text: `[${text}]` } }); }
  finishSpeaking() { this.send({ realtimeInput: { audioStreamEnd: true } }); }
  close() { this.isClosed = true; this.socket.close(1000); }

  turn() {
    if (!this.current || this.current.done) this.turns.push(this.current = { user: "", partner: "", cut: false, done: false });
    return this.current;
  }
  receive(message) {
    if (message.setupComplete) this.on.ready();
    const content = message.serverContent;
    if (!content) return;
    if (content.interrupted) {
      if (this.current?.partner) this.current.cut = this.current.done = true;
      this.on.interrupted();
    }
    // 自分の発言の文字は、相手が話し始めた後に届くことがある。同じやり取りの中なら自分の側に足す。
    if (content.inputTranscription?.text) this.turn().user += content.inputTranscription.text;
    if (content.outputTranscription?.text) this.turn().partner += content.outputTranscription.text;
    for (const part of content.modelTurn?.parts ?? []) {
      const sound = part.inlineData;
      if (sound?.data) this.on.audio(sound.data, Number(/rate=(\d+)/.exec(sound.mimeType)?.[1]) || 24000);
    }
    if (content.turnComplete && this.current?.partner) this.current.done = true;
  }
}
