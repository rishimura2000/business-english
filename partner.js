// 相手のなまりと、まわりの音。どの練習にも組み合わせられる。
const pick = list => list[Math.floor(Math.random() * list.length)];

// language は Gemini Live が公式に対応している地域の英語。
export const ACCENTS = {
  standard: { title: "標準" },
  india: { title: "インド", accent: "Indian English", from: "Chennai", people: [
    { name: "Priya Raghunathan", say: "PREE-yah rah-goo-NAH-than", voice: "Aoede", language: "en-IN" }, { name: "Arjun Venkatesh", say: "AR-joon ven-kah-TAYSH", voice: "Charon", language: "en-IN" }] },
  singapore: { title: "シンガポール", accent: "Singaporean English", from: "Singapore", people: [
    { name: "Tan Wei Ling", say: "tahn way LING", voice: "Kore", language: "en-SG" }, { name: "Marcus Lim", say: "MAR-kus LIM", voice: "Puck", language: "en-SG" }] },
  nigeria: { title: "ナイジェリア", accent: "Nigerian English", from: "Lagos", people: [
    { name: "Ngozi Adeyemi", say: "n-GOH-zee ah-deh-YEH-mee", voice: "Leda", language: "en-NG" }, { name: "Daniel Okafor", say: "DAN-yel oh-KAH-for", voice: "Orus", language: "en-NG" }] },
  britain: { title: "イギリス", accent: "Northern English, from Yorkshire", from: "Leeds", people: [
    { name: "Hannah Clarke", say: "HAN-nah KLARK", voice: "Leda", language: "en-GB" }, { name: "Callum Birtwistle", say: "KAL-um BURT-wiss-ul", voice: "Puck", language: "en-GB" }] },
  australia: { title: "オーストラリア", accent: "broad Australian English", from: "Brisbane", people: [
    { name: "Imogen Walsh", say: "IM-oh-jen WOLSH", voice: "Kore", language: "en-AU" }, { name: "Lachlan Murray", say: "LOK-lan MUH-ree", voice: "Orus", language: "en-AU" }] },
};
const PLACES = {
  quiet: { title: "静か" },
  cafe: { title: "カフェ", scene: "You are in a crowded cafe with loud chatter around you." },
  street: { title: "街なか", scene: "You are walking along a busy street with heavy traffic." },
  office: { title: "コールセンター", scene: "You are in a loud open office where many people are on the phone." },
  line: { title: "電波が悪い", scene: "Your phone signal is weak, so the line crackles and some of your words drop out." },
};

/** 会議では、街なかは使わず、呼び方も少し変える。 */
const MEETING_PLACES = { quiet: PLACES.quiet, cafe: PLACES.cafe,
  office: { title: "オフィス", scene: "You are in a loud open office where many people are talking." },
  line: { title: "回線が悪い", scene: "Your internet connection is weak, so your voice crackles and some of your words drop out." } };
export const placesOf = kind => kind === "meeting" ? MEETING_PLACES : PLACES;

/** "random" なら、標準と静か以外から選ぶ。 */
export function choose(accent, place, kind) {
  const places = placesOf(kind);
  const any = (chosen, all) => chosen === "random" ? pick(Object.keys(all).slice(1)) : chosen;
  const a = any(accent, ACCENTS), p = any(place, places);
  return { kind, accent: a, place: p, people: ACCENTS[a].people, isHard: a !== "standard" || p !== "quiet",
    label: [a !== "standard" && `${ACCENTS[a].title}のなまり`, p !== "quiet" && places[p].title].filter(Boolean).join("・") };
}

/** 相手役への指示。 */
export function manner({ kind, accent, place }) {
  const a = ACCENTS[accent], p = placesOf(kind)[place];
  return [
    a.accent && `- You are from ${a.from}. Speak English with a strong, authentic ${a.accent} accent in every sentence, from the first word to the last. Keep its real rhythm, intonation, vowels and consonants, and never drift into an American or neutral accent. Your business English is fluent and correct. Never act like a caricature or make fun of the accent.`,
    p.scene && `- ${p.scene} Now and then mishear a word and ask them to say it again, or mention the noise briefly.`,
    (a.accent || p.scene) && "- If they ask you to repeat, slow down, speak up or spell something, do it willingly, and say it a little more clearly that time only.",
  ].filter(Boolean).join("\n");
}

/** 聞き取りにくいときで使うフレーズ。 */
export const HARD_PHRASES = [
  { say: ["I'm sorry, {could you say that again}, please?", "すみません、もう一度おっしゃっていただけますか。"] },
  { say: ["{It's a little hard to hear you}. Could you speak up a bit?", "お声が少し聞き取りにくいです。もう少し大きな声でお願いできますか。"] },
];
