// 記録をファイルに書き出し、別の住所や別のブラウザで読み込む。APIキーは入れない。
import { load, restore } from "./store.js";

const APP = "business-english", VERSION = 1;
const isObject = v => typeof v === "object" && v !== null && !Array.isArray(v), isText = v => typeof v === "string";
const isCounts = v => isObject(v) && Object.values(v).every(Number.isFinite);
const isRecord = r => isObject(r) && isText(r.id) && isText(r.scenario) && Number.isFinite(r.at) && Number.isFinite(r.score) && isObject(r.parts)
  && Array.isArray(r.remarks) && r.remarks.every(m => isObject(m) && isText(m.said) && isText(m.better)) && (r.said === undefined || (Array.isArray(r.said) && r.said.every(isText)));
const isWork = v => isObject(v) && isObject(v.profile) && isObject(v.sets) && ["call", "meeting"].every(kind => Array.isArray(v.sets[kind]?.scenarios) && Array.isArray(v.sets[kind].past));

/** 書き出すものと、読み込んでよい形。ここにないものは、書き出しも読み込みもしない。 */
const ITEMS = {
  records: v => Array.isArray(v) && v.every(isRecord),
  reviews: isCounts, days: isCounts, quick: isObject,
  work: isWork, habit: isObject,
  advice: v => isObject(v) && Array.isArray(v.basedOn),
  look: isText, mode: isText,
};

export function backupFile() {
  const data = Object.fromEntries(Object.keys(ITEMS).map(name => [name, load(name, null)]).filter(([, value]) => value !== null));
  return JSON.stringify({ app: APP, version: VERSION, at: Date.now(), data });
}
/** ファイルの中身を確かめて返す。このアプリの記録でないか、壊れていれば null。 */
export function readBackup(text) {
  let file;
  try { file = JSON.parse(text); } catch { return null; }
  if (!isObject(file) || file.app !== APP || file.version !== VERSION || !Number.isFinite(file.at) || !isObject(file.data) || !file.data.records) return null;
  const data = {};
  for (const [name, isRight] of Object.entries(ITEMS)) {
    const value = file.data[name] ?? null;
    if (value !== null && !isRight(value)) return null;
    data[name] = value;
  }
  return { at: file.at, count: data.records.length, data };
}
/** 今の記録と置き換える。保存しきれなければ、元のまま false を返す。 */
export const useBackup = backup => restore(backup.data);
