import { DEFAULT_BACKUP, cleanPath, OPS, solvedProblems, gameSummary, profileKey, profileLabel, rolling, mean, median, opStats, carryStats, factorGrid, rankProblems } from './stats.js';

const $ = (id) => document.getElementById(id);
const RAMP = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#2370cd', '#1757ac', '#0e3d7e'];
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => document.documentElement.dataset.theme === 'dark';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const sec = (ms) => (ms / 1000).toFixed(2);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const dateFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' });
const timeFmt = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
const ARROW = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5.5 10.5l5-5M6 5.5h4.5V10" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';

let games = [];
let profile = null;
let heatOp = 'mul';
let animate = true;
let view = { sums: [], problems: [] };
let pane = 'history';

async function load() {
  const all = await chrome.storage.local.get(null);
  games = Object.entries(all).filter(([k]) => k.startsWith('game:')).map(([, g]) => g).sort((a, b) => a.startedAt - b.startedAt);
  render();
}

function ago(t) {
  const s = (t - Date.now()) / 1000, rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  for (const [u, n] of [['day', 86400], ['hour', 3600], ['minute', 60]]) if (Math.abs(s) >= n) return rtf.format(Math.round(s / n), u);
  return 'just now';
}

function render() {
  const has = games.length > 0;
  $('empty').hidden = has;
  $('board').hidden = !has;
  $('controls').hidden = !has;
  $('play').hidden = !has;
  if (!has) { $('meta').textContent = 'Waiting for your first game'; return; }

  const last = games.at(-1);
  $('meta').textContent = `Sample data · ${games.length} game${games.length > 1 ? 's' : ''} recorded · last played ${ago(last.endedAt ?? last.startedAt)}`;

  // Settings picker: scores only compare within one set of settings.
  const groups = new Map();
  for (const g of games) {
    const k = profileKey(g.settings);
    if (!groups.has(k)) groups.set(k, { label: profileLabel(g.settings), games: [] });
    groups.get(k).games.push(g);
  }
  if (!groups.has(profile)) profile = profileKey(last.settings);
  $('profile').innerHTML = [...groups].map(([k, v]) => `<option value="${esc(k)}"${k === profile ? ' selected' : ''}>${esc(v.label)} (${v.games.length})</option>`).join('');

  const list = groups.get(profile).games;
  $('play').href = list.at(-1).url;
  view = { sums: list.map(gameSummary), problems: list.flatMap(solvedProblems) };

  renderFigures(view.sums, view.problems);
  renderScoreChart(view.sums);
  renderOps(view.problems);
  renderHeat(view.problems);
  renderLists(view.problems);
  renderHistory(view.sums);
  animate = false;
}

