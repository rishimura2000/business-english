// 練習の記録と、そこから決まる経験値・レベル・復習・サマリー。記録はこのブラウザの中にだけ残る。
//
// 記録1件: { id, kind: "call" か "meeting", scenario, at, seconds, said: [自分の発言], score, parts: { goal, grammar, fluency, polite, word, accuracy }, remarks: [{ type, kind, said, better, why, part }] }
import { load, store } from "./store.js";

export const CLEAR = 70;      // この達成度でクリア
const FIRST_CLEAR = 50;       // 初めてクリアしたときのおまけ
const MASTERED = 2;           // 「覚えた」の印。前の版では、2回言えたら覚えたことにしていた
export const REVIEW_POINTS = 10;     // 1つ覚えるごとの経験値
const RECENT = 10;            // よくある間違いは、最近のこの回数から出す

const records = load("records", []);
const reviews = load("reviews", {});   // 指摘ごとの、言えた回数
const days = load("days", {});         // 日付ごとの、復習した枚数
const quick = load("quick", {});       // 1分練習を終えた日
const dayOf = at => new Date(at).toLocaleDateString("sv");
export const all = () => records;

/** 記録を足す。同じ id の記録があれば置き換える。 */
export function save(record) {
  const at = records.findIndex(r => r.id === record.id);
  if (at < 0) records.push(record); else records[at] = record;
  store("records", records);
}

// ---- レベル ----
/** 経験値は達成度と同じ。初めてクリアした練習には、おまけが付く。 */
function gains() {
  const cleared = new Set();
  return records.map(r => {
    const isFirst = !/^(m-)?free$/.test(r.scenario) && r.score >= CLEAR && !cleared.has(r.scenario);
    if (isFirst) cleared.add(r.scenario);
    return { id: r.id, points: r.score + (isFirst ? FIRST_CLEAR : 0), isFirst };
  });
}
/** レベル1から2までは100。上がるごとに、次までに要る経験値が10ずつ増える。レベル10まで約16回、50まで約210回の練習。 */
export function standing(total) {
  let level = 1, into = total;
  const needed = () => 100 + 10 * (level - 1);
  while (into >= needed()) { into -= needed(); level++; }
  return { level, into, needed: needed() };
}
/** そのレベルまでの道のりの、何 % まで来たか。 */
export function progressTo(level) {
  let needed = 0;
  for (let i = 1; i < level; i++) needed += 100 + 10 * (i - 1);
  return needed ? Math.min(100, total() / needed * 100) : 100;
}
/** 称号。[そのレベルから, 名前] */
export const RANKS = [[1, "ビジネス英語デビュー"], [5, "見習い"], [10, "駆け出しルーキー"], [15, "期待の若手"], [20, "頼れる担当者"], [30, "交渉人"], [40, "チームのエース"], [50, "プロフェッショナル"], [65, "グローバルリーダー"], [80, "トップネゴシエーター"], [100, "レジェンド"]];
export function rankOf(level) {
  const at = RANKS.findLastIndex(([from]) => level >= from);
  return { index: at, title: RANKS[at][1], next: RANKS[at + 1] && { level: RANKS[at + 1][0], title: RANKS[at + 1][1] } };
}
const total = () => gains().reduce((sum, g) => sum + g.points, 0) + Object.values(reviews).filter(n => n >= MASTERED).length * REVIEW_POINTS + Object.keys(quick).length * REVIEW_POINTS;
export const now = () => standing(total());
export const best = scenario => records.filter(r => r.scenario === scenario).reduce((top, r) => Math.max(top, r.score), -1);

/** ある練習で増えた分。 */
export function earned(id) {
  const mine = gains().find(g => g.id === id), after = now();
  return { points: mine.points, isFirstClear: mine.isFirst, after, ...(before => ({ isLevelUp: after.level > before.level, isRankUp: rankOf(after.level).title !== rankOf(before.level).title }))(standing(total() - mine.points)) };
}

// ---- 復習 ----
const keyOf = r => `${r.said}|${r.better}`.toLowerCase();

/** まだ覚えていない指摘。間違いを先に、新しいものから。同じ指摘は1つにまとめる。 */
export function toReview() {
  const seen = new Map();
  for (const remark of records.toReversed().flatMap(r => r.remarks)) {
    const key = keyOf(remark);
    if (!seen.has(key) && (reviews[key] ?? 0) < MASTERED) seen.set(key, { ...remark, right: reviews[key] ?? 0 });
  }
  return [...seen.values()].sort((a, b) => (a.type === "mistake" ? 0 : 1) - (b.type === "mistake" ? 0 : 1));
}
export const masteredCount = () => Object.values(reviews).filter(n => n >= MASTERED).length;

/** 「覚えた」を選んだら、復習から外す。 */
export function answer(remark, isRight) {
  const key = keyOf(remark);
  reviews[key] = isRight ? MASTERED : 0;
  store("reviews", reviews);
  days[dayOf(Date.now())] = (days[dayOf(Date.now())] ?? 0) + 1;
  store("days", days);
  return reviews[key] >= MASTERED;
}

/** よくある間違いの練習を1問した。経験値は付かないが、練習した日に数える。 */
export function practised() {
  const day = dayOf(Date.now());
  days[day] = (days[day] ?? 0) + 1;
  store("days", days);
}

/** 1分練習を終えた。経験値が付くのは1日1回。付いたら true。 */
export function finishQuick() {
  const day = dayOf(Date.now()), isFirst = !quick[day];
  quick[day] = 1;
  store("quick", quick);
  return isFirst;
}

