// Pure stats helpers (no DOM). Tested by test/stats.test.mjs.

export const OPS = {
  add: { sym: '+', name: 'Addition' },
  sub: { sym: '−', name: 'Subtraction' },
  mul: { sym: '×', name: 'Multiplication' },
  div: { sym: '÷', name: 'Division' },
};
const OP_BY_CHAR = { '+': 'add', '-': 'sub', '*': 'mul', '/': 'div' };

export const DEFAULT_BACKUP = { enabled: true, folder: 'Zetamac Tracker', name: 'zetamac-games.json' };

// Downloads paths are relative to the Downloads folder; strip anything Windows/Chrome would reject.
export function cleanPath(folder, name) {
  const part = (s) => String(s).replace(/[<>:"|?*\\\x00-\x1f]/g, '').replace(/^\.+|\.+$/g, '').trim();
  const f = String(folder).replace(/\\/g, '/').split('/').map(part).filter(Boolean).join('/');
  let n = part(name) || DEFAULT_BACKUP.name;
  if (!n.toLowerCase().endsWith('.json')) n += '.json';
  return { folder: f, name: n };
}

export const DEFAULT_RANGES = { add_left_min: 2, add_left_max: 100, add_right_min: 2, add_right_max: 100, mul_left_min: 2, mul_left_max: 12, mul_right_min: 2, mul_right_max: 100 };

export function median(xs) {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
export const mean = (xs) => (xs.length ? xs.reduce((t, x) => t + x, 0) / xs.length : NaN);

// Zetamac's plain form: "12 + 7", "19 - 7", "12 * 7", "84 / 12".
export function parseProblem(p) {
  const m = /^(\d+) ([-+*/]) (\d+)$/.exec(p.problem);
  if (!m) return null;
  const op = OP_BY_CHAR[m[2]], a = +m[1], b = +m[3];
  return { op, a, b, answer: p.answer, ms: p.timeMs, text: `${a} ${OPS[op].sym} ${b}`, clean: isClean(p.entry, p.answer) };
}

// true = typed straight through, false = had to fix a digit, null = Zetamac stopped logging keys (paste etc.)
export function isClean(entry, answer) {
  if (!Array.isArray(entry)) return null;
  const target = String(answer);
  return entry.every((v) => target.startsWith(v.trim()));
}

export const solvedProblems = (game) => game.problems.filter((p) => p.timeMs >= 0).map(parseProblem).filter(Boolean);

export function profileKey(s) {
  if (!s) return 'unknown';
  return ['add', 'sub', 'mul', 'div', 'duration', ...Object.keys(DEFAULT_RANGES)].map((k) => (k === 'duration' ? s[k] || 120 : s[k])).join('|');
}

export function profileLabel(s) {
  if (!s) return 'Unknown settings';
  const ops = Object.keys(OPS).filter((k) => s[k]).map((k) => OPS[k].sym).join(' ');
  const custom = Object.keys(DEFAULT_RANGES).some((k) => s[k] !== DEFAULT_RANGES[k]);
  return `${ops} · ${s.duration || 120}s${custom ? ' · custom ranges' : ''}`;
}

export function gameSummary(game) {
  const ps = solvedProblems(game);
  const known = ps.filter((p) => p.clean !== null);
  return {
    id: game.id,
    date: new Date(game.startedAt),
    score: game.score,
    medianMs: median(ps.map((p) => p.ms)),
    cleanRate: known.length ? known.filter((p) => p.clean).length / known.length : NaN,
    url: game.url,
    settings: game.settings,
  };
}

export function rolling(xs, n) {
  return xs.map((_, i) => mean(xs.slice(Math.max(0, i - n + 1), i + 1)));
}

export function opStats(problems) {
  return Object.keys(OPS).map((op) => {
    const ms = problems.filter((p) => p.op === op).map((p) => p.ms);
    return { op, count: ms.length, medianMs: median(ms), meanMs: mean(ms) };
  }).filter((r) => r.count);
}

// Carry (addition) / borrow (subtraction) in the ones column: a common hidden slowdown.
export function carryStats(problems) {
  const out = {};
  for (const op of ['add', 'sub']) {
    const ps = problems.filter((p) => p.op === op);
    const hard = (p) => (op === 'add' ? (p.a % 10) + (p.b % 10) >= 10 : p.a % 10 < p.b % 10);
    const yes = ps.filter(hard).map((p) => p.ms), no = ps.filter((p) => !hard(p)).map((p) => p.ms);
    out[op] = { withMs: median(yes), withoutMs: median(no), withN: yes.length, withoutN: no.length };
  }
  return out;
}

// Rows: the small factor. Columns: the big factor grouped by tens. Division uses divisor × quotient.
export function factorGrid(problems, op) {
  const cells = new Map();
  for (const p of problems.filter((p) => p.op === op)) {
    const [x, y] = op === 'mul' ? [p.a, p.b] : [p.b, p.answer];
    const small = Math.min(x, y), big = Math.max(x, y), col = Math.floor(big / 10);
    const k = small + ':' + col;
    if (!cells.has(k)) cells.set(k, { small, col, ms: [] });
    cells.get(k).ms.push(p.ms);
  }
  const list = [...cells.values()].map((c) => ({ ...c, medianMs: median(c.ms), n: c.ms.length }));
  const rows = [...new Set(list.map((c) => c.small))].sort((a, b) => a - b);
  const cols = [...new Set(list.map((c) => c.col))].sort((a, b) => a - b);
  return { rows, cols, cells: new Map(list.map((c) => [c.small + ':' + c.col, c])) };
}

// Same problem seen several times is averaged; a + b and b + a stay separate on purpose (they feel different).
export function rankProblems(problems) {
  const by = new Map();
  for (const p of problems) {
    if (!by.has(p.text)) by.set(p.text, { text: p.text, op: p.op, answer: p.answer, ms: [] });
    by.get(p.text).ms.push(p.ms);
  }
  return [...by.values()].map((r) => ({ ...r, n: r.ms.length, meanMs: mean(r.ms) })).sort((a, b) => b.meanMs - a.meanMs);
}
