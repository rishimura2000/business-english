// 間違い・改善できるところ・直した部分に、色と下線を付ける。

export function el(tag, text, className) {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (className) e.className = className;
  return e;
}

/** 単語と、文の中での位置。 */
function words(text) {
  return [...text.matchAll(/[a-z0-9]+(?:['\u2019][a-z]+)*/gi)].map(m => ({ word: m[0].toLowerCase().replace(/\u2019/g, "'"), from: m.index, to: m.index + m[0].length }));
}

/** ranges: [{ from, to, className }]。重なったら先のものを使う。 */
function paint(text, ranges) {
  const out = document.createDocumentFragment();
  let at = 0;
  for (const r of ranges.toSorted((a, b) => a.from - b.from)) {
    if (r.from < at) continue;
    out.append(text.slice(at, r.from), el("mark", text.slice(r.from, r.to), r.className));
    at = r.to;
  }
  out.append(text.slice(at));
  return out;
}

/** 句読点や大文字の違いは気にせずに、quote の場所を探す。 */
function find(text, quote) {
  const all = words(text), part = words(quote);
  if (!part.length) return null;
  const at = all.findIndex((_, i) => part.every((p, j) => all[i + j]?.word === p.word));
  return at < 0 ? null : { from: all[at].from, to: all[at + part.length - 1].to };
}

const styleOf = remark => remark.type === "mistake" ? "bad" : "could";

/** 発言の中の、指摘のあったところ。間違いを優先する。 */
export function markSpeech(text, remarks) {
  const found = remarks.map(r => ({ ...find(text, r.said), className: styleOf(r) })).filter(r => r.to);
  const bad = found.filter(r => r.className === "bad");
  const clear = found.filter(r => r.className === "could" && !bad.some(b => b.from < r.to && r.from < b.to));
  return paint(text, [...bad, ...clear]);
}

/** a と b を単語で比べ、それぞれにしかない部分を返す。続いた単語は1つにまとめる。 */
function differences(a, b) {
  const x = words(a), y = words(b);
  const same = Array.from({ length: x.length + 1 }, () => new Array(y.length + 1).fill(0));
  for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) {
    same[i][j] = x[i].word === y[j].word ? same[i + 1][j + 1] + 1 : Math.max(same[i + 1][j], same[i][j + 1]);
  }
  const onlyX = [], onlyY = [];
  let i = 0, j = 0;
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i].word === y[j].word) { i++; j++; }
    else if (j >= y.length || (i < x.length && same[i + 1][j] >= same[i][j + 1])) onlyX.push(i++);
    else onlyY.push(j++);
  }
  const join = (list, all) => list.reduce((out, n, k) => {
    if (k && list[k - 1] === n - 1) out.at(-1).to = all[n].to; else out.push({ from: all[n].from, to: all[n].to });
    return out;
  }, []);
  return [join(onlyX, x), join(onlyY, y)];
}

/** 言ったことの、直すべき部分に色を付ける。part があるときは、そこだけにする。 */
export function markSaid(remark) {
  const className = styleOf(remark), exact = remark.part && find(remark.said, remark.part);
  const ranges = exact ? [exact] : differences(remark.said, remark.better)[0];
  // 足りない単語があるだけのときは、文全体を示す。
  return paint(remark.said, (ranges.length ? ranges : [{ from: 0, to: remark.said.length }]).map(r => ({ ...r, className })));
}
/** 言い方の例の、変わった部分に色を付ける。 */
export function markBetter(remark) {
  return paint(remark.better, remark.part ? [] : differences(remark.said, remark.better)[1].map(r => ({ ...r, className: "good" })));
}
/** 短縮形をほどいて、比べやすくする。 */
const full = text => text.toLowerCase().replace(/\u2019/g, "'").replace(/won't/g, "will not").replace(/can't/g, "can not").replace(/cannot/g, "can not")
  .replace(/n't\b/g, " not").replace(/'m\b/g, " am").replace(/'re\b/g, " are").replace(/'ll\b/g, " will").replace(/'ve\b/g, " have").replace(/'d\b/g, " would").replace(/\b(it|that|he|she|what)'s\b/g, "$1 is");
/**
 * 色の付いた大事な言葉を、発言の中で言えたかどうか。順番どおりに出てくれば合格にする。
 * 間に please などが2語まで入ってもよい。5語以上なら、1語の抜けや違いは許す（音声認識の聞き間違いもあるため）。
 */
export function hasSaid(speech, cores) {
  const all = words(full(speech)).map(w => w.word);
  return cores.every(core => {
    const need = words(full(core)).map(w => w.word), size = need.length + 2, enough = need.length >= 5 ? need.length - 1 : need.length;
    return all.some((_, from) => {
      const part = all.slice(from, from + size);
      let row = new Array(part.length + 1).fill(0);   // 順番どおりに出てきた語の数
      for (const word of need) {
        const next = [0];
        for (let j = 1; j <= part.length; j++) next[j] = Math.max(row[j], next[j - 1], word === part[j - 1] ? row[j - 1] + 1 : 0);
        row = next;
      }
      return row.at(-1) >= enough;
    });
  });
}

/** 復習で書いた文と例を比べ、例のうち書けていないところに色を付ける。 */
export function markMissing(written, better) {
  const missing = differences(written, better)[1];
  const a = full(written), b = full(better), size = words(b).length;
  const wrong = differences(a, b).map((list, i) => list.reduce((n, r) => n + words([a, b][i].slice(r.from, r.to)).length, 0));
  return { text: paint(better, missing.map(r => ({ ...r, className: "good" }))), near: 1 - Math.max(...wrong) / size, missed: wrong[1] };
}

/** 指摘1つぶんの表示。言ったこと → 直した文。理由は開いたときだけ出す。 */
export function remarkItem(remark, kindTitle) {
  const item = el("div", "", "item"), said = el("p", "", "said"), better = el("p", "", "better"), why = el("details");
  said.append(el("span", "あなた：", "unseen"), markSaid(remark));
  better.append(el("span", "言い方の例：", "unseen"), markBetter(remark));
  why.append(el("summary", "なぜ？"), el("p", remark.why));
  item.append(el("p", `${remark.type === "mistake" ? "✕" : "△"} ${kindTitle}`, `tag ${styleOf(remark)}`), said, better, why);
  return item;
}
/** { } で囲んだ大事な部分に色を付ける。 */
export function markCore(phrase) {
  const out = document.createDocumentFragment();
  for (const piece of phrase.split(/(\{[^}]*\})/)) out.append(piece.startsWith("{") ? el("em", piece.slice(1, -1)) : piece);
  return out;
}
