// Port of art.rs. One character per cell, he stands bottom left, and the rest is room to spit.
const W = 48, H = 28;
const FLIGHT = 20; // frames in one spit

const TOP = [
  "........bb......",
  "...bbbbbbbbb....",
  "..bbBBBbbbbbbb..",
  "...bbbbbbbbbbb..",
  "...oooooooooo...",
  "...ookooookoo...",
  "...ookooookoo...",
];
const SHUT = ["...oooooooooo..."];
const OPEN = ["...oommmmmmoo...", "...oommttmmoo..."];
const BOTTOM = [
  ".oooooooooooooo.",
  ".occcbccbccbcco.",
  "...cbccbccbcc...",
  "...oooooocbco...",
  "...oooooocbco...",
  "...o.o....o.o...",
  "...o.o....o.o...",
];

const INK = "#1F1E1D", PAPER = "#FAF9F5", CLAY = "#D97757", EDGE = "#CFCABF";
const COLORS = { o: CLAY, k: INK, b: "#2F4B9A", B: "#5B7BD5", c: "#F3EBDD", m: "#5A1A1F", t: "#E8838A" };

const button = document.getElementById("buddy");
const g = document.getElementById("art").getContext("2d");
const cell = (x, y, color) => { g.fillStyle = color; g.fillRect(x, y, 1, 1); };

function draw(t) { // t is the frame of the spit, or null when he is idle
  g.clearRect(0, 0, W, H);
  const flying = t !== null;
  const rows = [...TOP, ...(flying ? OPEN : SHUT), ...BOTTOM];
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === ".") return;
    const squint = flying && y === 5 && c === "k";
    cell(x, H - rows.length + y, COLORS[squint ? "o" : c]);
  }));
  if (!flying) return;

  // The little window leaves his mouth and grows as it flies.
  const p = 1 - (1 - t / (FLIGHT - 1)) ** 2;
  const w = 3 + Math.trunc(12 * p), h = 2 + Math.trunc(9 * p);
  const left = 8 + Math.trunc(24 * p), top = 19 - Math.trunc(17 * p);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = Math.abs(x - (w >> 1)), dy = Math.abs(y - (h >> 1));
    const spark = w > 9 && Math.max(dx, dy) <= 2 && (dx === 0 || dy === 0 || dx === dy) && dx + dy !== 4;
    const edge = x === 0 || x === w - 1 || y === h - 1;
    cell(left + x, top + y, y === 0 ? INK : spark ? CLAY : edge ? EDGE : PAPER);
  }
  cell(left + w - 2, top, CLAY); // close button
}

// The timer runs only during a spit, so he costs nothing while idle.
let timer = 0;
button.addEventListener("click", () => {
  clearInterval(timer);
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
    draw(FLIGHT - 1);
    timer = setTimeout(() => draw(null), 900);
    return;
  }
  let t = 0;
  draw(t);
  timer = setInterval(() => {
    if (++t < FLIGHT) return draw(t);
    clearInterval(timer);
    draw(null);
  }, 15);
});

draw(null);
