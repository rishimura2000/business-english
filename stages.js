// 電話の画面と、会議の画面。会話の進め方は app.js が受け持ち、ここは見た目・音・相手への合図だけを受け持つ。
//
// どちらも同じ形: page 画面の id  voice 相手の声の音域  first・silence 黙っていると声をかけるまでの秒数  wrapUp 残りが何秒で切り上げるか
// ended 終わった理由の言葉  cues 相手への合図  prepare・enter・start・draw・end 準備・入る・始まる・進む・終わる
const $ = id => document.getElementById(id);
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
/** 画面の中の、共通のボタンや欄。 */
export const part = (stage, selector) => $(stage.page).querySelector(selector);
export const press = (stage, name, isOn) => part(stage, `[data-do=${name}]`).setAttribute("aria-pressed", isOn);

async function tone(c, name, loop = false) {
  const data = await (await fetch(`tone-${name}.m4a`)).arrayBuffer();
  const source = new AudioBufferSourceNode(c.speaker, { buffer: await c.speaker.decodeAudioData(data), loop });
  source.connect(c.speaker.destination);
  return source;
}
/** 会議の、参加と退出の合図の音。 */
function chime(c, notes) {
  notes.forEach((frequency, i) => {
    const at = c.speaker.currentTime + i * 0.14, volume = new GainNode(c.speaker, { gain: 0 }), note = new OscillatorNode(c.speaker, { frequency });
    volume.gain.setValueAtTime(0.12, at);
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 0.35);
    note.connect(volume).connect(c.speaker.destination);
    note.start(at); note.stop(at + 0.35);
  });
}

export const phone = {
  page: "call", voice: [280, 3600], first: 5, silence: 8, wrapUp: 45,
  ended: { time: "5分たったので、通話を終えました。", left: "相手が先に電話を切りました。" },
  cues: { wrapUp: "You have to go to a meeting now. Politely say so and end the call", giveUp: "Still nobody answers. Say you will call back another time, and goodbye", nobody: "The call is connected but nobody has said anything",
    pickedUp: "They have picked up the phone but have not spoken yet. Say a short, natural hello now, then wait for them to speak", answered: "They have picked up the phone and spoken. Reply to them now" },
  async prepare(c) { c.ring = await tone(c, c.scenario.partnerLeads ? "incoming" : "ringback", true); },
  /** 受けるときは応答を待ち、かけるときは呼び出し音のあとに相手が出る。 */
  enter(c, talk, giveUp) {
    const { partnerLeads, screenName } = c.scenario;
    $("callState").textContent = partnerLeads ? "着信中" : "呼び出し中";
    $("callName").textContent = screenName;
    part(phone, ".timer").hidden = part(phone, ".captions").hidden = part(phone, ".memo").hidden = $("tools").hidden = true;
    $("ringing").hidden = !partnerLeads;
    $("talking").hidden = partnerLeads;
    for (const name of ["mute", "hold", "captions", "memo"]) press(phone, name, false);
    c.ring.start();
    $("answer").onclick = talk;
    $("decline").onclick = () => giveUp("");
    c.waiting = partnerLeads ? setTimeout(() => giveUp("電話に出なかったので、切れました。"), 30000) : setTimeout(talk, 4000 + Math.random() * 3000);
  },
  async start(c) {
    c.ring.stop();
    $("callState").textContent = "通話中";
    part(phone, "[data-do=hold]").textContent = "保留";
    part(phone, ".timer").textContent = "0:00";
    part(phone, ".timer").hidden = part(phone, ".memo").hidden = $("talking").hidden = $("tools").hidden = false;
    press(phone, "memo", true);
    $("ringing").hidden = true;
    if (c.scenario.partnerLeads) return;   // 受けるときは自分がすぐ話すので、つながった音は鳴らさない（マイクが拾って、自分の声と間違える）
    c.live.direct("The phone rang and you have just picked it up. Say your short phone greeting now");
    (await tone(c, "connect")).start();
  },
  draw(c, seconds, level) {
    part(phone, ".timer").textContent = clock(seconds);
    $("avatar").style.setProperty("--level", level);
  },
  hold(isOn) {
    part(phone, "[data-do=hold]").textContent = isOn ? "保留を解除" : "保留";
    $("callState").textContent = isOn ? "保留中" : "通話中";
  },
  async end(c) { $("callState").textContent = "通話終了"; (await tone(c, "hangup")).start(); },
};

export const room = {
  page: "room", voice: [80, 9000], first: 7, silence: 10, wrapUp: 60,
  ended: { time: "時間になったので、会議を終えました。", left: "相手が先に退出しました。" },
  cues: { wrapUp: "One minute is left. Say that time is nearly up and move to the next steps, so that you can both finish on time", giveUp: "Still no answer. Say you will set up another meeting, and goodbye", nobody: "The meeting has started but nobody has said anything" },
  prepare() {},
  /** 会議の部屋に入る。少し待つと、相手が参加する。 */
  enter(c, talk) {
    const { name, company } = c.caller;
    $("roomTitle").textContent = c.scenario.title;
    $("roomState").textContent = "相手を待っています";
    $("partnerName").textContent = name;
    $("partnerRole").textContent = company;
    $("partnerFace").textContent = name.split(" ").map(w => w[0]).join("").slice(0, 2);
    $("partnerTile").classList.add("absent");
    part(room, ".timer").textContent = clock(c.limit);
    $("myState").textContent = "";
    part(room, ".captions").hidden = true;
    part(room, ".memo").hidden = false;
    for (const [name, isOn] of [["mute", false], ["captions", false], ["memo", true]]) press(room, name, isOn);
    c.waiting = setTimeout(talk, 2000);
  },
  start(c) {
    $("roomState").textContent = c.scenario.partnerLeads ? "相手が進めます" : "あなたが進めます";
    $("partnerTile").classList.remove("absent");
    chime(c, [523, 784]);
    c.live.direct(c.scenario.partnerLeads ? "You have both joined the meeting. Greet the other person now" : "You have both joined the meeting. Say a short hello now, then let them lead");
  },
  draw(c, seconds, level) {
    part(room, ".timer").textContent = clock(Math.max(0, c.limit - seconds));
    $("partnerTile").style.setProperty("--level", level);
  },
  mine(level) { $("myTile").style.setProperty("--level", level); },
  mute(isOn) { $("myState").textContent = isOn ? "ミュート中" : ""; },
  end(c) { $("roomState").textContent = "会議終了"; chime(c, [784, 523]); },
};