// ---------- figures ----------
function renderFigures(sums, problems) {
  const scores = sums.map((s) => s.score);
  const recent = scores.slice(-10), prior = scores.slice(-20, -10);
  const known = problems.filter((p) => p.clean !== null);
  const items = [
    { label: 'Best score', value: Math.max(...scores), dp: 0 },
    { label: `Average, last ${recent.length}`, value: mean(recent), dp: 1, delta: prior.length ? mean(recent) - mean(prior) : null, deltaLabel: `vs the ${prior.length} before` },
    { label: 'Median answer time', value: median(problems.map((p) => p.ms)) / 1000, dp: 2, unit: 's' },
    { label: 'Typed without a fix', value: known.length ? (known.filter((p) => p.clean).length / known.length) * 100 : NaN, dp: 0, unit: '%' },
  ];
  $('figures').innerHTML = items.map((it, i) => {
    let delta = '';
    if (it.delta != null) {
      const dir = Math.abs(it.delta) < 0.05 ? 'flat' : it.delta > 0 ? 'up' : 'down';
      const icon = dir === 'flat' ? '' : `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="${dir === 'up' ? 'M6 9.5v-7M3 5.5l3-3 3 3' : 'M6 2.5v7M3 6.5l3 3 3-3'}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
      delta = `<span class="delta ${dir}" data-tip="${esc(it.deltaLabel)}">${icon}${it.delta > 0 ? '+' : ''}${it.delta.toFixed(1)}</span>`;
    }
    const v = Number.isFinite(it.value) ? it.value : null;
    return `<div><dt>${esc(it.label)}</dt><dd><span class="big" data-count="${v ?? ''}" data-dp="${it.dp}">${v == null ? '–' : v.toFixed(it.dp)}</span>${v != null && it.unit ? `<span class="unit">${it.unit}</span>` : ''}${delta}</dd></div>`;
  }).join('');
  if (animate && !reduced.matches) countUp($('figures').querySelectorAll('[data-count]:not([data-count=""])'));
}

function countUp(els) {
  const t0 = performance.now(), dur = 800;
  const step = (t) => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 4);
    els.forEach((el) => { el.textContent = (el.dataset.count * e).toFixed(+el.dataset.dp); });
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// ---------- score chart ----------
function niceDomain(lo, hi) {
  const raw = Math.max(hi - lo, 4) / 4, mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((v) => v >= raw);
  return { lo: Math.max(0, Math.floor((lo - step / 2) / step) * step), hi: Math.ceil((hi + step / 2) / step) * step, step };
}

function renderScoreChart(sums) {
  const el = $('scoreChart');
  el.sums = sums;
  const W = el.clientWidth, H = el.clientHeight || 280, L = 34, R = 14, T = 16, B = 26;
  const scores = sums.map((s) => s.score), avg = rolling(scores, 10);
  const d = niceDomain(Math.min(...scores), Math.max(...scores));
  const n = sums.length;
  const x = (i) => (n === 1 ? (L + W - R) / 2 : L + (i / (n - 1)) * (W - L - R));
  const y = (v) => T + (1 - (v - d.lo) / (d.hi - d.lo)) * (H - T - B);

  let svg = '';
  for (let v = d.lo; v <= d.hi + 1e-9; v += d.step) {
    svg += `<line class="${v === d.lo ? 'base' : 'grid'}" x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${+v.toFixed(1)}</text>`;
  }
  const ticks = Math.min(n, Math.max(2, Math.floor((W - L - R) / 110)));
  const tickIdx = n === 1 ? [0] : [...new Set(Array.from({ length: ticks }, (_, k) => Math.round((k * (n - 1)) / (ticks - 1))))];
  for (const i of tickIdx) svg += `<text x="${x(i)}" y="${H - 6}" text-anchor="${n > 1 && i === 0 ? 'start' : n > 1 && i === n - 1 ? 'end' : 'middle'}">${dateFmt.format(sums[i].date)}</text>`;

  const faint = n > 40;
  sums.forEach((s, i) => { svg += `<circle class="pt${faint ? ' faint' : ''}${animate ? ' pop' : ''}" style="--i:${Math.min(i, 60)}" cx="${x(i)}" cy="${y(s.score)}" r="${faint ? 3 : 4}"/>`; });
  if (n > 1) svg += `<path class="avg${animate && !reduced.matches ? ' draw' : ''}" d="${avg.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join('')}"/>`;

  const bi = scores.lastIndexOf(Math.max(...scores));
  svg += `<text class="best" x="${Math.min(Math.max(x(bi), L + 20), W - R - 20)}" y="${y(scores[bi]) - 10}" text-anchor="middle">best ${scores[bi]}</text>`;
  svg += `<line class="cross" y1="${T}" y2="${H - B}" visibility="hidden"/><circle class="hi" r="5" visibility="hidden"/>`;

  el.dataset.w = W;
  el.dataset.h = H;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Score per game, ${n} games, best ${scores[bi]}">${svg}</svg>`;
  const path = el.querySelector('.avg');
  if (path) path.style.setProperty('--len', path.getTotalLength());

  const cross = el.querySelector('.cross'), hi = el.querySelector('.hi');
  el.onpointermove = (e) => {
    const r = el.getBoundingClientRect(), px = e.clientX - r.left;
    const i = n === 1 ? 0 : Math.max(0, Math.min(n - 1, Math.round(((px - L) / (W - L - R)) * (n - 1))));
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
    hi.setAttribute('cx', x(i)); hi.setAttribute('cy', y(scores[i])); hi.setAttribute('visibility', 'visible');
    showTip(`${timeFmt.format(sums[i].date)}\nScore ${scores[i]}\n10-game average ${avg[i].toFixed(1)}\nMedian answer ${sec(sums[i].medianMs)}s`, r.left + x(i), r.top + y(scores[i]));
  };
  el.onpointerleave = () => { cross.setAttribute('visibility', 'hidden'); hi.setAttribute('visibility', 'hidden'); hideTip(); };
}

// ---------- operations ----------
function renderOps(problems) {
  const rows = opStats(problems);
  const max = Math.max(...rows.map((r) => r.medianMs));
  $('opBars').innerHTML = rows.map((r, i) => `
    <div class="bar" data-tip="${esc(`${OPS[r.op].name}\n${r.count} answers\nMedian ${sec(r.medianMs)}s · mean ${sec(r.meanMs)}s`)}">
      <span class="sym" aria-hidden="true">${OPS[r.op].sym}</span>
      <span class="track"><span class="fill" style="width:${(r.medianMs / max) * 100}%;background:var(--op-${r.op});--i:${i}${animate ? '' : ';animation:none'}"></span></span>
      <span class="val">${sec(r.medianMs)}s</span>
      <span class="visually-hidden">${OPS[r.op].name}: median ${sec(r.medianMs)} seconds over ${r.count} answers</span>
    </div>`).join('') || '<p class="muted">No answers yet.</p>';

  const c = carryStats(problems), lines = [];
  const line = (r, what) => {
    if (!r.withN || !r.withoutN) return;
    const diff = (r.withMs - r.withoutMs) / 1000;
    lines.push(`<div>${what}: <b>${Math.abs(diff).toFixed(2)}s ${diff >= 0 ? 'slower' : 'faster'}</b> (${sec(r.withMs)}s vs ${sec(r.withoutMs)}s without)</div>`);
  };
  line(c.add, 'Addition with a carry');
  line(c.sub, 'Subtraction with a borrow');
  $('carry').innerHTML = lines.join('');
  $('carry').hidden = !lines.length;
}

// ---------- heatmap ----------
function renderHeat(problems) {
  document.querySelectorAll('.seg button').forEach((b) => b.setAttribute('aria-selected', b.dataset.op === heatOp));
  const g = factorGrid(problems, heatOp);
  $('heatKey').innerHTML = '';
  if (!g.rows.length) { $('heat').innerHTML = `<p class="muted">No ${heatOp === 'mul' ? 'multiplication' : 'division'} answers with these settings.</p>`; return; }

  const vals = [...g.cells.values()].map((c) => c.medianMs);
  const lo = Math.min(...vals), hi = Math.max(...vals);
  const ramp = isDark() ? [...RAMP].reverse() : RAMP;
  const color = (ms) => ramp[Math.round(((ms - lo) / (hi - lo || 1)) * (ramp.length - 1))];
  const inkFor = (c) => (RAMP.indexOf(c) >= 4 ? '#ffffff' : '#0b0b0b'); // keeps 11px labels above 4.5:1
  const colLabel = (c) => (c === 0 ? '<10' : `${c * 10}s`);

  let html = `<span></span>${g.cols.map((c) => `<span class="lab">${colLabel(c)}</span>`).join('')}`;
  g.rows.forEach((r, ri) => {
    html += `<span class="lab row">${r}</span>`;
    g.cols.forEach((c, ci) => {
      const cell = g.cells.get(r + ':' + c);
      const style = `--d:${ri + ci}${animate ? '' : ';animation:none;opacity:1'}`;
      if (!cell) { html += `<span class="cell none" style="${style}" aria-hidden="true"></span>`; return; }
      const bg = color(cell.medianMs);
      const tip = `${heatOp === 'mul' ? r + ' × ' : '÷ ' + r + ', quotient '}${colLabel(c)}\nMedian ${sec(cell.medianMs)}s over ${cell.n} answer${cell.n > 1 ? 's' : ''}`;
      html += `<span class="cell" style="${style};background:${bg};color:${inkFor(bg)}" data-tip="${esc(tip)}" aria-label="${esc(tip)}">${(cell.medianMs / 1000).toFixed(1)}</span>`;
    });
  });
  $('heat').style.gridTemplateColumns = `28px repeat(${g.cols.length}, minmax(40px, 72px))`;
  $('heat').style.setProperty('--rows', g.rows.length);
  $('heat').innerHTML = html;
  $('heatKey').innerHTML = `<span>${sec(lo)}s</span><span class="ramp" style="background:linear-gradient(90deg,${ramp.join(',')})"></span><span>${sec(hi)}s</span>`;
}

// ---------- problem lists ----------
function renderLists(problems) {
  const ranked = rankProblems(problems);
  const max = ranked[0]?.meanMs ?? 1;
  const item = (r) => `<li data-tip="${esc(`${r.text} = ${r.answer}\nSeen ${r.n} time${r.n > 1 ? 's' : ''}\nAverage ${sec(r.meanMs)}s`)}">
      <span class="q">${esc(r.text)} <span class="ans">= ${esc(r.answer)}</span></span>
      <span class="t"><span class="mini"><i style="width:${(r.meanMs / max) * 100}%;background:var(--op-${r.op})"></i></span>${sec(r.meanMs)}s<span class="n">×${r.n}</span></span>
    </li>`;
  const empty = '<p class="muted">No answers yet.</p>';
  $('slow').innerHTML = ranked.slice(0, 12).map(item).join('') || empty;
  $('fast').innerHTML = ranked.slice(-12).reverse().map(item).join('') || empty;
  fitLists();
}

// On the one-screen layout, drop rows that would be cut off at the bottom.
function fitLists() {
  for (const ol of [$('slow'), $('fast')]) {
    const max = ol.getBoundingClientRect().bottom + 1;
    if (getComputedStyle(ol).overflow !== 'hidden') { [...ol.children].forEach((li) => (li.hidden = false)); continue; }
    [...ol.children].forEach((li) => (li.hidden = false));
    [...ol.children].forEach((li, i) => { if (i >= 5 && li.getBoundingClientRect().bottom > max) li.hidden = true; });
  }
}

// ---------- history + backup drawer ----------
function renderHistory(sums) {
  const pbs = new Set();
  let best = -1;
  for (const s of sums) if (s.score > best) { best = s.score; pbs.add(s.id); }
  $('history').innerHTML = [...sums].reverse().map((s) => `<li>
      <span class="sc">${s.score}</span>
      <span><span class="when">${esc(timeFmt.format(s.date))}</span>${pbs.has(s.id) && sums.length > 1 ? '<span class="pb">PB</span>' : ''}<br>
        <span class="info">${Number.isFinite(s.medianMs) ? sec(s.medianMs) + 's median' : '–'}${Number.isFinite(s.cleanRate) ? ` · ${Math.round(s.cleanRate * 100)}% clean` : ''}</span></span>
      <a class="replay" href="${esc(s.url)}" target="_blank" rel="noopener" data-tip="Replay with these settings" aria-label="Replay this game's settings">${ARROW}</a>
    </li>`).join('');
}

function setDrawer(open, which = pane) {
  pane = which;
  const d = $('drawer');
  d.classList.toggle('open', open);
  d.inert = !open;
  $('history').hidden = pane !== 'history';
  $('dataPane').hidden = pane !== 'data';
  $('drawerTabs').querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', b.dataset.v === pane));
  $('historyBtn').setAttribute('aria-expanded', open && pane === 'history');
  $('dataBtn').setAttribute('aria-expanded', open && pane === 'data');
  if (pane === 'data') renderBackup();
}
const toggleDrawer = (which) => setDrawer(!($('drawer').classList.contains('open') && pane === which), which);

const CHECK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
let editing = false;
async function renderBackup() {
  const { backup, backupStatus: st } = await chrome.storage.local.get(['backup', 'backupStatus']);
  const cfg = { ...DEFAULT_BACKUP, ...backup };
  $('backupDot').hidden = !(cfg.enabled && st?.error);
  const box = $('backup');
  const where = `Downloads/${cfg.folder ? cfg.folder + '/' : ''}${cfg.name}`;
  const status = !cfg.enabled ? ['off', 'Off'] : st?.error ? ['err', 'Last save failed'] : ['', st?.at ? `Saved ${ago(st.at)}` : 'On'];
  box.innerHTML = `
    <div class="bk-head"><h3>Backup file</h3><span class="status ${status[0]}">${status[0] ? '' : CHECK}${esc(status[1])}</span></div>
    <p class="body">The extension writes every game to this file on your computer. This demo doesn't save anything, so use Export if you want a copy.</p>
    ${st?.error && cfg.enabled ? `<p class="body" style="color:var(--down)">${esc(st.error)}</p>` : ''}
    ${editing ? `<form class="form" id="bform">
        <label>Folder inside Downloads<input class="input" name="folder" value="${esc(cfg.folder)}" placeholder="Leave empty for Downloads itself"></label>
        <label>File name<input class="input" name="name" value="${esc(cfg.name)}"></label>
        <p class="hint">Chrome only lets extensions update a file silently inside your Downloads folder.</p>
        <div class="row"><button class="btn primary" type="submit">Save location</button><button class="btn ghost" type="button" id="bcancel">Cancel</button></div>
      </form>`
    : `<code class="path">${esc(st?.path || where)}</code>
      <div class="row">
        ${st?.id ? '<button class="btn ghost" type="button" id="bshow">Show in folder</button>' : ''}
        <button class="btn ghost" type="button" id="bedit">Change location</button>
        <button class="btn ghost" type="button" id="btoggle">${cfg.enabled ? 'Turn off' : 'Turn on'}</button>
      </div>`}`;
  if (editing) {
    $('bform').addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      editing = false;
      await chrome.storage.local.set({ backup: { ...cfg, ...cleanPath(f.get('folder'), f.get('name')) } });
    });
    $('bcancel').addEventListener('click', () => { editing = false; renderBackup(); });
    return;
  }
  $('bshow')?.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'show-backup', id: st.id }));
  $('bedit').addEventListener('click', () => { editing = true; renderBackup(); });
  $('btoggle').addEventListener('click', () => chrome.storage.local.set({ backup: { ...cfg, enabled: !cfg.enabled } }));
}

