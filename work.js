// 登録した仕事の内容から、電話と会議の場面を AI に作ってもらう。内容も場面も、このブラウザの中にだけ残る。
// 仕事の内容は共通で、場面は電話（call）と会議（meeting）で別に作る。頼み方の違いは plans.js にある。
//
// 一度に多くを頼むと、時間切れになったり内容が薄まったりするので、小さく分ける。
// 1. PLAN：仕事を読み取り、3件ずつ場面を決める。ここまでで練習できる  2. DETAIL：2件ずつ、フレーズや細かい設定を足す
import { request } from "./gemini.js";
import { load, store as keep } from "./store.js";
import { KINDS, ICONS, object, isText, pairs, or } from "./plans.js";

const VERSION = 3, COUNT = 6, PLAN_SIZE = 3, DETAIL_SIZE = 2;
const PATIENT = { wait: 20000, limit: 150000 };
export const FIELDS = ["job", "products", "clients", "topics", "company"];
// saved: { profile, understanding: AI が読み取った仕事, sets: { call, meeting } } それぞれに、AI が作った場面 scenarios と、これまでの題名 past
// 場面には、作ったときの仕事の内容 madeFor、作った日 madeOn、細かい設定まで済んだか isDetailed を付ける
const empty = () => ({ call: { scenarios: [], past: [] }, meeting: { scenarios: [], past: [] } });
const saved = { profile: {}, understanding: null, sets: empty(), ...load("work", {}) };
const store = () => keep("work", saved);

export const profile = () => saved.profile;
export const understanding = () => saved.understanding;
export function setProfile(values) {
  saved.profile = Object.fromEntries(FIELDS.map(f => [f, (values[f] ?? "").trim()]));
  if (!saved.profile.job) Object.assign(saved, { understanding: null, sets: empty() });
  store();
}
const realQuestions = p => (p.topics ?? "").split(/\n+/).map(q => q.replace(/^\s*(?:[・•\-*]|\d+[.)、．](?!\d))\s*/, "").trim()).filter(Boolean).slice(0, 18);
const describe = p => [["Job", p.job], ["Products and services", p.products], ["Clients and contacts", p.clients], ["Questions and problems in real calls and meetings", realQuestions(p).join(" / ")]]
  .filter(([, text]) => text).map(([label, text]) => `${label}: ${text}`).join("\n");
/** 相手に伝える、自分の仕事。 */
export const summary = () => saved.profile.job ? describe(saved.profile).replace(/[<>]/g, "") : "";

const today = () => new Date().toLocaleDateString("sv");
const fingerprint = () => `${VERSION}${JSON.stringify(saved.profile)}`;
/** そのまま使う場面。仕事の内容が変わったら全部、日付が変わったら練習済みのものを入れ替える。 */
const isFresh = (s, isPlayed) => s.madeFor === fingerprint() && (s.madeOn === today() || !isPlayed(s.id));
/** 新しくする場面があるか。細かい設定だけが残っている場合も含む。 */
export const needsUpdate = (kind, isPlayed) => Boolean(saved.profile.job) && (saved.sets[kind].scenarios.filter(s => isFresh(s, isPlayed)).length < COUNT || saved.sets[kind].scenarios.some(s => !s.isDetailed));
/** 全部の場面が、今の仕事の内容に合っているか。 */
export const isCurrent = kind => saved.sets[kind].scenarios.length >= COUNT && saved.sets[kind].scenarios.every(s => s.madeFor === fingerprint());

const text = { type: "string" }, list = items => ({ type: "array", items });

// ---- 2. フレーズと細かい設定を足す ----
const DETAIL = object({ calls: list(object({
  steps: list(text), facts: text, flow: list(text), twists: list(text), answers: list(object({ label: text, value: text })), closingPhrase: text, closingJapanese: text,
  items: list(object({ label: text, rule: text, fix: text, phrase: text, phraseJapanese: text, signs: list(list(text)) })),
})) });
const texts = v => Array.isArray(v) ? v.filter(isText) : [];

