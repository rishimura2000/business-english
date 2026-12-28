// 復習での音声入力。ブラウザの音声認識を使い、話し終えて1.5秒たつと自動で終わる。
import { stopSaying } from "./reader.js";

const Recognition = window.SpeechRecognition ?? window.webkitSpeechRecognition;
const DONE = 1500, NOTHING = 8000;
const REASONS = {
  "not-allowed": "マイクを使えません。アドレス欄の横から、このページのマイクを許可してください。",
  "service-not-allowed": "このブラウザでは音声入力を使えません。お手本に続けて、声に出してみてください。",
  "audio-capture": "マイクが見つかりません。",
  network: "音声認識につながりませんでした。インターネット接続を確かめてください。",
};
export const canListen = Boolean(Recognition);

let stopCurrent = null;
export function stopListening() { stopCurrent?.(); }

/** on: { text(途中の文字), done(聞き取った文), failed(理由) }。done か failed のどちらかが1回だけ呼ばれる。 */
export function listen(on) {
  stopListening();
  stopSaying();   // お手本の声を聞き取らないようにする
  const recognition = new Recognition();
  let heard = "", timer, isOver = false;
  const end = tell => {
    if (isOver) return;
    isOver = true;
    clearTimeout(timer);
    stopCurrent = null;
    recognition.abort();
    tell?.();
  };
  const finish = () => end(() => heard ? on.done(heard) : on.failed("声を聞き取れませんでした。もう一度話してください。"));
  Object.assign(recognition, { lang: "en-US", continuous: true, interimResults: true });
  recognition.onresult = event => {
    if (isOver) return;
    heard = [...event.results].map(r => r[0].transcript.trim()).join(" ").trim();
    on.text(heard);
    clearTimeout(timer);
    timer = setTimeout(finish, DONE);
  };
  recognition.onerror = event => {
    if (event.error === "no-speech" || event.error === "aborted") finish();
    else end(() => on.failed(REASONS[event.error] ?? `音声入力が止まりました（${event.error}）。`));
  };
  recognition.onend = finish;
  timer = setTimeout(finish, NOTHING);
  stopCurrent = () => end();
  recognition.start();
  return { finish };
}
