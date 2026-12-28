// お手本の声。Gemini の自然な読み上げを使い、できた分から流す。一度作った声はこのブラウザに残して、次からすぐに流す。
// 使えないとき（キーがない、無料枠の上限など）だけ、パソコンに入っている声で読む。
const MODELS = ["gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts"];   // 上限はモデルごとなので、だめなら次へ
const SPEAKER = "Sulafat", STYLE = "warm, natural and clear, like a friendly colleague in a business conversation";
const STORE = "voices.v1", KEEP = 200, LIMIT = 20000;
const spot = text => `/voice/${SPEAKER}/${encodeURIComponent(text)}`;
let context = null, playing = null, turn = 0;

async function saved(text) {
  try { return await (await (await caches.open(STORE)).match(spot(text)))?.arrayBuffer(); } catch { return null; }
}
async function save(text, sound) {
  try {
    const store = await caches.open(STORE), old = await store.keys();
    await store.put(spot(text), new Response(sound));
    for (const request of old.slice(0, Math.max(0, old.length + 1 - KEEP))) await store.delete(request);
  } catch { /* 残せなくても、今回は流せる */ }
}

// ---- 声を作る ----
const RATE = 24000, REST = 600000;
const jobs = new Map();      // 作っている途中の声。先に用意しているものを、押したときにそのまま使う
const blocked = new Map();   // 上限に達したモデルと、また試す時刻

function samplesOf(base64, job) {
  let raw = atob(base64);
  if (raw.startsWith("RIFF")) raw = raw.slice(44);
  raw = job.rest + raw;   // 1つの音の途中で区切られて届くことがある
  job.rest = raw.length % 2 ? raw.at(-1) : "";
  const bytes = Uint8Array.from(raw.slice(0, raw.length - raw.length % 2), c => c.charCodeAt(0));
  return new Int16Array(bytes.buffer);
}
const soundsIn = event => [event.delta, ...(event.steps ?? event.interaction?.steps ?? []).flatMap(s => s.content ?? [])].filter(c => typeof c?.data === "string" && c.data && c.type !== "text").map(c => c.data);

/** 1つのモデルに頼む。isStream なら、できた分から job に足していく。 */
async function make(model, text, key, job, isStream) {
  const stop = new AbortController();
  let timer = setTimeout(() => stop.abort(), LIMIT);
  const add = event => {
    if (event.event_type === "error" || event.error) throw Object.assign(new Error(), { status: Number(event.error?.code) || undefined });
    // 最後のまとめに全体の音がもう一度入っていても、二重に足さない。
    if (!event.delta && job.chunks.length) return;
    for (const data of soundsIn(event)) { job.chunks.push(samplesOf(data, job)); job.tell(); }
  };
  try {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key }, signal: stop.signal,
      body: JSON.stringify({ model, store: false,
        input: [{ type: "user_input", content: [{ type: "text", text, annotations: [{ type: "speech_metadata", style: STYLE }] }] }],
        response_format: { type: "audio" }, generation_config: { speech_config: [{ voice: SPEAKER }] }, ...(isStream && { stream: true }) }),
    });
    if (!response.ok) throw Object.assign(new Error(), { status: response.status });
    if (!isStream) { add(await response.json()); return; }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    const take = line => {
      const json = line.replace(/^data:\s*/, "").trim();
      if (json.startsWith("{")) add(JSON.parse(json));
    };
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      clearTimeout(timer);
      timer = setTimeout(() => stop.abort(), LIMIT);
      const lines = (rest + value).split(/\r?\n/);
      rest = lines.pop();
      lines.forEach(take);
    }
    take(rest);
  } finally { clearTimeout(timer); }
}

function wav(chunks) {
  const size = chunks.reduce((n, c) => n + c.length, 0), sound = new Int16Array(22 + size), view = new DataView(sound.buffer);
  [..."RIFF"].forEach((c, i) => view.setUint8(i, c.charCodeAt(0)));
  view.setUint32(4, 36 + size * 2, true);
  [..."WAVEfmt "].forEach((c, i) => view.setUint8(8 + i, c.charCodeAt(0)));
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, RATE, true); view.setUint32(28, RATE * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
  [..."data"].forEach((c, i) => view.setUint8(36 + i, c.charCodeAt(0)));
  view.setUint32(40, size * 2, true);
  let at = 22;
  for (const c of chunks) { sound.set(c, at); at += c.length; }
  return sound.buffer;
}

