import { MODES, modeOf } from "./modes.js";
import { clock, part, press } from "./stages.js";
import { load, store } from "./store.js";
import { backupFile, readBackup, useBackup } from "./backup.js";
import { Live, Voice } from "./live.js";
import { grade, score, wordCount, JUDGES } from "./grade.js";
import { quickRaw } from "./quick.js";
import * as growth from "./growth.js";
import { el, markSpeech, markSaid, markBetter, markMissing, markCore, remarkItem, hasSaid } from "./marks.js";
import * as work from "./work.js";
import { icon, ring, radar, bars } from "./visuals.js";
import { choose, placesOf } from "./partner.js";
import { character, look, looks, setLook } from "./character.js";
import * as habits from "./habits.js";
import { drill } from "./drills.js";
import * as motivation from "./motivation.js";
import * as noise from "./noise.js";
import { Flow } from "./fluency.js";
import { canListen, listen, stopListening } from "./speech.js";
import { say, stopSaying, prepare } from "./reader.js";
import { playDone, playNotYet, clickSounds } from "./sounds.js";

const $ = id => document.getElementById(id);
let chosen = null; // 始める前の画面で選んでいる練習
let call = null;   // 今の電話か会議
let last = null;   // 直前の電話か会議（採点のやり直し用）
let mode = MODES[load("mode", "call")] ?? MODES.call;   // ホームで選んでいるほう

const storage = {
  get() { try { return localStorage.getItem("geminiKey") ?? ""; } catch { return ""; } },
  set(value) { try { value ? localStorage.setItem("geminiKey", value) : localStorage.removeItem("geminiKey"); } catch { /* 保存できなくても使える */ } },
};
const isTalking = () => !$("call").hidden || !$("room").hidden;
const isFree = scenario => scenario === modeOf(scenario).free;

// ---- 画面の切り替え ----
function show(id) {
  stopListening();
  stopSaying();
  for (const page of ["home", "brief", "review", "quick", "trends", "settings", "call", "room", "judging", "result"]) $(page).hidden = page !== id;
  $("top").hidden = id === "call" || id === "room" || id === "judging";
  for (const [button, page] of [["toHome", "home"], ["toReview", "review"], ["toTrends", "trends"], ["toSettings", "settings"]]) {
    if (page === id) $(button).setAttribute("aria-current", "page"); else $(button).removeAttribute("aria-current");
  }
  scrollTo(0, 0);
}
function goHome() { phrases = null; drawHome(); show("home"); }
for (const b of [$("toHome"), ...document.querySelectorAll(".to-home")]) b.onclick = () => { goHome(); if (!makings[mode.kind].error) refreshWork(); };
$("toReview").onclick = () => { delete $("topics").dataset.open; drawReview(); show("review"); };
$("toTrends").onclick = () => { drawTrends(); show("trends"); };

