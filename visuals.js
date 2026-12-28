// アイコンと図。色は style.css で決める。
import { el } from "./marks.js";

function svg(tag, attributes = {}, ...children) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) e.setAttribute(name, value);
  e.append(...children);
  return e;
}

export function icon(name) {
  return svg("svg", { class: "icon", viewBox: "0 0 24 24", "aria-hidden": "true" }, svg("use", { href: `#i-${name}` }));
}

/** 円の中に数字を出す。percent は 0〜100。 */
export function ring(percent, value, label, className = "") {
  const box = el("div", "", `ring ${className}`), R = 46, all = 2 * Math.PI * R;
  const arc = svg("circle", { class: "arc", cx: 50, cy: 50, r: R, "stroke-dasharray": `${all * Math.min(100, percent) / 100} ${all}` });
  const words = el("div");
  words.append(el("strong", String(value)), el("small", label));
  box.append(svg("svg", { viewBox: "0 0 100 100", "aria-hidden": "true" }, svg("circle", { class: "track", cx: 50, cy: 50, r: R }), ...(percent > 0 ? [arc] : [])), words);
  return box;
}

/** 観点ごとの達成度。parts: [{ title, percent }]。いちばん低い観点を目立たせる。 */
export function radar(parts) {
  const C = 150, R = 92, low = Math.min(...parts.map(p => p.percent));
  const at = (i, r) => { const a = 2 * Math.PI * i / parts.length - Math.PI / 2; return [C + 20 + r * Math.cos(a), C + r * Math.sin(a)]; };
  const shape = radius => parts.map((p, i) => at(i, radius(p)).map(n => n.toFixed(1)).join(",")).join(" ");
  const out = svg("svg", { class: "radar", viewBox: "0 0 340 300", role: "img", "aria-label": parts.map(p => `${p.title} ${p.percent}%`).join("、") });
  for (const level of [1, 2 / 3, 1 / 3]) out.append(svg("polygon", { class: "grid", points: shape(() => R * level) }));
  parts.forEach((_, i) => { const [x2, y2] = at(i, R); out.append(svg("line", { class: "grid", x1: C + 20, y1: C, x2, y2 })); });
  out.append(svg("polygon", { class: "area", points: shape(p => R * Math.max(p.percent, 3) / 100) }));
  parts.forEach((p, i) => {
    const [cx, cy] = at(i, R * Math.max(p.percent, 3) / 100), [x, y] = at(i, R + 24), isLow = p.percent === low && low < 100;
    const anchor = Math.abs(x - C - 20) < 5 ? "middle" : x > C + 20 ? "start" : "end", dx = anchor === "start" ? -10 : anchor === "end" ? 10 : 0;
    out.append(svg("circle", { class: "dot", cx, cy, r: 4 }),
      svg("text", { x: x + dx, y: y - 2, "text-anchor": anchor, class: isLow ? "low" : "" }, p.title),
      svg("text", { x: x + dx, y: y + 15, "text-anchor": anchor, class: isLow ? "value low" : "value" }, String(p.percent)));
  });
  return out;
}

/** 1日ごとの棒グラフ。items: [{ label, value, title, isToday, isFuture }]。色は1色で、数は棒の上に出す。 */
export function bars(items) {
  const box = el("div", "", `bars${items.length > 7 ? " many" : ""}`), top = Math.max(1, ...items.map(i => i.value));
  for (const item of items) {
    const column = el("div", "", [item.isToday && "today", item.isFuture && "future"].filter(Boolean).join(" ")), stick = el("i");
    stick.style.setProperty("--part", `${item.value / top * 100}%`);
    if (!item.value) stick.className = "none";
    column.title = item.title;
    column.append(el("span", item.value ? String(item.value) : ""), stick, el("small", item.label));
    box.append(column);
  }
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", items.filter(i => i.value).map(i => i.title).join("、") || "記録はありません");
  return box;
}

/** 押すと開く説明。 */
export function more(title, ...content) {
  const d = el("details"), body = el("div");
  body.append(...content);
  d.append(el("summary", title), body);
  return d;
}
