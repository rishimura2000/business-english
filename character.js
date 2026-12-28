// 称号ごとの人物の絵。同じ人が、称号が上がるたびに服装と持ち物を変えていく。
const SKIN = "#e9bd98", SHADE = "#d6a27b", HAIR = "#26242b", GOLD = "#d9b45b", WHITE = "#f6f7f9";

function shape(tag, attributes, ...children) {
  const e = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) e.setAttribute(name, value);
  e.append(...children);
  return e;
}
const path = (d, fill) => shape("path", { d, fill });
const line = (d, stroke, width) => shape("path", { d, fill: "none", stroke, "stroke-width": width, "stroke-linecap": "round", "stroke-linejoin": "round" });
const circle = (cx, cy, r, fill, extra = {}) => shape("circle", { cx, cy, r, fill, ...extra });
const box = (x, y, width, height, rx, fill) => shape("rect", { x, y, width, height, rx, fill });

// ---- 人物 ----
const TORSO = "M14 122c0-24 12-32 32-37l14-3 14 3c20 5 32 13 32 37Z";
const head = () => [path("M51 62h18v22c-3 7-15 7-18 0Z", SHADE), circle(41.5, 47, 4, SHADE), circle(78.5, 47, 4, SHADE),
  path("M42 38c0-14 8-20 18-20s18 6 18 20v9c0 13-9 24-18 24s-18-11-18-24Z", SKIN),
  line("M49 43.500q3.500-2 7-.5M64 43q3.500-1.500 7 .5", HAIR, 1.8), circle(52.5, 48.500, 1.700, HAIR), circle(67.5, 48.500, 1.700, HAIR),
  line("M60 50v6h-2", SHADE, 1.500), line("M55 62q5 2.500 10 0", "#a8674a", 1.700)];
const loose = () => path("M40 45c-3-20 6-31 21-31 14 0 22 10 19 31l-3-1c0-6-2-10-5-13-6 3-15 3-22 0-4 3-6 7-7 13Z", HAIR);
const neat = () => path("M40 44c-3-19 5-31 21-31 15 0 21 12 19 31h-2.500c0-6-1-11-4-15-9 2-19 0-25-5-4 5-5 12-6 20Z", HAIR);
const shirt = (color = WHITE) => path(TORSO, color);
const collar = (color = WHITE) => [path("M50 78l10 13-9 8-7-15Z", color), path("M70 78 60 91l9 8 7-15Z", color), line("M50 79l10 12-9 8M70 79 60 91l9 8", "#c3c9d2", 1)];
const tie = color => [path("M56.500 91h7l2 5-2 2h-7l-2-2Z", color), path("M57 98h6l4 24H53Z", color)];
const jacket = (color, lapel) => [path("M14 122c0-24 12-32 31-37l14 37Z", color), path("M106 122c0-24-12-32-31-37l-14 37Z", color),
  path("M45 84l-6 14 7 3-4 4 17 17Z", lapel), path("M75 84l6 14-7 3 4 4-17 17Z", lapel)];
const vest = color => [path("M42 88 60 116l18-28 6 34H36Z", color), circle(60, 119, 1.300, GOLD)];
const glasses = () => [box(46, 43.500, 12, 10, 4, "none"), box(62, 43.500, 12, 10, 4, "none")].map(e => { e.setAttribute("stroke", "#30343c"); e.setAttribute("stroke-width", 1.800); return e; }).concat(line("M58 47.500h4M46 47l-4-1M74 47l4-1", "#30343c", 1.600));
const headset = () => [line("M40 46a20.500 27 0 0 1 40 0", "#5b6470", 3), box(36.5, 42, 6.500, 12, 3, "#3b424c"), box(77, 42, 6.500, 12, 3, "#3b424c"), line("M40 54c1 8 6 12 12 12", "#5b6470", 2), circle(53, 66, 2, "#3b424c")];
const badge = () => [line("M47 84l7 24M73 84l-7 24", "#2f6fb5", 2), box(52, 106, 16, 12, 2, "#fff"), box(54.5, 109, 5, 6, 1, "#8fa3b8"), line("M62 110.500h3.500M62 113.500h3.500", "#8fa3b8", 1.200)];
const pin = () => circle(43, 101, 2.200, GOLD);
const pocket = color => path("M80 105l3-4 2.500 3 3-3 1.500 5Z", color);