// ---- よくある間違い ----
export const NAMES = { call: "電話", meeting: "会議" };
export const KINDS = {
  grammar: { title: "文法", tip: "動詞の形と前置詞が崩れやすいところです。直した文を丸ごと声に出して、形で覚えましょう。" },
  word: { title: "単語の選び方", tip: "日本語をそのまま置き換えると、意味がずれます。言い方の例の単語を、組み合わせごと覚えましょう。" },
  polite: { title: "丁寧さ", tip: "命令や問い詰めに聞こえやすい言い方があります。Could you ... や May I ... で始める癖をつけましょう。" },
  unclear: { title: "伝わりにくさ", tip: "単語だけの返事や、主語のない文が原因になりやすいです。「誰が・何を・いつ」を入れて言い切りましょう。" },
  content: { title: "内容の正確さ", tip: "相手の質問とずれた答えや、事実と違う内容です。答える前に、So, you mean ... と確かめましょう。" },
};
/** 前の版の記録を、今の6つの軸で読む。前は、文法と単語が1つ、丁寧さと正確さが「言い方」1つで、出だしと終わり方が内容と別だった。もっと前は language 1つだけで、流暢さがない。 */
const OLD = { word: ["grammar", "language"], grammar: ["language"], polite: ["phrasing", "language"], accuracy: ["phrasing", "language"] };
function partOf({ parts }, key) {
  if (key === "goal" && Number.isFinite(parts.opening)) return (parts.goal * 44 + parts.opening * 6 + (parts.closing ?? 0) * 5) / 55;
  return [key, ...(OLD[key] ?? [])].map(k => parts[k]).find(Number.isFinite);
}
/** 間違いの細かい種類。順位に使う。 */
export const POINTS = ["冠詞", "時制", "前置詞", "単数・複数", "主語と動詞", "語順", "単語の抜け", "単語の選び方", "頼み方", "断り方", "あいさつ", "短すぎる返事", "あいまいな返事", "聞き返し方", "質問とのずれ", "事実の間違い", "その他"];
export const PARTS = { goal: "内容", grammar: "文法", fluency: "流暢さ", polite: "丁寧さ", word: "単語", accuracy: "正確さ" };

/** 最近の練習から、指摘の多い種類と、点の取れていないところを出す。 */
export function analysis() {
  const recent = records.slice(-RECENT), remarks = recent.flatMap(r => r.remarks);
  const kinds = Object.entries(KINDS).map(([kind, { title, tip }]) => {
    const mine = remarks.filter(r => r.kind === kind);
    return { title, tip, count: mine.length, calls: recent.filter(r => r.remarks.some(m => m.kind === kind)).length };
  }).filter(k => k.count).sort((a, b) => b.count - a.count);
  const parts = Object.entries(PARTS).map(([key, title]) => {
    const values = recent.map(r => partOf(r, key)).filter(Number.isFinite);
    return { title, percent: values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null };
  }).filter(p => p.percent !== null);
  // よくある間違いの順位。前の版の記録と仮の採点は細かい種類がないので、大きな種類で数える。
  const groups = Map.groupBy(remarks, r => r.point ?? KINDS[r.kind].title);
  const habits = [...groups].map(([title, list]) => ({ title, count: list.length, list, tip: KINDS[list.at(-1).kind].tip })).sort((a, b) => b.count - a.count);
  return { calls: recent.length, kinds, parts, habits, total: remarks.length };
}

// ---- 取り組みの記録 ----
/** 日付を days 日ずらす。 */
const shift = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);

/** 続けて練習した日数。電話・会議か、復習か1分練習をした日を数える。今日がまだでも、昨日までの分は残る。土日も平日と同じに数える。 */
export function streak() {
  const active = new Set([...records.map(r => dayOf(r.at)), ...Object.keys(days), ...Object.keys(quick)]), today = new Date(), isDone = active.has(dayOf(today));
  /** 前の日。その日に練習していなければ null。 */
  const previous = date => { const d = shift(date, -1); return active.has(dayOf(d)) ? d : null; };
  const runs = new Map();   // 日付ごとの、その日までの連続日数
  for (const day of [...active].sort()) {
    const [y, m, d] = day.split("-").map(Number), before = previous(new Date(y, m - 1, d));
    runs.set(day, 1 + (before ? runs.get(dayOf(before)) : 0));
  }
  const last = isDone ? today : previous(today), now = last ? runs.get(dayOf(last)) : 0, longest = Math.max(0, ...runs.values());
  return { now, longest, isDone };
}

/** 週（月曜から）か月の記録。back は、いくつ前か。 */
export function period(unit, back = 0) {
  const today = new Date(), isWeek = unit === "week";
  const from = isWeek ? shift(today, -((today.getDay() + 6) % 7) - 7 * back) : new Date(today.getFullYear(), today.getMonth() - back, 1);
  const size = isWeek ? 7 : new Date(from.getFullYear(), from.getMonth() + 1, 0).getDate();
  const list = Array.from({ length: size }, (_, i) => {
    const date = shift(from, i), key = dayOf(date), calls = records.filter(r => dayOf(r.at) === key);
    return { date, calls, reviews: days[key] ?? 0, isActive: Boolean(calls.length || days[key] || quick[key]), isToday: key === dayOf(today), isFuture: key > dayOf(today) };
  });
  const calls = list.flatMap(d => d.calls), sum = pick => calls.reduce((n, r) => n + pick(r), 0);
  return { days: list, calls: calls.length, average: calls.length ? Math.round(sum(r => r.score) / calls.length) : null, reviews: list.reduce((n, d) => n + d.reviews, 0),
    minutes: Math.round(sum(r => r.seconds ?? 0) / 60), words: sum(r => (r.said ?? []).join(" ").split(/\s+/).filter(Boolean).length), activeDays: list.filter(d => d.isActive).length };
}
