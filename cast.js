// 相手役の候補。電話でも会議でも同じ人たちを使う。
export const pick = list => list[Math.floor(Math.random() * list.length)];
const people = [
  { name: "Siobhan Byrne", say: "shi-VAWN BURN", voice: "Kore", language: "en-GB" },
  { name: "Wojciech Nowak", say: "VOY-chekh NOH-vahk", voice: "Charon", language: "en-US" },
  { name: "Priya Raghunathan", say: "PREE-yah rah-goo-NAH-than", voice: "Aoede", language: "en-IN" },
  { name: "Marcus Bell", say: "MAR-kus BELL", voice: "Orus", language: "en-US" },
  { name: "Hannah Clarke", say: "HAN-nah KLARK", voice: "Leda", language: "en-GB" },
  { name: "Daniel Okafor", say: "DAN-yel oh-KAH-for", voice: "Puck", language: "en-GB" },
];
// 今回の相手の候補。なまりを選んだときは、その地域の人に替わる。
let cast = people;
export const setCast = list => { cast = list ?? people; };
export const person = () => pick(cast);