/** 声を作り始める。同じ文を作っている途中なら、それを返す。 */
function create(text, key) {
  if (jobs.has(text)) return jobs.get(text);
  const waiting = new Set(), job = { chunks: [], rest: "", isOver: false, error: null, tell() { for (const go of waiting) go(); waiting.clear(); }, next: () => new Promise(go => waiting.add(go)) };
  jobs.set(text, job);
  (async () => {
    let status;
    const models = MODELS.filter(m => !(blocked.get(m) > Date.now()));
    if (!models.length) status = 429;
    search: for (const model of models) for (const isStream of [true, false]) {
      try { await make(model, text, key, job, isStream); } catch (error) {
        status = error.status;
        if (status === 429) blocked.set(model, Date.now() + REST);
        if (job.chunks.length) { job.isBroken = true; break search; }   // 途中まで流したものを、最初からやり直さない
        if (status) continue search;
      }
      if (job.chunks.length) break search;
    }
    if (!job.chunks.length) job.error = new Error(status === 429 ? "自然な声が無料枠の上限に達したので、パソコンの声で読んでいます。" : `自然な声を作れなかったので、パソコンの声で読んでいます${status ? `（エラー ${status}）` : ""}。`);
    else if (!job.isBroken) await save(text, wav(job.chunks));
    job.isOver = true;
    jobs.delete(text);
    job.tell();
  })();
  return job;
}

/** 次に聞きそうな文の声を、先に1つずつ用意する。 */
let order = 0;
export async function prepare(texts, key) {
  const mine = ++order;
  if (!key) return;
  for (const text of texts) {
    if (mine !== order || MODELS.every(m => blocked.get(m) > Date.now())) return;
    if (await saved(text)) continue;
    if (mine !== order) return;
    const job = create(text, key);
    while (!job.isOver) await job.next();
    if (job.error) return;
  }
}

function computerVoice(text, over) {
  if (!("speechSynthesis" in window)) { over(); return; }
  const voices = speechSynthesis.getVoices().filter(v => /^en[-_]/i.test(v.lang) && v.localService);
  const speech = new SpeechSynthesisUtterance(text), voice = voices.find(v => /premium|enhanced|プレミアム|拡張/i.test(v.name)) ?? voices.find(v => /^Samantha/.test(v.name)) ?? voices[0];
  if (voice) speech.voice = voice;
  Object.assign(speech, { lang: voice?.lang ?? "en-US", rate: 0.95, onend: over, onerror: over });
  speechSynthesis.speak(speech);
}

/** お手本を読む。on: { playing(), over(), note(自然な声を使えなかった理由) } */
export async function say(text, key, on) {
  stopSaying();
  const mine = ++turn, isMine = () => mine === turn, sources = [];
  context ??= new AudioContext();
  context.resume();   // 押した瞬間に音の準備をしないと、止められるブラウザがある
  playing = { over: on.over, sources };
  let end = 0;
  const add = buffer => {
    const source = new AudioBufferSourceNode(context, { buffer });
    source.connect(context.destination);
    const at = Math.max(end, context.currentTime + 0.03);
    source.start(at);
    end = at + buffer.duration;
    if (!sources.length) on.playing();
    sources.push(source);
  };
  /** 最後の音が終わったら、ボタンを元に戻す。 */
  const finish = () => {
    const left = end - context.currentTime;
    if (left <= 0) stopSaying(); else sources.at(-1).onended = () => { if (isMine()) stopSaying(); };
  };
  try {
    const kept = await saved(text);
    if (!isMine()) return;
    if (kept) {
      const buffer = await context.decodeAudioData(kept);
      if (isMine()) { add(buffer); finish(); }
      return;
    }
    if (!key) throw new Error("APIキーを入れると、自然な声で聞けます。");
    const job = create(text, key);
    for (let i = 0; ;) {
      // 届いた分をつなげて流す。
      const fresh = job.chunks.slice(i), size = fresh.reduce((n, c) => n + c.length, 0);
      if (size && (i || job.isOver || size > RATE * 0.12)) {
        const buffer = context.createBuffer(1, size, RATE), wave = buffer.getChannelData(0);
        let at = 0;
        for (const c of fresh) for (const v of c) wave[at++] = v / 32768;
        i = job.chunks.length;
        add(buffer);
      }
      if (job.isOver && i >= job.chunks.length) break;
      if (!job.isOver) await job.next();
      if (!isMine()) return;
    }
    if (job.error) throw job.error;
    finish();
  } catch (error) {
    if (!isMine()) return;
    on.note(error.name === "Error" && error.message ? error.message : "自然な声を流せなかったので、パソコンの声で読んでいます。");
    on.playing();
    computerVoice(text, () => { if (isMine()) stopSaying(); });
  }
}
export function stopSaying() {
  turn++;
  const old = playing;
  playing = null;
  for (const source of old?.sources ?? []) { source.onended = null; source.stop(); }
  if ("speechSynthesis" in window) speechSynthesis.cancel();
  old?.over();
}
