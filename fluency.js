// 話し方の流れを、通話中の音から測る。文字からは分からない「間」と「速さ」を点数に入れるため。
const JOIN = 700;      // これより短い途切れは、続けて話しているとみなす（ミリ秒）
const FILLERS = /\b(um+|uh+|er+|erm|hmm+|ah+)\b/gi;

export class Flow {
  speech = 0;          // 声が出ていた時間（ミリ秒）
  delays = [];         // 相手が話し終えてから、話し始めるまで（秒）
  #last = -Infinity;
  #partnerEnd = null;

  partnerSpeaking(now) { this.#partnerEnd = now; }
  voice(now) {
    if (now - this.#last < JOIN) this.speech += now - this.#last;
    this.#last = now;
    if (this.#partnerEnd !== null) { this.delays.push((now - this.#partnerEnd) / 1000); this.#partnerEnd = null; }
  }
  /** 保留の間は、返事までの間に数えない。 */
  hold() { this.#partnerEnd = null; }
  /** 黙っていたので、相手がもう一度声をかけた。 */
  silent(seconds) { this.delays.push(seconds); this.#partnerEnd = null; }
}

const step = (value, limits) => 5 - limits.filter(limit => value < limit).length;
const middle = list => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)];

/** 1つ5点までの3項目を合わせて、15点満点にする。測れなかった項目は、ほかの平均で埋める。 */
export function measure(flow, turns) {
  const said = turns.map(t => t.user).filter(Boolean), text = said.join(" ");
  const words = text.split(/\s+/).filter(Boolean).length, fillers = (text.match(FILLERS) ?? []).length;
  const speed = flow.speech >= 5000 ? Math.round(words / (flow.speech / 60000)) : null;
  const delay = flow.delays.length ? middle(flow.delays) : null;
  const length = said.length ? words / said.length : 0;

  // 採点の内訳に出すので、項目ごとの点と、満点の目安も残す。
  const checks = [{ got: step(length, [3, 5, 7, 10]), text: `1回の発言は平均${Math.round(length)}語。10語以上で満点です。` }];
  if (speed !== null) checks.push({ got: step(speed, [45, 65, 85, 110]), text: `話す速さは1分に${speed}語。110語以上で満点です。` });
  if (delay !== null) checks.push({ got: step(-delay, [-4.5, -3, -2, -1.2]), text: `返事までの間は${delay.toFixed(1)}秒。1.2秒以内で満点です。` });
  const parts = checks.map(c => c.got), hesitation = Math.min(3, Math.floor(fillers / 3));
  const points = parts.reduce((a, b) => a + b, 0) / parts.length * 3 - hesitation;

  const facts = [speed !== null && `話す速さ ${speed}語/分`, delay !== null && `返事までの間 ${delay.toFixed(1)}秒`,
    `1回の発言 ${Math.round(length)}語`, fillers && `言いよどみ ${fillers}回`].filter(Boolean).join("、");
  const weakest = Math.min(...parts);
  const tip = weakest >= 4 ? "間を空けすぎずに、まとまった長さで話せています。"
    : parts[0] === weakest ? "ひと言で終わらせず、理由か次の質問を1つ足しましょう。"
    : delay !== null && step(-delay, [-4.5, -3, -2, -1.2]) === weakest ? "すぐ答えられないときは、Let me see. や Let me check. で間をつなぎましょう。"
    : "単語ごとに止まらず、短いまとまりで続けて言う練習をしましょう。";
  const stats = [["speed", "話す速さ", speed, "語/分"], ["pause", "返事までの間", delay?.toFixed(1), "秒"], ["length", "1回の発言", Math.round(length), "語"]]
    .filter(([, , value]) => value !== null && value !== undefined).map(([icon, title, value, unit]) => ({ icon, title, value, unit }));
  return { points: Math.max(0, points), facts, tip, stats, checks, hesitation: hesitation && { minus: hesitation, text: `um や uh などの言いよどみが${fillers}回ありました。` } };
}
