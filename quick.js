// AI を待たずに、決まりだけで出す仮の採点。AI の採点が届いたら置き換える。
import { RULES } from "./rules.js";

const sentences = text => (text.match(/[^.?!]+[.?!]*/g) ?? []).map(s => s.trim()).filter(Boolean);
const bare = s => s.replace(/[.?!,]+/g, " ").replace(/\s+/g, " ").trim();
const onlyLetters = text => text.toLowerCase().replace(/[^a-z]/g, "");

/** 1文字ずつ読み上げた部分（S, I, O ... / S-I-O ...）をつなげたもの。 */
function spelledOut(text) {
  return (text.match(/\b[a-z]\b(?:[\s,.\-]+(?:and\s+)?\b[a-z]\b){2,}/gi) ?? []).map(onlyLetters).join(" ");
}

const DIGITS = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9 };
/** "five five five, oh one four two" も "555-0142" も、続いた数字にする。 */
function digitRuns(text) {
  return text.toLowerCase()
    .replace(/\b(double|triple) (\w+)/g, (_, times, d) => Array(times === "double" ? 2 : 3).fill(d).join(" "))
    .replace(/\b(zero|oh|one|two|three|four|five|six|seven|eight|nine)\b/g, d => DIGITS[d])
    .replace(/(\d)[\s,.\-]+(?=\d)/g, "$1");
}

export function quickRaw(call, turns) {
  const said = turns.map(t => t.user.replace(/[\u2018\u2019]/g, "'")).filter(Boolean), all = said.join(" ");
  const talk = {
    all, opening: said.slice(0, 2).join(" "), ending: said.slice(-3).join(" "), turns: said.length,
    words: all.split(/\s+/).filter(Boolean).length,
    spelled: spelledOut(all), letters: onlyLetters(all), digits: digitRuns(all),
  };

  const mistakes = [], improvements = [], seen = new Set();
  for (const sentence of said.flatMap(sentences)) {
    for (const rule of RULES) {
      if (seen.has(rule) || !rule.form.test(bare(sentence))) continue;
      seen.add(rule);
      const item = { said: sentence, better: rule.better, why: rule.why, kind: rule.rude ? "polite" : "grammar",
        severity: rule.rude >= 5 ? "major" : "minor", part: rule.form.exec(bare(sentence))[0] };
      (rule.rude && rule.rude < 5 ? improvements : mistakes).push(item);
    }
  }
  const { items } = call.scenario, raw = { mistakes: mistakes.slice(0, 8), improvements: improvements.slice(0, 4) };
  for (const item of items) raw[item.key] = item.test(talk, call);
  return raw;
}
