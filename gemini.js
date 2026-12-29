// 文章の AI に頼み、決まった形（JSON）の返事をもらう。
// 返事は届いた分から受け取る。時間切れは「全部で何秒」ではなく「届かなくなって何秒」で決めるので、長い返事でも途中で切らない。
const MODELS = [
  { id: "gemini-helium", usesSchema: true, canSkipThinking: true },
  { id: "gemini-3.8-flash", usesSchema: true },
  { id: "gemini-3.5-flash-lite", usesSchema: false, canSkipThinking: true },
];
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

async function ask(model, key, { system, text, schema, read }, signal, isFast) {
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
        generationConfig: { responseMimeType: "application/json", thinkingConfig: { thinkingLevel: isFast && model.canSkipThinking ? "MINIMAL" : "LOW" }, ...(model.usesSchema && { responseJsonSchema: schema }) },
      }),
    });
    if (!response.ok) {
      const detail = await response.json().then(d => d.error.message, () => "");
      throw Object.assign(new Error(response.status === 429 ? "無料枠の上限に達したようです" : response.status === 503 ? "混み合っています" : `エラー ${response.status} ${detail.slice(0, 160)}`), { isKnown: true });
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
    if (!answer) throw new Error(`${model.id}：${error.isKnown ? error.message : stop.signal.aborted ? "時間内に返事がありませんでした" : "通信できませんでした"}`);
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", quit);
  }
  try { return read(parse(answer)); } catch { throw new Error(`${model.id}：返事を読み取れませんでした${ending && ending !== "STOP" ? `（${ending}）` : ""}`); }
}

/**
 * 1つ目の AI が wait ミリ秒たっても答えないか失敗したら、次の AI にも頼む。最初に届いた返事を使う。
 * isFast にすると、考える時間を最小にし、2つ目には一番軽い AI を使う。
 * read(raw) は返事を確かめて使う形にする。使えない返事なら例外を投げる。
 */
export async function request(key, question, { wait = 12000, limit = 90000, isFast = false } = {}) {
  const models = isFast ? [MODELS[0], MODELS[2], MODELS[1]] : MODELS;
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), limit), failures = [];
  let step;
  try {
    return await new Promise((resolve, reject) => {
      let next = 0;
      const start = () => {
        clearTimeout(step);
        if (next >= models.length) return;
        const model = models[next++];
        if (next < models.length) step = setTimeout(start, wait);
        ask(model, key, question, stop.signal, isFast).then(resolve, error => {
          failures.push(error.message);
          if (failures.length === models.length) reject(error); else start();
        });
      };
      start();
    });
  } catch { throw new Error(failures.join(" / ")); }
  finally { clearTimeout(timer); clearTimeout(step); stop.abort(); }
}
