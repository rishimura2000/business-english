// 電話と会議の違いを1か所にまとめる。ほかの部分は、ここを見て同じ動きをする。
import * as calls from "./calls.js";
import * as meetings from "./meetings.js";
import { phone, room } from "./stages.js";

// sides・ended・begin: [相手から始まる, 自分から始まる]。相手から始まるのは、電話なら受けるとき、会議なら相手が進めるとき
export const MODES = {
  call: { kind: "call", name: "電話", icon: "phone", stage: phone, ...calls,
    sides: [["電話を受ける", "receive"], ["電話をかける", "dial"]], sidesLabel: "電話の向き", ended: ["受けた電話", "かけた電話"], begin: ["電話を待つ", "電話をかける"],
    way: "way", manner: "相手の話し方・まわりの音", record: "通話の記録" },
  meeting: { kind: "meeting", name: "会議", icon: "people", stage: room, ...meetings,
    sides: [["相手が進める", "people"], ["自分が進める", "person"]], sidesLabel: "会議を進める人", ended: ["相手が進めた会議", "自分が進めた会議"], begin: ["会議に参加する", "会議に参加する"],
    way: "chat", manner: "相手の話し方・長さ", record: "会議の記録" },
};
export const modeOf = scenario => MODES[scenario.kind];
