// 文章の AI に頼み、決まった形（JSON）の返事をもらう。
// 返事は届いた分から受け取る。時間切れは「全部で何秒」ではなく「届かなくなって何秒」で決めるので、長い返事でも途中で切らない。
const MODELS = [
  { id: "gemini-helium", usesSchema: true },
  { id: "gemini-3.8-flash", usesSchema: true },
  { id: "gemini-3.5-flash-lite", usesSchema: false },
  { id: "gemini-3.1-flash-lite", usesSchema: false },
];
const RETRIES = [1500, 4000, 8000];   // 混雑（503）で断られたとき、同じ AI にもう一度頼むまでの間（ミリ秒）
const FIRST = 60000, NEXT = 25000;   // 最初の文字まで・次の文字まで待つ長さ（ミリ秒）

/** 届いた文字から JSON を取り出す。途中で切れていたら、そろっている所までを使う。 */
export function parse(answer) {
  const text = answer.slice(Math.max(0, answer.search(/[{[]/)));
  const open = [];
  let inText = false, isEscaped = false, cut = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (isEscaped) isEscaped = false;
    else if (inText) { if (c === "\\") isEscaped = true; else if (c === '"') inText = false; }
    else if (c === '"') inText = true;
    else if (c === "{" || c === "[") open.push(c === "{" ? "}" : "]");
    else if (c === "}" || c === "]") {
      open.pop();
      if (!open.length) return JSON.parse(text.slice(0, i + 1));
      cut = text.slice(0, i + 1) + open.toReversed().join("");
    }
  }
  if (!cut) throw new Error();
  return JSON.parse(cut);
}

async function ask(model, key, { system, text, schema, read }, signal) {
  const stop = new AbortController(), quit = () => stop.abort();
  signal.addEventListener("abort", quit);
  let timer = setTimeout(quit, FIRST), answer = "", ending = "";
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model.id}:streamGenerateContent?alt=sse`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      signal: stop.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text }] }],
        generationConfig: { responseMimeType: "application/json", thinkingConfig: { thinkingLevel: "LOW" }, ...(model.usesSchema && { responseJsonSchema: schema }) },
      }),
    });
    if (!response.ok) {
      const detail = await response.json().then(d => d.error.message, () => "");
      throw Object.assign(new Error(response.status === 429 ? "無料枠の上限に達したようです" : response.status === 503 ? "混み合っています" : `エラー ${response.status} ${detail.slice(0, 160)}`), { isKnown: true, isBusy: response.status === 503 });
    }
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let rest = "";
    const take = line => {
      if (!line.startsWith("data:")) return;
      const candidate = JSON.parse(line.slice(5)).candidates?.[0];
      ending = candidate?.finishReason ?? ending;
      answer += (candidate?.content?.parts ?? []).filter(p => !p.thought).map(p => p.text ?? "").join("");
    };
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      clearTimeout(timer);
      timer = setTimeout(quit, NEXT);
      const lines = (rest + value).split(/\r?\n/);
      rest = lines.pop();
      lines.forEach(take);
    }
    take(rest);
  } catch (error) {
    // 途中まで届いていれば、下で使える所を探す。
    if (!answer) throw Object.assign(new Error(`${model.id}：${error.isKnown ? error.message : stop.signal.aborted ? "時間内に返事がありませんでした" : "通信できませんでした"}`), { isBusy: !!error.isBusy });
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", quit);
  }
  try { return read(parse(answer)); } catch { throw new Error(`${model.id}：返事を読み取れませんでした${ending && ending !== "STOP" ? `（${ending}）` : ""}`); }
}

/**
 * 1つ目の AI が wait ミリ秒たっても答えないか失敗したら、次の AI にも頼む。最初に届いた返事を使う。
 * read(raw) は返事を確かめて使う形にする。使えない返事なら例外を投げる。
 */
export async function request(key, question, { wait = 12000, limit = 90000 } = {}) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), limit), failures = [];
  let step;
  try {
    return await new Promise((resolve, reject) => {
      let next = 0;
      const start = () => {
        clearTimeout(step);
        if (next >= MODELS.length) return;
        const model = MODELS[next++];
        if (next < MODELS.length) step = setTimeout(start, wait);
        ask(model, key, question, stop.signal).then(resolve, error => {
          failures.push(error.message);
          if (failures.length === MODELS.length) reject(error); else start();
        });
      };
      start();
    });
  } catch { throw new Error(failures.join(" / ")); }
  finally { clearTimeout(timer); clearTimeout(step); stop.abort(); }
}

/** 混雑（503）で断られたら、少し待って同じ AI に頼み直す。上限（429）などは、頼み直しても無駄なので、すぐにあきらめる。 */
async function askAgain(model, key, question, signal, onBusy) {
  for (let tries = 0; ; tries++) {
    try { return await ask(model, key, question, signal); }
    catch (error) {
      if (!error.isBusy || tries >= RETRIES.length || signal.aborted) throw error;
      onBusy();
      await new Promise(done => {
        const timer = setTimeout(done, RETRIES[tries] * (0.8 + Math.random() * 0.4));   // 同時に頼んだ4つが、また重ならないようにずらす
        signal.addEventListener("abort", () => { clearTimeout(timer); done(); }, { once: true });
      });
      if (signal.aborted) throw error;
    }
  }
}

/**
 * 急ぐときの頼み方。混雑で断られることが多いので、くわしい AI と軽い AI に最初から同時に頼む。
 * patience ミリ秒まではくわしいほうを待ち、過ぎるか断られたら、先に届いている軽いほうを使う。
 * どれかが断られるか、backup ミリ秒たっても何も届かないときは、控えの AI にも1つずつ頼む。断られた AI には、間をあけて頼み直す。
 * 考える時間を "MINIMAL" にすると、途中で壊れた返事が来る（2026年12月に実測）ので、"LOW" のままにする。
 * 返すもの: { value, model }
 */
export async function requestFast(key, question, { patience = 4000, backup = 8000, limit = 60000 } = {}) {
  const [helium, best, light, lighter] = MODELS, spares = [lighter, helium], stop = new AbortController(), failures = [];
  const timers = [setTimeout(() => stop.abort(), limit)];
  try {
    return await new Promise((resolve, reject) => {
      let held = null, isWaiting = true;
      const settle = () => { isWaiting = false; if (held) resolve(held); };
      const startSpare = () => { if (!held && spares.length && !stop.signal.aborted) start(spares.shift()); };
      const start = model => {
        let isRefused = false;
        const refuse = () => { if (isRefused) return; isRefused = true; startSpare(); if (model === best) settle(); };
        askAgain(model, key, question, stop.signal, refuse).then(value => {
          held ??= { value, model: model.id };
          if (model === best) resolve({ value, model: model.id }); else if (!isWaiting) resolve(held);
        }, error => {
          failures.push(error.message);
          refuse();
          if (failures.length === MODELS.length - spares.length) reject(error);
        });
      };
      start(best);
      start(light);
      timers.push(setTimeout(settle, patience), setTimeout(startSpare, backup), setTimeout(startSpare, backup * 2));
    });
  } catch { throw new Error(failures.join(" / ")); }
  finally { timers.forEach(clearTimeout); stop.abort(); }
}