document.querySelectorAll('.import-btn').forEach((b) => b.addEventListener('click', () => $('importFile').click()));
$('importFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    const list = (Array.isArray(data) ? data : data.games || []).filter((g) => Number.isFinite(g?.startedAt) && Array.isArray(g.problems));
    if (!list.length) throw new Error('no games found');
    await chrome.storage.local.set(Object.fromEntries(list.map((g) => ['game:' + g.startedAt, g])));
    $('importNote').textContent = `Imported ${list.length} game${list.length > 1 ? 's' : ''}.`;
  } catch (err) {
    $('importNote').textContent = `Couldn't import that file (${err.message}). Pick a Zetamac Tracker backup or export.`;
  }
});

// ---------- tooltip ----------
const tip = $('tip');
function showTip(text, x, y) {
  tip.textContent = text;
  tip.classList.add('on');
  const w = tip.offsetWidth, h = tip.offsetHeight;
  let left = x + 14, top = y - h - 12;
  if (left + w > innerWidth - 8) left = x - w - 14;
  if (top < 8) top = y + 16;
  tip.style.transform = `translate(${left}px, ${top}px)`;
}
const hideTip = () => tip.classList.remove('on');
document.addEventListener('pointerover', (e) => {
  const t = e.target.closest('[data-tip]');
  if (!t) return;
  const r = t.getBoundingClientRect();
  showTip(t.dataset.tip, r.left + Math.min(r.width / 2, 120), r.top);
});
document.addEventListener('pointerout', (e) => { if (e.target.closest('[data-tip]') && !e.relatedTarget?.closest?.('[data-tip]')) hideTip(); });