// ---- 設定 ----
/** 人物のアイコン。今の称号の服装で並べ、選んだらすぐに変える。 */
function drawLooks() {
  const rank = growth.rankOf(growth.now().level).index;
  $("looks").replaceChildren(...looks.map(([key, title]) => {
    const label = option("look", key, title, "", () => setLook(key));
    label.querySelector("input").checked = key === look();
    label.lastChild.prepend(character(rank, key));
    return label;
  }));
}
function saveFile(text, type, name) {
  const link = document.createElement("a"), url = URL.createObjectURL(new Blob([text], { type }));
  Object.assign(link, { href: url, download: name });
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
let afterSettings = null;   // 保存したあとにすること（キーがなくて始められなかった練習など）
function openSettings(lead = "", then = null) {
  afterSettings = then;
  $("settingsLead").textContent = lead;
  for (const id of work.FIELDS) $(id).value = work.profile()[id] ?? "";
  const known = work.understanding();
  $("understanding").hidden = !known;
  if (known) {
    const chips = el("ul", "", "notes");
    chips.append(...[...known.offers, ...known.worries].slice(0, 12).map(t => el("li", t)));
    $("understanding").replaceChildren(el("h2", "AI が読み取った、あなたの仕事"), el("p", known.summary), chips, el("p", "ずれていたら、上の内容を詳しく書いて保存してください。場面を作り直します。", "note"));
  }
  drawLooks();
  const plan = motivation.plan();
  $("goalLevel").replaceChildren(...[[0, "決めない"], ...growth.RANKS.slice(1)].map(([level, title]) => Object.assign(el("option", level ? `Lv.${level} ${title}` : title), { value: level })));
  for (const [id, value] of [["dream", plan.dream], ["until", plan.until], ["goalLevel", plan.level], ["goalScore", plan.score], ["goal", plan.goal]]) $(id).value = value;
  $("time").value = plan.time;
  $("weekdays").checked = plan.weekdays;
  $("notify").checked = plan.notify && motivation.canNotify && Notification.permission === "granted";
  $("notifyState").textContent = "";
  $("backupState").replaceChildren();
  for (const fold of document.querySelectorAll("#settings .fold")) fold.open = false;
  $("keySettings").open = !$("key").value.trim();   // キーがないと練習できないので、入れる所を見せておく
  show("settings");
}
// 閉じたトグルの中に直す所があると、保存を押しても何も起きないように見えるので、開いて見せる
$("settingsForm").addEventListener("invalid", event => { const fold = event.target.closest(".fold"); if (fold) fold.open = true; }, true);
const keepPlan = () => motivation.setPlan({ dream: $("dream").value.trim(), until: $("until").value, level: Number($("goalLevel").value), score: Number($("goalScore").value), goal: Number($("goal").value), time: $("time").value || motivation.plan().time, weekdays: $("weekdays").checked, notify: $("notify").checked, isSet: true });
$("notify").onchange = async () => {
  if (!$("notify").checked) return;
  const answer = motivation.canNotify ? await Notification.requestPermission() : "denied";
  if (answer === "granted") { $("notifyState").textContent = "「保存する」を押すと、通知が始まります。"; return; }
  $("notify").checked = false;
  $("notifyState").textContent = "このブラウザで通知が許可されていません。カレンダーのほうを使ってください。";
};
$("toCalendar").onclick = () => {
  keepPlan();
  saveFile(motivation.calendarFile(new URL(".", location.href).href), "text/calendar", "business-english-reminder.ics");
};
const tellBackup = (text, ...more) => $("backupState").replaceChildren(el("p", text), ...more);
$("backupSave").onclick = () => {
  const text = backupFile(), backup = readBackup(text);
  if (!backup) { tellBackup("書き出せませんでした。記録に、読み込めない部分があります。"); return; }   // あとで読み込めないファイルは渡さない
  saveFile(text, "application/json", `business-english-${new Date().toLocaleDateString("sv")}.json`);
  tellBackup(`練習${backup.count}回分を書き出しました。`);
};
$("backupOpen").onclick = () => $("backupFile").click();
$("backupFile").onchange = async () => {
  const [file] = $("backupFile").files;
  if (!file) return;
  const backup = readBackup(await file.text().catch(() => ""));
  $("backupFile").value = "";   // 同じファイルを、もう一度選べるようにする
  if (!backup) { tellBackup("このファイルは読み込めません。このアプリで書き出したファイルを選んでください。"); return; }
  const mine = growth.all().length, go = el("button", mine ? "置き換える" : "この記録を読み込む", "primary");
  go.type = "button";
  go.onclick = () => {
    if (useBackup(backup)) location.reload(); else tellBackup("このブラウザに保存できませんでした。元の記録は、そのまま残っています。");
  };
  tellBackup(`${new Date(backup.at).toLocaleDateString("ja-JP")}に書き出した、練習${backup.count}回分です。${mine ? `このブラウザにある練習${mine}回分は消えて、置き換わります。` : ""}`, go);
};
setInterval(() => motivation.remind(isTalking()), 30000);
$("key").value = storage.get();
$("remember").checked = $("key").value !== "" || load("keepKey", true);   // 外したことがなければ、最初から保存する。開くたびに入れ直さなくて済むように
$("toSettings").onclick = () => openSettings();
$("settingsForm").onsubmit = event => {
  event.preventDefault();
  work.setProfile(Object.fromEntries(work.FIELDS.map(id => [id, $(id).value])));
  keepPlan();
  store("keepKey", $("remember").checked);
  storage.set($("remember").checked ? $("key").value.trim() : "");
  const then = afterSettings;
  refreshWork();
  if (then && $("key").value.trim()) then(); else goHome();
};

// ---- 仕事の場面 ----
// 無料枠を使いすぎないように、ホームで選んでいるほうの場面だけを作る。
const makings = Object.fromEntries(Object.keys(MODES).map(kind => [kind, { since: 0, error: "", made: 0, isWaiting: false }]));
const isPlayed = id => growth.best(id) >= 0;
/** 仕事の内容が変わったときと、日付が変わったときに、場面を作り直す。 */
async function refreshWork(all = false) {
  const key = $("key").value.trim(), { kind } = mode, making = makings[kind];
  if (making.since || !key || !work.profile().job || !(all || work.needsUpdate(kind, isPlayed))) { drawWork(); return; }
  Object.assign(making, { since: performance.now(), error: "", made: 0 });
  drawWork();
  const timer = setInterval(drawWork, 1000);
  let isOutdated = false;
  for (let isSecond = false; ; isSecond = true) {
    try { isOutdated = await work.update(kind, key, isPlayed, all && !making.made, () => { making.made++; drawWork(); }); break; } catch (error) {
      // 混雑は少し待てば直ることが多いので、1回だけ自動で頼み直す。上限やキーの間違いは、待っても直らない。
      if (isSecond || /無料枠|エラー 4/.test(error.message)) { making.error = error.message; break; }
      making.isWaiting = true;
      await new Promise(done => setTimeout(done, 20000));
      making.isWaiting = false;
    }
  }
  clearInterval(timer);
  making.since = 0;
  if (isOutdated) { refreshWork(); return; }   // 作っている間に、仕事の内容が書き換えられた
  drawWork();
}
function drawWork() {
  const { kind } = mode, making = makings[kind], list = work.scenarios(kind), hasJob = Boolean(work.profile().job), hasKey = Boolean($("key").value.trim());
  const [state, action, run] = making.since ? [`${making.isWaiting ? "AI が混み合っているので、少し待ってもう一度頼みます" : work.isCurrent(kind) ? "場面ができました。フレーズなどの細かい設定を足しています" : making.made ? "残りの場面を作っています" : "あなたの仕事を読んで、場面を考えています"}（${Math.round((performance.now() - making.since) / 1000)}秒）`]
    : making.error ? [work.isCurrent(kind) ? "6件とも練習できます。フレーズなどの細かい設定が、一部まだ入っていません。"
        : making.made ? "一部の場面を新しくできませんでした。今ある場面は、そのまま練習できます。" : list.length ? "場面を新しくできませんでした。前の場面は、そのまま練習できます。" : "場面を作れませんでした。", making.made || work.isCurrent(kind) ? "続きを作る" : "もう一度作る", () => refreshWork(!work.needsUpdate(kind, isPlayed))]
    : !hasJob ? [`あなたの仕事に合う${mode.name}を、AI が作ります。`, "仕事の内容を登録する", () => openSettings()]
    : !hasKey ? [list.length ? "" : "APIキーを入れると、場面を作れます。", list.length ? "" : "APIキーを入れる", () => openSettings()]
    : list.length ? ["", "新しい場面に入れ替える", () => refreshWork(true)] : ["", "場面を作る", () => refreshWork(true)];
  $("workCalls").replaceChildren(...list.map((s, i) => card(s, `状況${i + 1}`)));
  $("workError").textContent = making.error;
  $("workWhy").hidden = !making.error || Boolean(making.since);
  $("workState").textContent = state;
  $("workState").hidden = !state;
  $("workAction").textContent = action ?? "";
  $("workAction").hidden = !action;
  $("workAction").onclick = run ?? null;
}

// ---- ホーム ----
function bar(percent) {
  const outer = el("div", "", "bar"), inner = el("i");
  inner.style.setProperty("--part", `${percent}%`);
  outer.append(inner);
  return outer;
}
function drawHome() {
  const at = growth.now(), waiting = growth.toReview().length;
  const rank = growth.rankOf(at.level), words = el("div", "", "rank"), badge = ring(at.into / at.needed * 100, "", "", "large");
  badge.lastChild.replaceChildren(character(rank.index), el("strong", `Lv.${at.level}`));
  words.append(el("b", rank.title), el("p", `${at.into} / ${at.needed} EXP`, "exp"), el("p", `次のレベルまで ${at.needed - at.into} EXP`), ...(rank.next ? [nextRank(rank)] : []));
  $("level").replaceChildren(badge, words, streakBox(), phraseBox());
  if (waiting) {
    const go = el("button", `復習 ${waiting}枚`, "chip");
    go.onclick = $("toReview").onclick;
    $("level").append(go);
  }
  drawPep();
  drawGoals();
  $("reviewCount").textContent = waiting || "";
  drawMode();
}
/** 電話と会議の切り替えと、選んでいるほうの場面。 */
function drawMode() {
  $("mode").replaceChildren(...Object.values(MODES).map(m => {
    const b = button("", "", () => { setMode(m); drawMode(); $("mode").querySelector("[aria-pressed=true]").focus(); refreshWork(); });
    b.setAttribute("aria-pressed", m === mode);
    b.append(icon(m.icon), m.name);
    return b;
  }));
  $("workTitle").textContent = `あなたの仕事の${mode.name}`;
  $("basicTitle").textContent = `基本の${mode.name}`;
  drawWork();
  $("freeCall").replaceChildren(card(mode.free, ""));
  $("scenarios").replaceChildren(...mode.scenarios.map((s, i) => card(s, `基本${i + 1}`)));
}
function setMode(next) { mode = next; store("mode", next.kind); }
/** 今日の声かけと、1分練習への入口。 */
function drawPep() {
  const [title, text] = motivation.pepTalk(), words = el("div"), { isDone } = growth.streak();
  words.append(el("b", title), el("p", text));
  $("pep").replaceChildren(words, button(isDone ? "もう1分練習する" : "1分だけ練習する", isDone ? "secondary" : "primary", startQuick));
}

/** 設定で決めた目標と、進み具合。 */
function drawGoals() {
  const { dream } = motivation.plan(), list = motivation.goals(), left = motivation.daysLeft(), head = el("p", "", "goals-head");
  $("goals").hidden = !dream && !list.length;
  head.append(icon("target"), el("b", dream || "目標"), ...(left === null ? [] : [el("span", left > 0 ? `あと${left}日` : left === 0 ? "今日まで" : "期限を過ぎました")]), button("変える", "link", openGoals));
  const rows = el("div", "", "goal-rows");
  rows.append(...list.map(g => { const d = meter(g.title, g.isDone ? "達成しました" : g.value, g.percent); if (g.isDone) d.classList.add("done"); return d; }));
  $("goals").replaceChildren(head, ...(list.length ? [rows] : []));
}
function openGoals() { openSettings(); $("dream").focus(); }

// ---- 1分練習 ----
function startQuick() {
  const mix = list => list.map(p => [Math.random(), p]).sort((a, b) => a[0] - b[0]).map(([, p]) => p);
  const all = [...mix(toLearn()).slice(0, 1), ...mix(toUse())], list = [...new Map(all.map(p => [p.english, p])).values()].slice(0, 3);
  drawQuick(list, 0);
  show("quick");
}
function drawQuick(list, at) {
  stopListening();
  stopSaying();
  const count = el("p", "", "deck-count"), face = el("div", "", "flash");
  $("quickCard").replaceChildren(count, face);
  if (at === list.length) {
    const isFirst = growth.finishQuick(), { now } = growth.streak(), week = growth.period("week").activeDays, { goal } = motivation.plan();
    count.append(el("span", "おつかれさまでした"), ...(isFirst ? [el("b", `+${growth.REVIEW_POINTS} EXP`)] : []));
    face.append(el("p", `${now}日連続`, "sentence"), el("p", week >= goal ? `今週の目標（${goal}日）を達成しました。` : `今週の目標まで、あと${goal - week}日です。`, "why"), button("ホームに戻る", "primary", goHome));
    drawHome();
    return;
  }
  count.append(el("span", `${at + 1} / ${list.length}`));
  const phrase = list[at], better = el("p", "", "sentence"), plain = phrase.english.replace(/[{}]/g, "");
  better.append(markCore(phrase.english));
  const next = button(at + 1 < list.length ? "次へ" : "終わる", "primary", () => { drawQuick(list, at + 1); $("quickCard").querySelector(".speak:not([hidden]),.primary")?.focus(); });
  face.append(better, el("p", phrase.japanese, "why"), ...repeatTools({ better: plain }), next);
  prepareVoices(list.slice(at, at + 2).map(p => p.english.replace(/[{}]/g, "")));
}

// ---- ホームのフレーズ ----
let phrases = null;   // 今出しているフレーズ。ホームを開くたびに選び直す
const toLearn = () => growth.toReview().filter(r => !r.part).map(r => ({ title: "覚える", english: r.better, japanese: r.why, action: "復習する", run: $("toReview").onclick }));
/** 練習の場面で使うフレーズ。名前を入れるところがあるものは除く。 */
function toUse() {
  const all = Object.values(MODES).flatMap(m => [...work.scenarios(m.kind).map((s, i) => [m, s, `状況${i + 1}`]), ...m.scenarios.map((s, i) => [m, s, `基本${i + 1}`])]);
  return all.flatMap(([m, s, number]) => m.targets(m.facing(s, s.partnerLeads)).filter(t => !/\[|\.\.\./.test(t.english))
    .map(t => ({ title: "実践する", english: t.english, japanese: t.japanese, action: `${m.name}の${number}「${s.title}」で使う`, run: () => open(s, number) })));
}
/** 復習に残っている「覚える」1つと、次の練習で使う「実践する」1つを選ぶ。 */
function pickPhrases() {
  const any = list => list[Math.floor(Math.random() * list.length)], old = (phrases ?? []).map(p => p.english);
  const fresh = list => { const left = list.filter(p => !old.includes(p.english)); return any(left.length ? left : list); };
  const better = (habits.advice()?.upgrades ?? []).map(u => ({ title: "実践する", english: u.better, japanese: u.japanese, action: "フリートピックで使う", run: () => open(mode.free, "") }));
  // AI の助言があるときは、3回に1回ほどそこから出す。
  phrases = [fresh(toLearn()), fresh(better.length && Math.random() < 0.35 ? better : toUse())].filter(Boolean);
}
function phraseBox() {
  if (!phrases) pickPhrases();
  const box = el("section", "", "phrases"), head = el("p", "", "phrases-head");
  head.append(el("b", "今日のフレーズ"), button("入れ替える", "link", () => { pickPhrases(); box.replaceWith(phraseBox()); }));
  box.append(head, ...phrases.map(p => {
    const d = el("div", "", "phrase"), top = el("p", "", "phrase-top"), english = el("p", "", "phrase-english");
    top.append(el("small", p.title), soundButton(p.english.replace(/[{}]/g, ""), "", "sound"));
    english.append(markCore(p.english));
    d.append(top, english, el("p", p.japanese, "note"), button(p.action, "link", p.run));
    return d;
  }));
  return box;
}

/** 次の称号の姿と、そこまでのレベル。 */
function nextRank({ index, next }) {
  const p = el("div", "", "next-rank"), text = el("span", `Lv.${next.level}で`);
  text.append(el("b", next.title));
  p.append(character(index + 1), text);
  return p;
}
/** 続けている日数と、今週の印。 */
function streakBox() {
  const { now } = growth.streak(), box = el("div", "", "streak"), head = el("p"), week = el("div", "", "week");
  head.append(icon("flame"), el("b", now ? `${now}日連続` : "今日から始めよう"));
  const { activeDays, days } = growth.period("week"), { goal, isSet } = motivation.plan();
  days.forEach((d, i) => { const dot = el("i", "月火水木金土日"[i], `${d.isActive ? "on" : ""}${d.isToday ? " today" : ""}`); week.append(dot); });
  const aim = el("div", "", "week-goal");
  aim.append(el("p", activeDays >= goal ? `今週の目標達成　${activeDays} / ${goal}日` : `今週の目標　${activeDays} / ${goal}日`), bar(Math.min(100, activeDays / goal * 100)));
  box.append(head, week, aim, ...(isSet ? [] : [button("目標とリマインドを決める", "link", openGoals)]));
  return box;
}
function card(scenario, number) {
  const best = growth.best(scenario.id), isCleared = best >= growth.CLEAR, tile = el("button", "", `tile${isCleared ? " cleared" : ""}${isFree(scenario) ? " free" : ""}`);
  const name = el("div");
  name.append(...(number ? [el("small", number)] : []), el("b", scenario.title), ...(isFree(scenario) ? [el("small", "好きな話題で、気軽に話す")] : []));
  tile.append(icon(scenario.icon), name);
  tile.setAttribute("aria-label", `${number} ${scenario.title}。${best < 0 ? "未挑戦" : isCleared ? "クリア済み" : "練習済み"}`);
  tile.onclick = () => open(scenario, number);
  return tile;
}

// ---- 始める前 ----
function open(scenario, number) {
  setMode(modeOf(scenario));
  $("briefNumber").textContent = number ? `${mode.name}　${number}` : mode.name;
  for (const fold of document.querySelectorAll("#brief .fold")) fold.open = false;
  $("briefTitle").textContent = scenario.title;
  $("topicBox").hidden = !isFree(scenario);
  $("topicIdeas").replaceChildren(...mode.topics.map(topic => button(topic, "", () => { $("topic").value = topic; })));
  $("agendaBox").hidden = $("lengthBox").hidden = mode !== MODES.meeting;
  $("mannerTitle").textContent = mode.manner;
  $("direction").setAttribute("aria-label", mode.sidesLabel);
  $("direction").replaceChildren(...mode.sides.map(([title, picture], i) => option("direction", i ? "out" : "in", title, picture, () => turnTo(scenario, !i))));
  drawPlaces();
  document.querySelector(`[name=direction][value=${scenario.partnerLeads ? "in" : "out"}]`).checked = true;
  turnTo(scenario, scenario.partnerLeads);
  fail("");
  show("brief");
}
/** 選ぶボタン1つ。 */
function option(name, value, title, picture, run) {
  const label = el("label"), input = Object.assign(el("input"), { type: "radio", name, value, onchange: run }), text = el("span");
  text.append(...(picture ? [icon(picture)] : []), title);
  label.append(input, text);
  return label;
}
/** まわりの音の選択肢。電話と会議で少し違うので、前に選んだものがなければ「静か」に戻す。 */
function drawPlaces() {
  const before = $("places").querySelector(":checked")?.value ?? "quiet";
  const choices = [...Object.entries(placesOf(mode.kind)).map(([value, { title }]) => [value, title]), ["random", "おまかせ"]];
  $("places").replaceChildren(...choices.map(([value, title]) => option("place", value, title, "", drawTargets)));
  ($("places").querySelector(`[value=${before}]`) ?? $("places").querySelector("[value=quiet]")).checked = true;
}
const agendaItem = ([english, japanese]) => { const li = el("li"); li.append(el("b", english), el("small", japanese)); return li; };
function turnTo(scenario, partnerLeads) {
  chosen = mode.facing(scenario, partnerLeads);
  $("castWay").classList.toggle("back", mode === MODES.call && partnerLeads);   // 電話は、かける人から受ける人へ向かう
  $("castWay").replaceChildren(icon(mode.way));
  $("castMe").textContent = part(mode.stage, ".memo-me").textContent = chosen.me;
  $("castPartner").textContent = part(mode.stage, ".memo-partner").textContent = chosen.partner;
  $("situation").textContent = part(mode.stage, ".memo-situation").textContent = chosen.situation;
  $("aim").textContent = part(mode.stage, ".memo-goal").textContent = chosen.aim;
  $("briefAgenda").replaceChildren(...(chosen.agenda ?? []).map(agendaItem));
  $("steps").replaceChildren(...chosen.steps.map(s => el("li", s)));
  $("stepCount").textContent = chosen.steps.length;
  $("noteCount").textContent = chosen.notes.length;
  $("notes").replaceChildren(...chosen.notes.map(n => el("li", n)));
  $("askedBox").hidden = !chosen.questions?.length;
  $("askedCount").textContent = chosen.questions?.length || "";
  $("asked").replaceChildren(...(chosen.questions ?? []).map(q => { const li = el("li", q.english); li.append(el("small", q.japanese)); return li; }));
  drawTargets();
  labelBegin();
}
/** 会議中の議題。終わったものは、押して印を付けられる。 */
function drawAgenda() {
  $("agenda").replaceChildren(...(chosen.agenda ?? []).map(([english, japanese]) => {
    const li = el("li"), b = button("", "", () => b.setAttribute("aria-pressed", b.getAttribute("aria-pressed") !== "true"));
    b.setAttribute("aria-pressed", "false");
    b.append(icon("check"), el("b", english), el("small", japanese));
    li.append(b);
    return li;
  }));
}
const picked = name => document.querySelector(`[name=${name}]:checked`).value;
function drawTargets() {
  const phrases = mode.targets(chosen, picked("accent") !== "standard" || picked("place") !== "quiet");
  $("targetCount").textContent = phrases.length;
  const nameOf = name => document.querySelector(`[name=${name}]:checked+span`).textContent;
  $("manner").textContent = [nameOf("pace"), `${nameOf("accent")}${picked("accent") === "standard" ? "" : "のなまり"}`, nameOf("place"), ...(mode === MODES.meeting ? [nameOf("length")] : [])].join("・");
  $("targets").replaceChildren(...phrases.map(p => targetItem(p)));
  part(mode.stage, ".memo-targets").replaceChildren(...phrases.map(p => { const li = el("li"); li.append(markCore(p.english)); return li; }));
}
function targetItem({ english, japanese }, isUsed) {
  const item = el("li", "", isUsed === undefined ? "" : isUsed ? "used" : "missed");
  if (isUsed !== undefined) item.append(el("span", isUsed ? "✓ 合格" : "次に使う", "state"));
  const phrase = el("b");
  phrase.append(markCore(english));
  item.append(phrase, el("small", japanese));
  return item;
}
function labelBegin(isBusy = false) {
  $("begin").disabled = isBusy;
  $("begin").textContent = isBusy ? "つないでいます…" : mode.begin[chosen.partnerLeads ? 0 : 1];
}
for (const input of document.querySelectorAll("[name=pace],[name=accent],[name=length]")) input.onchange = drawTargets;
function fail(text) { $("startError").textContent = text; $("startError").hidden = !text; }
// スマホは、つないだ直後の数秒、スピーカーの相手の声をマイクから消しきれない。
// 相手の声が自分の発言として届くと、AI が割り込まれたと思って話を止めるので、出だしの間だけマイクを止める。
const isPhone = matchMedia("(pointer: coarse)").matches;
const OPENING = 10000, TAIL = 300, CHIME = 800;   // 相手の最初の声から守る長さ・声のあとの響き・始まりの合図の音（ミリ秒）
function isGuarded(c, now) {
  if (!isPhone) return false;
  if (c.voice.busy) { c.firstVoiceAt ??= now; c.voiceAt = now; }
  if (c.firstVoiceAt === undefined) return c.isPartnerFirst && now - c.startedAt < CHIME;
  return now - c.firstVoiceAt < OPENING && now - c.voiceAt < TAIL;
}
function backToBrief(text) { show("brief"); fail(text); }

// ---- つなぐ ----
$("begin").onclick = begin;
async function begin() {
  const key = $("key").value.trim();
  if (!key) { openSettings("練習を始めるには、APIキーが必要です。", () => { show("brief"); begin(); }); return; }
  fail("");
  labelBegin(true);
  const pace = picked("pace"), setting = choose(picked("accent"), picked("place"), mode.kind);
  const topic = !$("topicBox").hidden ? $("topic").value.trim().replace(/[<>]/g, "") : "";
  part(mode.stage, ".memo-situation").textContent = topic ? `話題：${topic}` : chosen.situation;
  const { stage } = mode, limit = mode === MODES.meeting ? Number(picked("length")) * 60 : 300;
  const c = call = { ...mode.makeCall(chosen, pace, topic, work.summary(), setting), mode, stage, limit, flow: new Flow(), id: crypto.randomUUID(), key, phase: "connecting", muted: false, floor: 0.01, nudges: 0 };
  try {
    c.speaker = new AudioContext();
    c.speaker.resume();
    c.stream = await openMic();
    c.listener = new AudioContext({ sampleRate: 16000 });
    c.listener.resume();
    await c.listener.audioWorklet.addModule("mic.js");
    const mic = new AudioWorkletNode(c.listener, "mic", { numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit" });
    mic.port.onmessage = ({ data }) => heard(c, data);
    c.listener.createMediaStreamSource(c.stream).connect(mic);
    c.voice = new Voice(c.speaker, stage.voice, isPhone ? 0.25 : undefined);
    await stage.prepare(c);
    if (setting.place !== "quiet") c.noise = await noise.render(setting.place);
    await connect(c);
    enter(c);
  } catch (error) {
    release(c);
    backToBrief(error.message);
  }
  labelBegin();
}

async function openMic() {
  try {
    return await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (error) {
    throw new Error(error.name === "NotFoundError" ? "マイクが見つかりません。" : "マイクを使えません。アドレス欄の横から、このページのマイクを許可してください。");
  }
}

function connect(c) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Gemini につながりませんでした。インターネット接続を確かめてください。")), 15000);
    c.live = new Live(c.key, c, {
      ready() { clearTimeout(timer); resolve(); },
      audio(data, rate) { if (c.phase === "talking" && !c.isHeld) c.voice.add(data, rate); },
      interrupted() { c.voice.stop(); },
      closed(message) { clearTimeout(timer); reject(new Error(message)); lost(c, message); },
    });
  });
}

/** 電話が鳴る画面か、会議の部屋に入る。 */
function enter(c) {
  c.phase = "waiting";
  part(c.stage, ".captions").textContent = "";
  drawAgenda();
  show(c.stage.page);
  watchSound(c);
  c.stage.enter(c, () => talk(c), message => { if (c.phase !== "waiting") return; release(c); backToBrief(message); });
}
/** iPhone では、音の出口が止まったまま戻らないことがある。止まっているときだけ、動かし直し、だめなら作り直す。 */
function watchSound(c) {
  let last = -1, stuck = 0, left = 3;
  c.watch = setInterval(async () => {
    const { currentTime } = c.speaker;
    if (currentTime !== last || document.hidden) { last = currentTime; stuck = 0; return; }
    stuck++;
    if (stuck < 3) { c.speaker.resume().catch(() => {}); return; }
    if (!left--) { clearInterval(c.watch); return; }
    stuck = 0; last = -1;
    const old = c.speaker, { voice } = c;
    c.speaker = new AudioContext();
    c.speaker.resume().catch(() => {});
    c.voice = new Voice(c.speaker, c.stage.voice, voice.lead);
    c.voice.take(voice);   // まだ流していない声を引き継ぐ
    if (c.stopNoise) { c.stopNoise(); c.stopNoise = noise.play(c.speaker, c.noise, c.setting.place, c.voice.line); }
    old.close().catch(() => {});
    if (c.phase !== "waiting" || !c.ring) return;
    await c.stage.prepare(c);
    if (c.phase === "waiting") c.ring.start();
  }, 400);
}
function talk(c) {
  if (c.phase !== "waiting") return;
  clearTimeout(c.waiting);
  c.phase = "talking";
  c.startedAt = c.quietSince = performance.now();
  c.isPartnerFirst = c.mode === MODES.meeting || !c.scenario.partnerLeads;   // かかってきた電話だけは、自分が先に話す
  c.isOpening = !c.isPartnerFirst;
  if (c.noise) c.stopNoise = noise.play(c.speaker, c.noise, c.setting.place, c.voice.line);
  c.tick = setInterval(() => tick(c), 100);
  c.stage.start(c);
}

// ---- 会話中 ----
function heard(c, { pcm, level }) {
  if (c.phase !== "talking") return;
  const isOff = c.muted || c.isHeld || isGuarded(c, performance.now());
  if (isOff) {
    new Uint8Array(pcm).fill(0);   // マイクを止めている間も無音を送り、接続を保つ
  } else {
    // 周りの音の大きさに合わせて、話しているかどうかの境目を変える。
    c.floor = level < c.floor ? level : Math.min(0.05, c.floor * 1.002 + 1e-6);
    if (level > Math.max(0.012, c.floor * 3)) {
      c.quietSince = c.spokeAt = performance.now(); c.nudges = 0; c.hasSpoken = true;
      if (!c.voice.busy) c.flow.voice(c.quietSince);
    }
  }
  c.stage.mine?.(isOff ? 0 : Math.min(1, level * 6).toFixed(2));
  c.live.sendAudio(pcm);
}

function tick(c) {
  const now = performance.now(), seconds = (now - c.startedAt) / 1000, turn = c.live.turns.at(-1), { ended, cues, first, silence, wrapUp } = c.stage;
  c.stage.draw(c, seconds, c.voice.busy ? c.voice.level.toFixed(2) : 0);
  if (turn?.partner) part(c.stage, ".captions").textContent = turn.partner;
  if (c.voice.busy) { c.quietSince = now; c.flow.partnerSpeaking(now); }
  if (seconds >= c.limit) { finish(c, ended.time); return; }
  if (c.isHeld) { c.quietSince = now; return; }
  if (c.limit - seconds <= wrapUp && !c.isWrapping && !c.voice.busy) {
    c.isWrapping = true;
    c.live.direct(cues.wrapUp);
    return;
  }

  const quiet = (now - c.quietSince) / 1000;
  // 電話に出た直後は、長く黙ったままにしない。自分が話さなければ相手から声をかけ、話したのに返事がなければ、もう一度うながす。
  if (c.isOpening) {
    if (c.voice.busy || turn?.partner) c.isOpening = false;
    else if (quiet > (c.hasSpoken ? 3 : 1.2)) {
      c.isOpening = false;
      c.quietSince = now;
      c.live.direct(c.hasSpoken ? c.stage.cues.answered : c.stage.cues.pickedUp);
      return;
    }
  }
  if (turn?.done && /\b(good ?bye|bye)\b[^a-z]*$/i.test(turn.partner)) {
    if (quiet > silence) finish(c, ended.left);
  } else if (quiet > (c.hasSpoken || c.nudges ? silence : first)) {
    c.quietSince = now;
    c.flow.silent(quiet);
    c.nudges++;
    c.live.direct(c.nudges > 2 ? cues.giveUp
      : c.live.turns.length ? "Silence. The other person has said nothing for several seconds"
      : cues.nobody);
  }
}

// 電話と会議の画面に、同じ役目のボタンがある。
const controls = {
  mute(isOn) { call.muted = isOn; call.stage.mute?.(isOn); },
  hold(isOn) {
    // 保留の間は、こちらの声も相手の声も止め、沈黙の時間にも数えない。
    call.isHeld = isOn;
    call.quietSince = performance.now();
    call.nudges = 0;
    call.stage.hold(isOn);
    if (isOn) { call.holds = (call.holds ?? 0) + 1; call.voice.stop(); call.flow.hold(); }
  },
  captions(isOn) { part(call.stage, ".captions").hidden = !isOn; },
  memo(isOn) { part(call.stage, ".memo").hidden = !isOn; },
};
for (const [name, run] of Object.entries(controls)) for (const b of document.querySelectorAll(`[data-do=${name}]`)) {
  b.onclick = () => { const isOn = b.getAttribute("aria-pressed") !== "true"; press(call.stage, name, isOn); run(isOn); };
}
for (const b of document.querySelectorAll("[data-do=leave]")) b.onclick = () => {
  if (call.phase === "waiting") { release(call); backToBrief(""); } else finish(call, "");
};

function lost(c, message) {
  if (c.phase === "waiting") { release(c); backToBrief(message); }
  else if (c.phase === "talking") finish(c, message);
}

async function finish(c, why) {
  if (c.phase !== "talking") return;
  c.phase = "over";
  c.endedAt = Date.now();
  c.seconds = (performance.now() - c.startedAt) / 1000;
  clearInterval(c.tick);
  c.voice.stop();
  c.stopNoise?.();
  c.stage.end(c);
  c.live.finishSpeaking();
  // 直前まで話していたときだけ、最後の発言の文字起こしを長めに待つ。届いて落ち着いたら、すぐに進む。
  const from = performance.now(), isRecent = from - (c.spokeAt ?? -Infinity) < 3000, whole = 2300;
  const heardSoFar = () => c.live.turns.map(t => t.user).join("|"), atEnd = heardSoFar();
  for (let latest = atEnd, since = from; ;) {
    await new Promise(done => setTimeout(done, 100));
    const now = performance.now(), words = heardSoFar();
    if (words !== latest) { latest = words; since = now; }
    if (now - from >= whole || now - from >= 900 && (!isRecent || latest !== atEnd && now - since >= 500)) break;
  }
  c.turns = c.live.turns.map(({ user, partner, cut }) => ({ user: user.trim(), partner: partner.trim(), cut })).filter(t => t.user || t.partner);
  c.why = why;
  setTimeout(release, Math.max(0, whole - (performance.now() - from)), c);   // 終わりの音は、最後まで鳴らす
  last = c;
  review(c);
}

function release(c) {
  c.phase = "over";
  clearInterval(c.tick);
  clearInterval(c.watch);
  clearTimeout(c.waiting);
  if (c.speaker?.state !== "closed") c.stopNoise?.();
  c.stopNoise = null;
  c.stream?.getTracks().forEach(t => t.stop());
  c.live?.close();
  for (const context of [c.speaker, c.listener]) if (context && context.state !== "closed") context.close();
}

// ---- ふり返り ----
function review(c) {
  $("resultTitle").textContent = c.scenario.title;
  $("ended").textContent = `${c.mode.ended[c.scenario.partnerLeads ? 0 : 1]}　${clock(c.seconds)}　${c.setting.label}　${c.why}`;
  $("recordTitle").textContent = c.mode.record;
  $("record").open = false;   // 前の練習で開いていても、最初は閉じておく
  $("feedback").hidden = true;
  drawLog(c, []);
  judge(c);
}
function drawLog(c, remarks) {
  const line = (who, content, className) => { const p = el("p", "", className); p.append(el("b", who), content); return p; };
  const lines = c.turns.flatMap(t => [
    t.user && line("あなた", markSpeech(t.user, remarks), "me"),
    t.partner && line(c.caller.name.split(" ")[0], t.partner + (t.cut ? "（途中で割り込み）" : "")),
  ]).filter(Boolean);
  $("log").replaceChildren(...(lines.length ? lines : [el("p", "記録はありません。")]));
  $("legend").hidden = !remarks.length;
}

/** 採点する。終わるまでは判定中の画面を出し、点数は見せない。全部そろってから結果の画面に移る。 */
let unsaved = null;   // 判定中の練習。途中でページを閉じても、練習した記録は残す
async function judge(c) {
  if (!wordCount(c.turns)) {
    $("gradingText").textContent = "達成度 0 / 100。あなたの英語を聞き取れませんでした。声が届いていないときは、マイクの設定を確かめてください。";
    $("grading").hidden = false;
    $("retry").hidden = true;
    show("result");
    return;
  }
  const quickly = quickRaw(c, c.turns), from = performance.now();
  const isWatched = () => last === c && !$("judging").hidden;
  const draw = () => {
    $("judgingText").textContent = `${Math.round((performance.now() - from) / 1000)}秒`;
    $("judges").replaceChildren(...Object.entries(JUDGES).map(([part, title]) => el("li", title, c.graded?.[part] ? "done" : "")));
  };
  $("judgingTitle").textContent = "判定中です";
  $("spinner").hidden = $("judges").hidden = false;
  $("judgingFailed").hidden = true;
  draw();
  show("judging");
  unsaved = { c, result: score(quickly, c.turns, c) };
  const timer = setInterval(() => { if (isWatched()) draw(); }, 500);
  try {
    const result = await grade(c.key, c, c.turns, quickly, () => { if (isWatched()) draw(); });
    settle(c, result, false);
    $("grading").hidden = true;
    if (isWatched()) show("result");
  } catch (error) {
    const result = error.soFar ?? unsaved?.result ?? score(quickly, c.turns, c);
    settle(c, result, true);
    if (!isWatched()) return;
    $("judgingTitle").textContent = "判定できませんでした";
    $("judgingText").textContent = error.message;
    $("spinner").hidden = $("judges").hidden = true;
    $("judgingFailed").hidden = false;
    $("judgeQuick").onclick = () => {
      $("gradingText").textContent = "AI の採点がそろわなかったので、仮の点数です。";
      $("grading").hidden = $("retry").hidden = false;
      show("result");
    };
  } finally {
    clearInterval(timer);
    if (unsaved?.c === c) unsaved = null;
  }
}
addEventListener("pagehide", () => { if (unsaved) save(unsaved.c, unsaved.result); });
$("retry").onclick = $("judgeAgain").onclick = () => judge(last);
$("again").onclick = () => { fail(""); show("brief"); };

/** 観点ごとの達成度（%）。 */
function partsOf({ rows }) {
  return Object.fromEntries(rows.map(r => [r.key, Math.round(r.got / r.max * 100)]));
}
function save(c, result) {
  growth.save({ id: c.id, kind: c.mode.kind, scenario: c.scenario.id, at: c.endedAt, seconds: Math.round(c.seconds), said: c.turns.map(t => t.user).filter(Boolean), score: result.total, parts: partsOf(result), remarks: [...result.mistakes, ...result.improvements] });
}
/** 結果を記録に残し、結果の画面を作る。 */
function settle(c, result, isQuick) {
  save(c, result);
  drawHome();
  if (last === c) { render(result, c, isQuick); drawLog(c, [...result.mistakes, ...result.improvements]); }
}

function meter(label, value, percent) {
  const d = el("div", "", "meter"), p = el("p");
  p.append(el("span", label), el("span", value));
  d.append(p, bar(percent));
  return d;
}
function section(title, ...content) { const s = el("section"); s.append(el("h2", title), ...content); return s; }

function render(r, c, isQuick) {
  const got = growth.earned(c.id), gain = el("div", "", "gain"), head = el("p"), top = el("div", "", "overview");
  const title = growth.rankOf(got.after.level).title;
  head.append(el("span", got.isRankUp ? `称号が「${title}」になりました（レベル ${got.after.level}）` : got.isLevelUp ? `レベル ${got.after.level} に上がりました` : `${title}　レベル ${got.after.level}`, got.isLevelUp ? "up" : ""),
    el("span", `+${got.points} EXP${got.isFirstClear ? "（初クリア）" : ""}`));
  const words = el("div");
  words.append(head, bar(got.after.into / got.after.needed * 100), el("p", `${got.after.into} / ${got.after.needed} EXP`, "note"));
  gain.append(character(growth.rankOf(got.after.level).index), words);

  const parts = partsOf(r), remarks = [...r.mistakes, ...r.improvements];
  top.append(ring(r.total, r.total, isQuick ? "仮の達成度" : "達成度", "large"), radar(Object.entries(growth.PARTS).map(([key, title]) => ({ title, percent: parts[key] }))));
  const points = el("ul", "", "points");
  points.append(...r.done.map(t => el("li", t, "yes")), ...r.missed.map(t => el("li", t, "no")));
  const rows = r.rows.map(row => {
    const d = meter(row.label, `${row.got} / ${row.max}`, row.got / row.max * 100), list = el("ul", "", "reasons");
    list.append(...row.reasons.map(reasonItem));
    if (row.reasons.length) d.append(list); else d.append(el("p", "減点はありません。", "note"));
    if (row.note) d.append(el("p", row.note, "note"));
    return d;
  });
  // 点数 → 理由 → 良くするコツ → ターゲット → 会話の記録、の順に見せる。
  const cheer = el("p", motivation.afterCall(c.id), "cheer");
  const breakdown = el("details", "", "fold wide-fold breakdown"), label = el("summary"), list = el("div");
  label.append(icon("check"), "採点の内訳と理由", el("span", `${r.total} / 100`, "now"));
  list.append(...rows);
  if (c.took && !isQuick) {
    const times = Object.entries(JUDGES).filter(([part]) => c.took[part]).map(([part, title]) => `${title} ${c.took[part].seconds.toFixed(1)}秒（${c.took[part].model.replace("gemini-", "")}）`);
    list.append(el("p", `判定にかかった時間　${times.join("、")}`, "note"));
  }
  breakdown.append(label, list);
  $("feedback").replaceChildren(top, points, cheer, gain, breakdown,
    section(`もっと良い${c.mode.name}にするコツ`, ...r.tips.map(tipItem)),
    ...(remarks.length ? [section("修正したい部分", ...remarks.map(m => remarkItem(m, growth.KINDS[m.kind].title)))] : []),
    targetResult(c));
  $("feedback").hidden = false;
}

function tipItem({ tip, phrase, japanese }, i) {
  const d = el("div", "", "tip"), body = el("div");
  body.append(el("p", tip), ...(phrase ? [el("p", phrase, "phrase")] : []), ...(japanese ? [el("p", japanese, "note")] : []));
  d.append(el("i", String(i + 1)), body);
  return d;
}
/** 点数の理由。何点引かれたかと、そのときの自分の英語。 */
function reasonItem({ title, minus, score, isFull, quote, better, text }) {
  const li = el("li"), body = el("div");
  li.append(el("b", score ?? (minus ? `−${minus}` : "◎"), minus || (score && !isFull) ? "minus" : "full"), body);
  if (title) body.append(el("p", title, "reason-title"));
  if (quote) { const q = el("p", "", "quote"); q.append("「", better ? markSaid({ type: "mistake", said: quote, better }) : quote, "」"); body.append(q); }
  body.append(el("p", text));
  return li;
}

/** ターゲットのフレーズを使えたかどうか。 */
function targetResult(c) {
  const speech = c.turns.map(t => t.user).join(" "), phrases = c.mode.targets(c.scenario, c.setting.isHard).map(p => [p, hasSaid(speech, p.cores)]);
  const list = el("ol"), box = el("details", "", "fold wide-fold targets"), label = el("summary"), body = el("div");
  label.append(icon("target"), "今回のターゲット", el("span", `合格 ${phrases.filter(([, isUsed]) => isUsed).length} / ${phrases.length}`, "now"));
  body.append(el("p", "色の付いた部分を言えていれば合格です。", "note"), list);
  box.append(label, body);
  list.append(...phrases.map(([p, isUsed]) => targetItem(p, isUsed)));
  return box;
}

clickSounds();

// ---- 復習（フラッシュカード） ----
let deck = [];        // 今回のカード。「まだ」を選んだものは最後に回す
let deckSize = 0;
let topic = "";       // 今回の項目（観点の名前）
const cardsOf = kind => growth.toReview().filter(r => r.kind === kind);
/** 復習するものが残っている項目。枚数の多い順。 */
function topicsLeft() {
  const list = growth.toReview(), count = kind => list.filter(r => r.kind === kind).length;
  return Object.keys(growth.KINDS).filter(count).map(kind => ({ kind, title: growth.KINDS[kind].title, count: count(kind) })).sort((a, b) => b.count - a.count);
}
/** 項目を選んで始める。選ばなければ、一番多く残っている項目から。 */
function drawReview(kind) {
  topic = kind ?? topicsLeft()[0]?.kind ?? "";
  deck = cardsOf(topic);
  deckSize = deck.length;
  drawTrend();
  drawCard();
}
function drawTrend() {
  const list = growth.toReview(), done = growth.masteredCount(), { calls, parts } = growth.analysis();
  $("reviewLead").textContent = !calls ? "電話か会議の練習をすると、直すところがここに出ます。"
    : list.length ? `残り ${list.length}枚　覚えた ${done}枚` : `直すところは、すべて覚えました（${done}枚）。`;
  const left = topicsLeft(), mine = cardsOf(topic), order = [...$("topics").children].map(b => b.dataset.kind);
  // カードを進めている間は、並びを変えない。終わった項目は、選んでいる間だけ残す。
  if (topic && !left.some(t => t.kind === topic)) left.push({ kind: topic, title: growth.KINDS[topic].title, count: 0 });
  if ($("topics").dataset.open) left.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind));
  $("topics").dataset.open = "1";
  $("topics").hidden = !topic;
  $("topics").replaceChildren(...left.map(t => {
    const b = button("", "topic", () => { drawReview(t.kind); $("topics").querySelector("[aria-pressed=true]")?.focus({ preventScroll: true }); });
    b.dataset.kind = t.kind;
    b.setAttribute("aria-pressed", t.kind === topic);
    b.append(t.title, el("span", t.count ? `${t.count}枚` : "✓"));
    return b;
  }));
  $("reviewAll").hidden = !mine.length;
  $("reviewAllTitle").textContent = mine.length ? `「${growth.KINDS[topic].title}」を一覧で見る` : "";
  $("trend").hidden = !calls;
  $("reviewList").replaceChildren(...mine.map(m => remarkItem(m, growth.KINDS[m.kind].title)));
  if (!calls) return;

  $("trend").replaceChildren(el("h2", "観点ごとの点"), el("p", `最近${calls}回の練習の平均`, "note"), radar(parts));
}
function button(text, className, run) { const b = el("button", text, className); b.onclick = run; return b; }

