// このブラウザへの保存。電話用・会議用に分かれていたアプリの記録は、最初に開いたときに1回だけ合わせて引き継ぐ。
// 引き継ぐのは、同じ住所（公開版どうし）にある記録だけ。元の記録は消さない。
const placeOf = name => `all.${name}.v1`;
export function load(name, empty) { return read(placeOf(name)) ?? empty; }
export function store(name, value) { try { localStorage.setItem(placeOf(name), JSON.stringify(value)); } catch { /* 保存できなくても、画面を閉じるまでは使える */ } }
/** まとめて置き換える。null のものは消す。途中で保存できなくなったら、全部を元に戻して false を返す。 */
export function restore(values) {
  const names = Object.keys(values), before = {};
  const put = (name, text) => text === null ? localStorage.removeItem(placeOf(name)) : localStorage.setItem(placeOf(name), text);
  try {
    for (const name of names) before[name] = localStorage.getItem(placeOf(name));
    for (const name of names) put(name, values[name] === null ? null : JSON.stringify(values[name]));
    return true;
  } catch {
    try { for (const name of names) put(name, null); for (const name of names) put(name, before[name] ?? null); } catch { /* 保存できないブラウザ */ }
    return false;
  }
}
function read(place) { try { return JSON.parse(localStorage.getItem(place)); } catch { return null; } }

/** 前のアプリの記録を合わせる。phone・meeting は、名前から前の値を読む関数。 */
export function merge(phone, meeting) {
  const from = (name, empty) => [phone(name) ?? empty, meeting(name) ?? empty];
  const [calls, meetings] = from("records", []), [works, rooms] = from("work", {}), plans = from("habit", {}), advice = from("advice", null).filter(Boolean);
  const sum = (name, join) => { const [a, b] = from(name, {}), all = { ...a }; for (const [key, n] of Object.entries(b)) all[key] = key in all ? join(all[key], n) : n; return all; };
  const setOf = ({ scenarios = [], past = [] }) => ({ scenarios, past }), main = works.profile?.job ? works : rooms;
  return {
    records: [...calls.map(r => ({ ...r, kind: "call" })), ...meetings.map(r => ({ ...r, kind: "meeting", scenario: r.scenario === "free" ? "m-free" : r.scenario }))].sort((a, b) => a.at - b.at),
    reviews: sum("reviews", Math.max), days: sum("days", (a, b) => a + b), quick: sum("quick", () => 1),
    work: { profile: main.profile ?? {}, understanding: main.understanding ?? null, sets: { call: setOf(works), meeting: setOf(rooms) } },
    habit: plans.find(p => p.isSet) ?? {}, advice: advice.sort((a, b) => b.at - a.at)[0] ?? null,
  };
}
if (load("records", null) === null) {
  for (const [name, value] of Object.entries(merge(name => read(`call.${name}.v1`), name => read(`${name}.v1`)))) store(name, value);
}