/** 細かい設定が届くまで使う、どの仕事にも合う設定。 */
const BASIC = {
  facts: "Keep to the details above. If you need another one, choose a realistic one and stay consistent.",
  flow: ["Explain your matter step by step, not all at once."], twists: ["Ask them to explain one point again more simply.", "Say you are in a hurry today."], answers: [],
  items: [
    { label: "質問に具体的に答えた", rule: "answered the other person's questions with concrete facts AND checked that the answer was enough = 2. Only one = 1.", fix: "数字や日付を入れて答え、Does that answer your question? と確かめましょう。",
      phrase: "{Does that answer your question}?", phraseJapanese: "ご質問への答えになっていますか。", signs: [["let me check", "it takes", "we can", "it will", "available", "it's", "we have"], ["does that", "is that", "anything else", "other questions"]] },
    { label: "相手の用件を確かめた", rule: "asked at least one question about the matter AND repeated it back correctly = 2. Only one = 1.", fix: "So, you need ..., is that right? と、自分の言葉で言い直して確かめましょう。",
      phrase: "{Let me make sure I understand}. You need ..., right?", phraseJapanese: "確認させてください。…が必要なのですね。", signs: [["could you", "can you tell", "may i ask", "what", "which", "when"], ["make sure", "you need", "you mean", "is that right", "so you", "correct"]] },
    { label: "いつまでに何をするか伝えた", rule: "said what they will do about the matter AND by when = 2. Only one = 1.", fix: "I'll send it by Friday. のように、期限まで言いましょう。",
      phrase: "{I'll get back to you by} tomorrow morning.", phraseJapanese: "明日の朝までに、ご連絡します。", signs: [["i'll", "i will", "we'll", "we will"], ["today", "tomorrow", "by ", "monday", "tuesday", "wednesday", "thursday", "friday", "this week"]] },
  ],
};

/** 決まった場面を、そのまま練習できる形にする。使えない返事なら null。 */
function draft(kind, call, madeFor) {
  if (!call || !isText(call.title) || !isText(call.matter) || !KINDS[kind].isUsable(call)) return null;
  const [closingPhrase, closingJapanese] = KINDS[kind].closing;
  const partner = or(call.partner, "お客様");
  return { ...BASIC, closingPhrase, closingJapanese, ...KINDS[kind].own(call), id: `work-${crypto.randomUUID()}`, madeFor, madeOn: today(), isDetailed: false,
    title: call.title.trim(), icon: ICONS.includes(call.icon) ? call.icon : "chat",
    me: or(call.me, "担当者"), partner, aim: or(call.aim, "相手の用件を解決する"), matter: call.matter, notes: texts(call.notes), questions: pairs(call.questions), steps: BASIC.items.map(i => i.label) };
}

/** 届いた細かい設定。項目が欠けていたら null。 */
function details(kind, call) {
  const [closingPhrase, closingJapanese] = KINDS[kind].closing;
  const items = (Array.isArray(call?.items) ? call.items : []).filter(i => i && ["label", "rule", "fix", "phrase", "phraseJapanese"].every(k => isText(i[k]))).slice(0, 3);
  if (items.length < 3) return null;
  return { isDetailed: true, facts: or(call.facts, BASIC.facts), flow: texts(call.flow), twists: texts(call.twists).length ? texts(call.twists) : BASIC.twists,
    steps: texts(call.steps).length ? texts(call.steps) : items.map(i => i.label), answers: (Array.isArray(call.answers) ? call.answers : []).filter(a => a && isText(a.label) && isText(a.value)),
    closingPhrase: or(call.closingPhrase, closingPhrase), closingJapanese: isText(call.closingPhrase) ? or(call.closingJapanese, "") : closingJapanese,
    // しるしの言葉がないときは、例文の長めの単語で代える。
    items: items.map(i => { const signs = (Array.isArray(i.signs) ? i.signs : []).map(texts).filter(s => s.length), own = i.phrase.match(/[a-z]{4,}/gi) ?? [i.phrase]; return { ...i, signs: [signs[0] ?? own, signs[1] ?? own] }; }) };
}