/** 今のカードと次のカードの声を、押す前に用意しておく。 */
const prepareVoices = texts => prepare(texts, $("key").value.trim());

/** お手本を読み上げるボタン。もう一度押すと止まる。 */
function soundButton(text, label, className) {
  const words = el("span", label), b = button("", className, () => {
    if (b.classList.contains("playing") || b.classList.contains("waiting")) { stopSaying(); return; }
    stopListening();
    const state = (name, title) => { b.classList.remove("playing", "waiting"); if (name) b.classList.add(name); if (label) words.textContent = title; };
    b.parentElement.parentElement.querySelector(".voice-note")?.remove();
    say(text, $("key").value.trim(), {
      playing: () => state("playing", "止める"),
      over: () => state("", label),
      note: reason => b.parentElement.after(el("p", reason, "note voice-note")),
    });
    state("waiting", "声を用意しています");
  });
  b.append(icon("sound"), ...(label ? [words] : []));
  if (!label) b.setAttribute("aria-label", "お手本を聞く");
  return b;
}

/** 声を聞き取るボタン。聞き取れたら done(聞き取った文) を呼ぶ。 */
function speakButton(title, again, heard, done) {
  const label = el("span", title);
  let session = null;
  const speak = button("", "speak", () => {
    if (session) { session.finish(); return; }
    heard.replaceChildren();
    label.textContent = "聞いています";
    speak.setAttribute("aria-pressed", "true");
    const over = () => { session = null; label.textContent = again; speak.setAttribute("aria-pressed", "false"); };
    session = listen({
      text(words) { heard.textContent = words; },
      done(words) { over(); done(words); },
      failed(reason) { over(); heard.textContent = reason; },
    });
  });
  speak.append(icon("mic"), label);
  return speak;
}
/** お手本を聞くボタン、声でくり返すボタン、聞き取った結果の欄。 */
function repeatTools(remark, onRight = () => {}) {
  const heard = el("div", "", "heard"), tools = el("div", "", "pair");
  heard.setAttribute("role", "status");
  tools.append(soundButton(remark.better, "お手本を聞く", "speak listen"), ...(canListen ? [speakButton("声でリピート", "もう一度", heard, words => {
    const result = checked(remark, words);
    heard.replaceChildren(...result);
    if (result.some(n => n.className === "verdict")) onRight();
  })] : []));
  return [tools, heard];
}

