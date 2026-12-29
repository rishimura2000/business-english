// 続けるための工夫。声かけ（ペップトーク）、週の目標、リマインド。AI には頼まず、記録からその場で決める。
import * as growth from "./growth.js";
import { load, store } from "./store.js";

const DEFAULTS = { dream: "", until: "", level: 0, score: 0, goal: 3, time: "08:30", weekdays: true, notify: false, isSet: false };
let saved = { ...DEFAULTS, ...load("habit", {}) };
export const plan = () => saved;
export function setPlan(changes) {
  saved = { ...saved, ...changes };
  store("habit", saved);
}

// ---- 目標 ----
const RECENT = 5;   // 達成度の目標は、最近のこの回数の平均で見る
/** 設定した目標と進み具合。[{ title, value, percent, isDone }] */
export function goals() {
  const list = [], scores = growth.all().slice(-RECENT).map(r => r.score);
  if (saved.level) {
    const { level } = growth.now();
    list.push({ title: `レベル${saved.level}`, value: `今 Lv.${level}`, percent: growth.progressTo(saved.level), isDone: level >= saved.level });
  }
  if (saved.score) {
    const average = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
    list.push({ title: `達成度 平均${saved.score}点`, value: scores.length ? `最近${scores.length}回 ${average}点` : "練習をすると出ます", percent: Math.min(100, average / saved.score * 100), isDone: average >= saved.score });
  }
  return list;
}
/** 期限までの日数。決めていなければ null。 */
export function daysLeft() {
  if (!saved.until) return null;
  const [y, m, d] = saved.until.split("-").map(Number), now = new Date();
  return Math.round((new Date(y, m - 1, d) - new Date(now.getFullYear(), now.getMonth(), now.getDate())) / 86400000);
}

// ---- 声かけ ----
/** 日ごとに変わり、同じ日は同じものになる。 */
const today = list => list[Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000) % list.length];

/** ホームの声かけ。事実だけを言い、休んでも責めない。 */
export function pepTalk() {
  const { now, longest, isDone } = growth.streak(), week = growth.period("week"), left = saved.goal - week.activeDays, records = growth.all(), at = growth.now(), short = at.needed - at.into;
  if (!records.length && !week.activeDays) return ["最初の一歩は、1分で十分です", "3つのフレーズを声に出すところから始めましょう。"];
  if (isDone) {
    if (left <= 0) return ["今週の目標を達成しました", `今週は${week.activeDays}日練習しました。ここから先は、おまけです。`];
    return ["今日の分は終わりました", `今週の目標まで、あと${left}日です。`];
  }
  if (!now) return [today(["おかえりなさい。また1日目から", "空いた分は、取り返さなくて大丈夫です"]), longest > 1 ? `最長記録は${longest}日。まずは1分だけ声を出しましょう。` : "まずは1分だけ声を出しましょう。"];
  if (left <= 0) return ["今週の目標は達成済みです", `今日も声を出すと、${now + 1}日連続になります。`];
  if (short <= 60) return [`あと ${short} EXP でレベル${at.level + 1}です`, "練習1回で届くかもしれません。"];
  const last = records.at(-1), same = records.filter(r => r.scenario === last.scenario);
  const options = [["忙しい日は、1分だけで大丈夫です", `3フレーズで${now + 1}日連続になります。`], [`${now}日続いています`, `今週の目標まで、あと${left}日です。`]];
  if (same.length > 1 && last.score > same[0].score) options.push([`同じ場面で ${same[0].score}点から ${last.score}点に伸びました`, "続けた分が、点に出ています。"]);
  return today(options);
}

/** 練習のあとの一言。前の自分とだけ比べる。 */
export function afterCall(id) {
  const records = growth.all(), at = records.findIndex(r => r.id === id), mine = records[at];
  if (!mine) return "";
  const before = records.slice(0, at), same = before.filter(r => r.scenario === mine.scenario), previous = before.findLast(r => r.kind === mine.kind);
  const top = same.reduce((n, r) => Math.max(n, r.score), -1);
  if (same.length && mine.score > top) return `自己ベストを ${mine.score - top}点 更新しました。`;
  if (previous && "accuracy" in previous.parts) {   // 前の版の採点は、軸が違うので比べない
    const [key, up] = Object.keys(growth.PARTS).map(k => [k, mine.parts[k] - previous.parts[k]]).filter(([, n]) => Number.isFinite(n)).sort((a, b) => b[1] - a[1])[0] ?? [];
    if (up >= 10) return `「${growth.PARTS[key]}」が、前の${growth.NAMES[mine.kind]}より ${up}点 上がりました。`;
  }
  if (mine.score >= growth.CLEAR) return "合格点です。次は、相手の話し方を1段難しくしてみましょう。";
  return "直すところが見つかったのが、今日の収穫です。次は1つだけ意識しましょう。";
}

// ---- リマインド ----
const isOn = date => !saved.weekdays || (date.getDay() % 6 !== 0);
const two = n => String(n).padStart(2, "0");

/** 毎週くり返す予定のファイル。カレンダーに入れると、このアプリを閉じていても知らせが届く。 */
export function calendarFile(url) {
  const [hour, minute] = saved.time.split(":").map(Number), start = new Date();
  start.setHours(hour, minute, 0, 0);
  while (start <= new Date() || !isOn(start)) start.setDate(start.getDate() + 1);
  const day = d => `${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}`, end = new Date(start.getTime() + 5 * 60000);
  const local = d => `${day(d)}T${two(d.getHours())}${two(d.getMinutes())}00`;
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Business English App//JA", "BEGIN:VEVENT", "UID:reminder@business-english-app", `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`,
    `DTSTART:${local(start)}`, `DTEND:${local(end)}`, `RRULE:FREQ=${saved.weekdays ? "WEEKLY;BYDAY=MO,TU,WE,TH,FR" : "DAILY"}`, "SUMMARY:ビジネス英語の練習（1分から）", `URL:${url}`, "TRANSP:TRANSPARENT",
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:ビジネス英語の練習（1分から）", "TRIGGER:PT0M", "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
}

export const canNotify = "Notification" in window;
/** 決めた時刻を過ぎて、今日まだ練習していなければ、1日1回だけ知らせる。画面を開いている間だけ動く。 */
export function remind(isBusy) {
  const now = new Date(), day = now.toLocaleDateString("sv");
  if (!saved.notify || !canNotify || Notification.permission !== "granted" || saved.told === day || isBusy || !isOn(now)) return;
  if (`${two(now.getHours())}:${two(now.getMinutes())}` < saved.time || growth.streak().isDone) return;
  setPlan({ told: day });
  const [title, body] = pepTalk(), note = new Notification(title, { body, tag: "practice" });
  note.onclick = () => { window.focus(); note.close(); };
}