const listOf = raw => Array.isArray(raw) ? raw : Array.isArray(raw?.calls) ? raw.calls : [];

/** 場面を新しくする。できたものから保存して progress を呼ぶ。前の場面は、代わりができるまで残す。作る間に仕事の内容が変わったら true を返す。 */
export async function update(kind, key, isPlayed, all, progress) {
  const spec = KINDS[kind], set = () => saved.sets[kind], madeFor = fingerprint(), work = describe(saved.profile), questions = realQuestions(saved.profile);
  const old = new Set(set().scenarios.filter(s => all || !isFresh(s, isPlayed)).map(s => s.id));   // 入れ替える場面
  const isOutdated = () => madeFor !== fingerprint();
  let missing = COUNT - (set().scenarios.length - old.size);
  const rounds = Math.ceil(missing / PLAN_SIZE), isAll = missing === COUNT;

  for (let round = 0; missing > 0 && round < rounds + 1; round++) {
    const n = Math.min(PLAN_SIZE, missing);
    // 登録した質問は、回ごとに分けて渡す。一部だけの入れ替えなら、毎回選び直す。
    const mine = isAll ? questions.filter((_, i) => i % rounds === round) : questions.toSorted(() => Math.random() - 0.5).slice(0, 3 * n);
    const used = [...new Set([...set().scenarios.map(s => s.title), ...set().past])].slice(0, 30);
    const plan = await request(key, { system: spec.planFor(n), schema: spec.plan,
      text: `THE LEARNER'S WORK\n${work}\n\nREAL QUESTIONS\n${mine.map(q => `- ${q}`).join("\n") || "none"}\n\nALREADY USED TITLES\n${used.join("\n") || "none"}`,
      read(raw) {
        const calls = listOf(raw).map(c => draft(kind, c, madeFor)).filter(Boolean).slice(0, n);
        if (!calls.length) throw new Error();
        return { calls, understanding: raw.understanding };
      },
    }, PATIENT);
    if (isOutdated()) return true;
    if (isText(plan.understanding?.summary) && (round === 0 || !saved.understanding)) {
      saved.understanding = { summary: plan.understanding.summary, offers: texts(plan.understanding.offers), worries: texts(plan.understanding.worries) };
    }
    const fresh = set().scenarios.filter(s => !old.has(s.id)), rest = set().scenarios.filter(s => old.has(s.id));
    set().past = [...new Set([...rest.map(s => s.title), ...set().past])].slice(0, 30);
    set().scenarios = [...fresh, ...plan.calls, ...rest].slice(0, COUNT);
    missing -= plan.calls.length;
    store();
    progress();
  }

  const tried = new Set();
  for (;;) {
    const group = set().scenarios.filter(s => !s.isDetailed && s.madeFor === madeFor && !tried.has(s.id)).slice(0, DETAIL_SIZE);
    if (!group.length) return false;
    group.forEach(s => tried.add(s.id));
    const made = await request(key, { system: spec.details, schema: DETAIL,
      text: `THE LEARNER'S WORK\n${work}\n\n${spec.title}\n${group.map((s, k) => `${k + 1}. ${s.title}\nLearner: ${s.me}\nPartner: ${s.partner}\nSituation: ${spec.situation(s)}\nLearner's aim: ${s.aim}\nMatter: ${s.matter}\nLearner's notes: ${s.notes.join(" / ")}\nPartner's questions: ${s.questions.map(q => q.english || q.japanese).join(" / ")}`).join("\n\n")}`,
      read(raw) {
        const calls = group.map((_, k) => details(kind, listOf(raw)[k]));
        if (!calls.some(Boolean)) throw new Error();
        return calls;
      },
    }, PATIENT);
    if (isOutdated()) return true;
    group.forEach((s, k) => { const now = set().scenarios.find(o => o.id === s.id); if (now && made[k]) Object.assign(now, made[k]); });
    store();
    progress();
  }
}

/** AI が作った場面を、ほかの練習と同じ形にする。 */
export const scenarios = kind => saved.sets[kind].scenarios.map(c => KINDS[kind].scenario(c, saved.profile.company || "Aoba Training"));