/** カード。間違いと正しい言い方を並べて見せ、お手本を聞いて、声でくり返す。 */
function drawCard() {
  stopListening();
  stopSaying();
  $("deck").hidden = !deckSize;
  if (!deckSize) return;
  const count = el("p", "", "deck-count"), face = el("div", "", "flash");
  count.append(el("span", `${Math.min(deckSize, deckSize - deck.length + 1)} / ${deckSize} 枚`));
  $("deck").replaceChildren(count, face);
  if (!deck.length) {
    const left = cardsOf(topic).length, next = topicsLeft().find(t => t.kind !== topic), go = kind => () => { drawReview(kind); $("deck").querySelector("button")?.focus({ preventScroll: true }); };
    face.append(el("p", left ? `「${growth.KINDS[topic].title}」が、ひととおり終わりました。` : next ? `「${growth.KINDS[topic].title}」は、すべて覚えました。` : "すべて覚えました。", "sentence"));
    if (next) face.append(button(`次は「${next.title}」（${next.count}枚）`, "primary", go(next.kind)));
    if (left) face.append(button(`もう一周する（${left}枚）`, next ? "secondary" : "primary", go(topic)));
    return;
  }

  const [remark] = deck, isMistake = remark.type === "mistake", said = el("p", "", "said"), better = el("p", "", "sentence"), pair = el("div", "", "pair");
  said.append(markSaid(remark));
  better.append(markBetter(remark));
  const next = isDone => {
    if (isDone) playDone(); else playNotYet();
    growth.answer(remark, isDone);
    deck.shift();
    if (!isDone) deck.push(remark);
    drawHome(); drawTrend(); drawCard();
    if (isDone) $("deck").querySelector(".deck-count").append(el("b", `覚えた！ +${growth.REVIEW_POINTS} EXP`));
    $("deck").querySelector(".speak:not([hidden]),.primary")?.focus();
  };
  pair.append(button("まだ", "secondary", () => next(false)), button("覚えた", "primary", () => next(true)));
  face.append(el("p", `${isMistake ? "✕ 間違い" : "△ 言ったこと"}　${growth.KINDS[remark.kind].title}`, `tag ${isMistake ? "bad" : "could"}`), said,
    el("p", isMistake ? "✓ 正しい言い方" : "✓ もっと良い言い方", "tag right"), better, el("p", remark.why, "why"), ...repeatTools(remark), pair);
  prepareVoices(deck.slice(0, 2).map(r => r.better));
}