// ---- 背景 ----
const city = color => path("M4 122V66h12V52h14v20h8V40h13v30h20V46h14v18h8V54h13v18h12v50Z", color);
const globe = () => [circle(60, 56, 47, "#3c7aa8"), line("M13 56h94M20 33h80M20 79h80M60 9v94M60 9c-27 24-27 70 0 94M60 9c27 24 27 70 0 94", "#86b6d6", 1.500)];
const laurel = color => [-1, 1].flatMap(side => Array.from({ length: 7 }, (_, i) => {
  const a = Math.PI / 2 + side * (0.75 + i * 0.29), x = (60 + 48 * Math.cos(a)).toFixed(1), y = (58 + 48 * Math.sin(a)).toFixed(1);
  return shape("ellipse", { cx: x, cy: y, rx: 3, ry: 7.5, fill: color, transform: `rotate(${(a * 180 / Math.PI + side * 28).toFixed(0)} ${x} ${y})` });
}));
const rays = color => Array.from({ length: 16 }, (_, i) => { const a = Math.PI * i / 8, at = (r, t) => `${(60 + r * Math.cos(t)).toFixed(1)} ${(50 + r * Math.sin(t)).toFixed(1)}`; return path(`M60 50L${at(90, a - 0.09)}L${at(90, a + 0.09)}Z`, color); });

// growth.js の RANKS と同じ順。[背景の色, 描くもの, 縁の色]
const FORMS = [
  ["#8a97a3", () => [shirt("#cfdbe6"), ...head(), ...collar("#dfe8f0"), loose()]],
  ["#7f9bb0", () => [shirt(), ...head(), ...collar(), loose(), ...badge()]],
  ["#5f8fa8", () => [shirt(), ...tie("#3d78b0"), ...head(), ...collar(), loose(), ...headset()]],
  ["#4f8a86", () => [shirt(), ...tie("#a8433f"), ...vest("#4b5563"), ...head(), ...collar(), neat()]],
  ["#5d7391", () => [shirt(), ...tie("#2f5d8c"), ...jacket("#68727f", "#7a8592"), ...head(), ...collar(), neat(), ...glasses()]],
  ["#47657f", () => [city("#3b566d"), shirt(), ...tie("#a8433f"), ...jacket("#2a4166", "#365180"), ...head(), ...collar(), neat()], "#b98254"],
  ["#7a4a4a", () => [city("#693d3e"), shirt(), ...tie("#b23a3a"), ...jacket("#1f2f4d", "#2c4168"), pin(), pocket("#fff"), ...head(), ...collar(), neat()], "#b98254"],
  ["#3f4a5a", () => [city("#333d4b"), shirt(), ...tie("#8e2f36"), ...vest("#2b2d34"), ...jacket("#1b1d23", "#2b2e37"), pin(), pocket("#fff"), ...head(), ...collar(), neat(), ...glasses()], "#c3ccd6"],
  ["#1f4560", () => [...globe(), shirt(), ...tie("#2f6fb5"), ...jacket("#16243c", "#23365a"), pin(), pocket("#8fc1e6"), ...head(), ...collar(), neat()], "#c3ccd6"],
  ["#33294f", () => [...laurel(GOLD), shirt(), ...tie(GOLD), ...vest("#25262d"), ...jacket("#17181d", "#282a33"), pin(), pocket(GOLD), ...head(), ...collar(), neat()], GOLD],
  ["#6e5420", () => [...rays("#8a6b2c"), ...laurel("#f1d68a"), shirt("#22242b"), ...tie(GOLD), ...jacket("#eceef2", "#fff"), pin(), pocket(GOLD), ...head(), ...collar("#30333c"), neat()], "#f1d68a"],
];

let made = 0;
/** rank は称号の順番（0から）。飾りなので、読み上げには出さない。 */
export function character(rank, className = "") {
  const [background, draw, edge] = FORMS[Math.min(rank, FORMS.length - 1)], id = `character-${made++}`;
  const inside = shape("g", { "clip-path": `url(#${id})` }, circle(60, 60, 58, background), ...draw());
  return shape("svg", { class: `character ${className}`, viewBox: "0 0 120 120", "aria-hidden": "true" }, shape("clipPath", { id }, circle(60, 60, 58, "#fff")), inside,
    ...(edge ? [circle(60, 60, 57, "none", { stroke: edge, "stroke-width": 3.5 })] : []));
}