// ---------- theme ----------
function applyTheme(theme, from) {
  const swap = () => {
    document.documentElement.dataset.theme = theme;
    $('theme').setAttribute('aria-label', `Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`);
    if (games.length) renderHeat(view.problems);
  };
  if (!from || reduced.matches || !document.startViewTransition) return swap();
  const r = from.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
  const root = document.documentElement.style;
  root.setProperty('--vx', x + 'px'); root.setProperty('--vy', y + 'px');
  root.setProperty('--vr', Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 'px');
  document.startViewTransition(swap);
}
$('theme').addEventListener('click', (e) => {
  const next = isDark() ? 'light' : 'dark';
  localStorage.setItem('demo-zetamac.theme', next);
  applyTheme(next, e.currentTarget);
});
systemDark.addEventListener('change', (e) => { if (!localStorage.getItem('demo-zetamac.theme')) applyTheme(e.matches ? 'dark' : 'light'); });
applyTheme(document.documentElement.dataset.theme);

// ---------- controls ----------
$('profile').addEventListener('change', (e) => { profile = e.target.value; animate = true; render(); });
document.querySelector('.seg').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || b.dataset.op === heatOp) return;
  heatOp = b.dataset.op; animate = true;
  renderHeat(view.problems);
  animate = false;
});
$('export').addEventListener('click', () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(games, null, 2)], { type: 'application/json' }));
  a.download = `zetamac-games-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('historyBtn').addEventListener('click', () => toggleDrawer('history'));
$('dataBtn').addEventListener('click', () => toggleDrawer('data'));
$('drawerTabs').addEventListener('click', (e) => { const v = e.target.closest('button')?.dataset.v; if (v) setDrawer(true, v); });
$('drawerClose').addEventListener('click', () => setDrawer(false));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('drawer').classList.contains('open')) setDrawer(false); });

chrome.storage.onChanged.addListener((changes) => {
  if (Object.keys(changes).some((k) => k.startsWith('game:'))) { animate = true; load(); }
  if (changes.backup || changes.backupStatus) renderBackup();
});
// Redraw only when a size really changed, so load animations aren't cut off.
new ResizeObserver(([e]) => {
  const el = e.target;
  if (el.sums && (Math.round(e.contentRect.width) !== +el.dataset.w || Math.round(e.contentRect.height) !== +el.dataset.h)) renderScoreChart(el.sums);
}).observe($('scoreChart'));
new ResizeObserver(() => fitLists()).observe($('slow'));

renderBackup();

load();