/** 声でくり返した文を、お手本と比べる。 */
function checked(remark, words) {
  const yours = el("p", "", "yours");
  yours.append(el("small", "聞き取った英語"), words);
  if (remark.part) return [yours];   // 一部だけの例（仮の採点のもの）は、文全体と比べられない
  const { text, near, missed } = markMissing(words, remark.better), isRight = !missed && near >= 0.8, result = el("p", isRight ? "◎ お手本どおりに言えました" : "", isRight ? "verdict" : "again");
  if (!isRight) result.append(el("small", near >= 0.8 ? "あと少し。色の付いたところを、もう一度" : "色の付いたところを、もう一度"), text);
  return [yours, result];
}

// ---- サマリー ----
const view = { unit: "week", back: 0 };
const advising = { isBusy: false, tried: "", isTouched: false };   // 言い換えを AI に頼んでいる様子。tried: 最後に頼んだときの、一番新しい練習の id
function drawTrends() { view.back = 0; drawEffort(); drawHabits(); drawLanguage(); refreshAdvice(); }

/** よくある間違いの順位と、種類ごとの克服のしかた・練習。 */
function drawHabits() {
  const { calls, habits: list, total } = growth.analysis(), [worst] = list;
  $("habitsNow").textContent = worst ? `最近${calls}回で${total}か所` : "";
  $("habits").replaceChildren(...(worst ? list.slice(0, 5).map((h, i) => {
    const d = el("details", "", "fix"), row = el("summary", "", "habit");
    row.append(el("i", String(i + 1)), el("b", h.title), el("span", `${h.count}回`), bar(h.count / worst.count * 100));
    d.append(row, overcome(h));
    return d;
  }) : [el("p", calls ? "まだ、間違いの記録はありません。" : "電話か会議の練習をすると、ここに出ます。", "soft")]));
}

/** 1つの間違いの、克服のしかた（コツ → 話す前に → 次の練習で）と、自分の例と、練習。 */
function overcome(habit) {
  const { tip, steps, list } = drill(habit.title), body = el("div", "", "fix-body"), how = el("ol", "", "how"), box = el("div", "", "drill");
  // 自分の間違いは、新しいものから。同じ文は1回だけ出す。
  const mine = [...new Map(habit.list.filter(r => !r.part).toReversed().map(r => [r.better.toLowerCase(), r])).values()];
  how.append(...["コツ", "話す前に", "次の練習で"].map((title, i) => {
    const li = el("li"), text = [tip || habit.tip, ...steps][i];
    li.append(el("b", title), el("span", text));
    return text ? li : "";
  }).filter(Boolean));
  body.append(el("h3", "克服のしかた"), how);
  if (mine.length) {
    const said = el("p", "", "said"), better = el("p", "", "better");
    said.append(markSaid(mine[0]));
    better.append("→ ", markBetter(mine[0]));
    body.append(el("h3", "あなたの例"), said, better);
  }
  // 選ぶ問題は例題から3つ。言い直す問題は、自分の間違いを先にして3つ。
  const questions = [...list.map(remark => ({ remark, isChoice: true })), ...[...mine, ...list].slice(0, 3).map(remark => ({ remark }))];
  const begin = () => drawDrill(box, questions, 0, 0, begin);
  const start = button("練習を始める", "primary", begin);
  if (questions.length) {
    start.setAttribute("aria-label", `${habit.title}の練習を始める`);
    box.append(el("p", `正しい文を選ぶ → 声で言い直す（全${questions.length}問）`, "note"), start);
    body.append(el("h3", "克服する練習"), box);
  }
  return body;
}
/** 練習の1問。サマリーの中で、そのまま進める。 */
function drawDrill(box, questions, at, right, again) {
  stopListening();
  stopSaying();
  const count = el("p", "", "deck-count"), face = el("div", "", "flash");
  box.replaceChildren(count, face);
  box.setAttribute("aria-live", "polite");
  if (at === questions.length) {
    count.append(el("span", "おつかれさまでした"));
    face.append(el("p", `${questions.length}問中 ${right}問、1回でできました`, "sentence"), el("p", "次の電話か会議で、1回使ってみましょう。", "why"), button("もう一度練習する", "secondary", again));
    drawHome();
    return;
  }
  const { remark, isChoice } = questions[at], next = isRight => {
    const go = button(at + 1 < questions.length ? "次へ" : "終わる", "primary", () => {
      drawDrill(box, questions, at + 1, right + isRight, again);
      box.scrollIntoView({ block: "nearest" });
      box.querySelector("button")?.focus({ preventScroll: true });
    });
    return go;
  };
  count.append(el("span", `${at + 1} / ${questions.length} 問　${isChoice ? "選ぶ" : "言い直す"}`));
  if (remark.scene) face.append(el("p", remark.scene, "scene"));
  (isChoice ? askChoice : askAgain)(face, remark, next);
  prepareVoices(questions.slice(at, at + 2).filter(q => !q.isChoice).map(q => q.remark.better));
}
/** 正しい文を、2つから選ぶ。 */
function askChoice(face, remark, next) {
  const options = el("div", "", "options"), list = Math.random() < 0.5 ? [remark.said, remark.better] : [remark.better, remark.said];
  options.append(...list.map(text => button(text, "option", () => {
    const isRight = text === remark.better, better = el("p", "", "sentence"), go = next(isRight);
    if (isRight) playDone();
    for (const b of options.children) { b.disabled = true; b.classList.add(b.textContent === remark.better ? "right" : "wrong"); }
    better.append(markBetter(remark));
    face.append(el("p", isRight ? "◎ 正解です" : "✕ 正しいのは、こちらです", isRight ? "verdict" : "tag bad"), ...(isRight ? [] : [better]), go);
    go.focus({ preventScroll: true });
  })));
  face.append(el("p", `「${remark.why}」`, "sentence small"), el("p", "正しい、仕事に合う言い方はどちらですか。", "why"), options);
}
/** まず自分で言い直してもらい、そのあとに直した文を見せる。 */
function askAgain(face, remark, next) {
  const said = el("p", "", "said"), heard = el("div", "", "heard"), ask = el("div"), tools = el("div", "", "pair");
  said.append(markSaid(remark));
  heard.setAttribute("role", "status");
  const reveal = (...result) => {
    const isRight = result.some(n => n.className === "verdict"), better = el("p", "", "sentence"), go = next(isRight);
    if (isRight) playDone();
    better.append(markBetter(remark));
    growth.practised();
    ask.replaceChildren(...result, el("p", "✓ 直した文", "tag right"), better, el("p", remark.why, "why"), ...repeatTools(remark, playDone), go);
    go.focus({ preventScroll: true });
  };
  tools.append(button("答えを見る", "secondary", () => { stopListening(); reveal(); }), ...(canListen ? [speakButton("声で言い直す", "もう一度話す", heard, words => reveal(...checked(remark, words)))] : []));
  ask.append(el("p", remark.isSample ? `「${remark.why}」と伝わるように、言い直してみましょう。` : "正しい英語に、言い直してみましょう。", "why"), tools, heard);
  face.append(el("p", remark.isSample ? "例題" : "あなたの間違い", `tag ${remark.isSample ? "" : "bad"}`), said, ask);
}

/** 週・月ごとの取り組み。 */
function drawEffort() {
  const isWeek = view.unit === "week", now = growth.period(view.unit, view.back), before = growth.period(view.unit, view.back + 1), run = growth.streak();
  const units = el("div", "", "segments"), days = now.days, dateOf = d => `${d.getMonth() + 1}/${d.getDate()}`;
  for (const [unit, title] of [["week", "週"], ["month", "月"]]) {
    const b = button(title, "", () => { Object.assign(view, { unit, back: 0 }); drawEffort(); });
    b.setAttribute("aria-pressed", unit === view.unit);
    units.append(b);
  }
  const move = (text, label, step, isOff) => { const b = button(text, "move", () => { view.back += step; drawEffort(); }); b.setAttribute("aria-label", label); b.disabled = isOff; return b; };
  const nav = el("div", "", "period");
  nav.append(move("‹", "前へ", 1, false), el("b", isWeek ? `${["今週", "先週"][view.back] ?? ""} ${dateOf(days[0].date)}〜${dateOf(days.at(-1).date)}` : `${days[0].date.getFullYear()}年${days[0].date.getMonth() + 1}月`), move("›", "次へ", -1, !view.back));

  const than = isWeek ? "前の週" : "前の月", was = (old, unit) => `${than}は ${old}${unit}`;
  const tiles = el("div", "", "stats four");
  for (const [title, value, unit, note] of [["練習", now.calls, "回", was(before.calls, "回")], ["平均点", now.average ?? "–", now.average === null ? "" : "点", before.average === null ? "" : was(before.average, "点")],
    ["話した時間", now.minutes, "分", was(before.minutes, "分")], ["話した英語", now.words, "語", was(before.words, "語")]]) {
    const d = el("div"), number = el("strong", String(value));
    number.append(el("small", unit));
    d.append(el("span", title), number, el("small", note));
    tiles.append(d);
  }
  const streak = el("div", "", "streak wide-streak"), mark = el("p");
  mark.append(icon("flame"), el("b", `${run.now}日連続`), el("span", `最長 ${run.longest}日`), el("span", `${isWeek ? "この週" : "この月"}の練習 ${now.activeDays}日`), el("span", `復習 ${now.reviews}枚`));
  streak.append(mark);
  const split = list => Object.entries(growth.NAMES).map(([kind, name]) => `${name}${list.filter(r => r.kind === kind).length}回`).join("・");
  const chart = bars(days.map((d, i) => ({ value: d.calls.length, isToday: d.isToday, isFuture: d.isFuture, title: `${dateOf(d.date)} ${split(d.calls)}`, label: isWeek ? "月火水木金土日"[i] : i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : "" })));
  $("effort").replaceChildren(streak, units, nav, ...(now.calls ? [el("p", `練習の回数　${split(days.flatMap(d => d.calls))}`, "note"), chart] : [el("p", `${isWeek ? "この週" : "この月"}の練習は${view.back ? "ありません" : "、まだありません"}。`, "soft empty")]), tiles);
}

/** レベルアップのための表現。 */
function drawLanguage() {
  advising.isTouched = false;
  drawShapes(habits.study());   // 練習の記録がなくても、定番のものを出す
}
$("shapes").onclick = () => { advising.isTouched = true; };

/** 言い換えと、意識して使う表現。使った回数の少ないものから、いつも3つずつ、1つ1行にして、開くと声に出して練習できる。 */
function drawShapes({ structures }) {
  const next = structures.slice(0, 3), swaps = habits.swaps(), parts = [];
  const row = (name, side, english, notes, others = []) => {
    const d = el("details", "", "fix"), head = el("summary", "", "shape-row"), body = el("div", "", "fix-body"), better = el("p", "", "shape-english");
    better.append(markCore(english));
    head.append(...name, el("span", side));
    body.append(better, ...notes.filter(Boolean).map(t => el("p", t, "note")));
    if (others.length) {
      const list = el("ul", "", "others");
      list.append(...others.map(o => { const li = el("li"); li.append(el("b", o.english), el("span", o.japanese)); return li; }));
      body.append(el("p", "ほかの言い方", "others-title"), list);
    }
    body.append(...repeatTools({ better: english.replace(/[{}]/g, "") }));
    d.append(head, body);
    return d;
  };
  if (swaps.length) parts.push(el("h3", "言い換えてみよう"), ...swaps.map(u => row([el("s", u.habit), el("b", u.phrase)], u.count ? `${u.count}回使用` : "", u.better, [u.japanese, u.why], u.others)));
  if (next.length) parts.push(el("h3", "意識して使ってみよう"), ...next.map(g => row([el("b", g.name)], g.count ? `${g.count}回` : "未使用", g.english, [g.japanese, g.when])));
  $("shapes").replaceChildren(...parts);
}

/** 前に頼んだあとに練習が増えていたら、自分の文に合う言い換えを AI に頼み直す。失敗したら前のものか定番の言い換えを出したままにして、次の練習が増えるまで頼まない。 */
async function refreshAdvice() {
  const newest = growth.all().at(-1)?.id, key = $("key").value.trim();
  if (advising.isBusy || !habits.newCalls() || !key || advising.tried === newest) return;
  Object.assign(advising, { isBusy: true, tried: newest });
  try {
    await habits.askAdvice(key);
    if (!advising.isTouched) drawLanguage();   // 練習の途中なら、次に開いたときに入れ替える
  } catch { /* 言い換えは、定番のものだけでも出ている */ }
  advising.isBusy = false;
}

goHome();
refreshWork();

// 起動の画面は、見え始めてから SPLASH の間は出す。すぐ消すと、ちらついて見えるため
const SPLASH = 1200, FADE = 300;   // ミリ秒
const shownAt = performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? performance.now();
setTimeout(() => {
  $("splash").classList.add("done");
  setTimeout(() => $("splash").remove(), FADE);
}, Math.max(0, shownAt + SPLASH - performance.now()));
