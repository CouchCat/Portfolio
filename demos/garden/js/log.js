// Harvest log subpage: yearly stats, a day-by-day grid, monthly bars, the collection, and backups.
(function () {
  const $ = s => document.querySelector(s);
  let state = PG.load();
  const MONTHS = ['Aug', 'Sep', 'Oct', 'Nov', 'Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'];

  // School year Y runs Aug 1 of Y to Jul 31 of Y+1.
  function schoolYearOf(d) { return d.getMonth() >= 7 ? d.getFullYear() : d.getFullYear() - 1; }
  function yearRange(y) { return [new Date(y, 7, 1), new Date(y + 1, 7, 1)]; }

  function fillYears() {
    const sel = $('#year');
    const years = new Set([schoolYearOf(new Date())]);
    state.log.forEach(e => years.add(schoolYearOf(new Date(e.at))));
    sel.innerHTML = '';
    [...years].sort((a, b) => b - a).forEach(y => {
      const o = document.createElement('option');
      o.value = y; o.textContent = y + '-' + String(y + 1).slice(2);
      sel.appendChild(o);
    });
    const all = document.createElement('option'); all.value = 'all'; all.textContent = 'All time'; sel.appendChild(all);
    fillMonths();
  }

  function entriesFor(v) {
    const m = $('#month').value;
    const inMonth = e => m === 'all' || new Date(e.at).getMonth() === +m;
    if (v === 'all') return state.log.filter(inMonth);
    const [a, b] = yearRange(+v);
    return state.log.filter(e => { const d = new Date(e.at); return d >= a && d < b && inMonth(e); });
  }

  // Months in school-year order (Aug to Jul), labelled with how many harvests each holds.
  function fillMonths() {
    const sel = $('#month'), keep = sel.value || 'all', v = $('#year').value;
    const range = v === 'all' ? null : yearRange(+v);
    const counts = new Array(12).fill(0);
    state.log.forEach(e => {
      const d = new Date(e.at);
      if (e.type === 'harvest' && (!range || (d >= range[0] && d < range[1]))) counts[d.getMonth()]++;
    });
    sel.innerHTML = '';
    const all = document.createElement('option'); all.value = 'all'; all.textContent = 'All months'; sel.appendChild(all);
    for (let i = 0; i < 12; i++) {
      const mi = (i + 7) % 12;
      const o = document.createElement('option'); o.value = mi;
      o.textContent = new Date(2000, mi, 1).toLocaleDateString(undefined, { month: 'long' }) + (counts[mi] ? ' (' + counts[mi] + ')' : '');
      sel.appendChild(o);
    }
    sel.value = keep;
  }

  function render() {
    const v = $('#year').value;
    const list = entriesFor(v);
    const harv = list.filter(e => e.type === 'harvest');
    const onTime = harv.filter(e => !e.late);
    const booms = list.filter(e => e.type === 'explosion');

    // Stats
    const streak = bestStreak(harv);
    const stats = [
      [harv.length, 'assignments harvested'],
      [harv.length ? Math.round(onTime.length / harv.length * 100) + '%' : '-', 'done on time'],
      [booms.length, 'plants exploded'],
      [streak, 'longest on-time streak'],
    ];
    $('#stats').innerHTML = '';
    for (const [n, l] of stats) {
      const d = document.createElement('div'); d.className = 'stat';
      d.innerHTML = '<div class="n"></div><div class="l"></div>';
      d.querySelector('.n').textContent = n; d.querySelector('.l').textContent = l;
      $('#stats').appendChild(d);
    }

    renderHeat(v === 'all' ? schoolYearOf(new Date()) : +v);
    renderMonths(harv);
    renderShelf(harv);
    renderRows(list);
    renderGrove(harv, onTime.length);
  }

  // ---------- the grove ----------
  const tip = $('#tip');
  const grove = PG.Grove($('#grove'), {
    onHover(e, ev) {
      if (!e) { tip.classList.add('hidden'); return; }
      tip.innerHTML = '';
      const strong = document.createElement('strong'); strong.textContent = e.title; tip.appendChild(strong);
      const lines = [
        PG.SPECIES[e.species % PG.SPECIES.length].name + (e.course ? ' · ' + e.course : ''),
        'Harvested ' + new Date(e.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + (e.late ? ' · turned in late' : ' · on time'),
      ];
      for (const l of lines) { const d = document.createElement('div'); d.textContent = l; tip.appendChild(d); }
      tip.style.left = Math.min(window.innerWidth - 300, ev.clientX + 14) + 'px';
      tip.style.top = (ev.clientY + 14) + 'px';
      tip.classList.remove('hidden');
    },
    onLayout: placeMonthTags,
  });
  let groveEntries = [];

  function renderGrove(harv, onTime) {
    groveEntries = harv.slice().sort((a, b) => new Date(a.at) - new Date(b.at));
    grove.setEntries(groveEntries);
    $('#grove-empty').classList.toggle('hidden', groveEntries.length > 0);
    $('#grove-empty').textContent = $('#month').value !== 'all'
      ? 'Nothing harvested that month. Pick another month, or All months.'
      : 'Nothing harvested yet this year. When you finish an assignment, press DONE! HARVEST in your garden and it blooms here for good.';
    const n = groveEntries.length;
    $('#grove-sub').textContent = n
      ? n + (n === 1 ? ' assignment' : ' assignments') + ' in bloom, ' + onTime + ' of them on time. Oldest by the waterfall, newest by the spring.'
      : 'Every assignment you finish blooms here.';
  }

  // Month name tags beside the row where each month begins (only when there is room).
  function placeMonthTags(world) {
    const box = $('#month-tags');
    box.innerHTML = '';
    const canvas = $('#grove');
    const s = world.scale || 1;
    const room = canvas.offsetLeft;
    if (room < 170) return;
    const byRow = new Map();
    let lastKey = '';
    groveEntries.forEach((e, i) => {
      const d = new Date(e.at), key = d.getFullYear() + '-' + d.getMonth();
      if (key === lastKey) return;
      lastKey = key;
      const row = PG.GROVE.slot(i).row;
      if (!byRow.has(row)) byRow.set(row, []);
      byRow.get(row).push(d);
    });
    for (const [row, dates] of byRow) {
      const last = dates[dates.length - 1];
      const text = dates.length === 1
        ? last.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })
        : dates.map(d => d.toLocaleDateString(undefined, { month: 'short' })).join(' · ') + ' ' + last.getFullYear();
      const tag = document.createElement('div');
      tag.className = 'month-tag';
      tag.textContent = text;
      tag.style.top = (canvas.offsetTop + canvas.clientTop + (PG.GROVE.bedTop(row) - 2) * s) + 'px';
      tag.style.left = (room - 168) + 'px';
      box.appendChild(tag);
    }
  }

  // ---------- stats pop-up ----------
  const modal = $('#stats-modal');
  $('#open-stats').addEventListener('click', () => { modal.classList.remove('hidden'); $('#close-stats').focus(); });
  $('#close-stats').addEventListener('click', () => modal.classList.add('hidden'));
  modal.addEventListener('click', ev => { if (ev.target === modal) modal.classList.add('hidden'); });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !modal.classList.contains('hidden')) { ev.preventDefault(); modal.classList.add('hidden'); } });

  function bestStreak(harv) {
    let best = 0, cur = 0;
    harv.slice().sort((a, b) => new Date(a.at) - new Date(b.at)).forEach(e => {
      cur = e.late ? 0 : cur + 1; best = Math.max(best, cur);
    });
    return best;
  }

  function dayKey(d) { return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }

  function renderHeat(y) {
    const [a, b] = yearRange(y);
    const counts = {}, booms = {};
    for (const e of entriesFor(String(y))) {
      const k = dayKey(new Date(e.at));
      if (e.type === 'harvest') counts[k] = (counts[k] || 0) + 1; else booms[k] = true;
    }
    const heat = $('#heat'); heat.innerHTML = '';
    const start = new Date(a); start.setDate(start.getDate() - start.getDay());
    for (let d = new Date(start); d < b; d.setDate(d.getDate() + 1)) {
      const s = document.createElement('span');
      const k = dayKey(d);
      if (d < a) s.className = 'out';
      else if (booms[k]) s.className = 'boom';
      else if (counts[k]) s.className = 'l' + Math.min(3, counts[k]);
      s.title = d.toLocaleDateString() + (counts[k] ? ': ' + counts[k] + ' harvested' : '') + (booms[k] ? ' (explosion)' : '');
      heat.appendChild(s);
    }
  }

  function renderMonths(harv) {
    const ok = new Array(12).fill(0), late = new Array(12).fill(0);
    harv.forEach(e => { const m = (new Date(e.at).getMonth() + 5) % 12; (e.late ? late : ok)[m]++; });
    const max = Math.max(1, ...ok.map((n, i) => n + late[i]));
    const box = $('#months'); box.innerHTML = '';
    MONTHS.forEach((name, i) => {
      const m = document.createElement('div'); m.className = 'm';
      const l = document.createElement('div'); l.className = 'col late'; l.style.height = (late[i] / max * 110) + 'px';
      const g = document.createElement('div'); g.className = 'col'; g.style.height = (ok[i] / max * 110) + 'px';
      const lab = document.createElement('div'); lab.className = 'lab';
      lab.textContent = name + (ok[i] + late[i] ? ' ' + (ok[i] + late[i]) : '');
      m.append(l, g, lab); box.appendChild(m);
    });
  }

  function renderShelf(harv) {
    const counts = new Array(PG.SPECIES.length).fill(0);
    harv.forEach(e => counts[e.species]++);
    const shelf = $('#shelf'); shelf.innerHTML = '';
    PG.SPECIES.forEach((sp, i) => {
      const j = document.createElement('div'); j.className = 'jar' + (counts[i] ? '' : ' none');
      j.appendChild(PG.iconCanvas(i, 3, 4));
      const n = document.createElement('div'); n.textContent = sp.name;
      const c = document.createElement('div'); c.className = 'cnt'; c.textContent = 'x' + counts[i];
      j.append(n, c); shelf.appendChild(j);
    });
  }

  function renderRows(list) {
    const tb = $('#rows'); tb.innerHTML = '';
    list.sort((a, b) => new Date(b.at) - new Date(a.at)).forEach(e => {
      const tr = document.createElement('tr');
      const ic = document.createElement('td'); ic.className = 'ic';
      ic.appendChild(PG.iconCanvas(e.species, 1, 4));
      const cells = [new Date(e.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }), e.title, e.course || '', PG.fmtDue(e.due)];
      tr.appendChild(ic);
      cells.forEach(t => { const td = document.createElement('td'); td.textContent = t; tr.appendChild(td); });
      const res = document.createElement('td'); const tag = document.createElement('span');
      if (e.type === 'explosion') { tag.className = 'tag boom'; tag.textContent = 'EXPLODED'; }
      else if (e.late) { tag.className = 'tag late'; tag.textContent = 'LATE'; }
      else { tag.className = 'tag ok'; tag.textContent = 'ON TIME'; }
      res.appendChild(tag); tr.appendChild(res);
      tb.appendChild(tr);
    });
    if (!tb.children.length) tb.innerHTML = '<tr><td colspan="6" class="muted">Nothing harvested yet this year. Finish an assignment and press DONE! HARVEST in the garden.</td></tr>';
  }

  $('#year').addEventListener('change', () => { fillMonths(); render(); });
  $('#month').addEventListener('change', render);

  $('#export').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'pixel-garden-backup-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    URL.revokeObjectURL(a.href);
  });

  $('#import').addEventListener('change', async ev => {
    const f = ev.target.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (!data.plants || !Array.isArray(data.log)) throw new Error('not a Pixel Garden backup');
      PG.save(Object.assign(PG.emptyState(), data));
      state = PG.load();
      fillYears(); render();
      $('#backup-status').textContent = 'Backup loaded.';
    } catch (e) {
      $('#backup-status').textContent = 'Could not load that file: ' + e.message;
      $('#backup-status').classList.add('bad');
    }
  });

  $('.top h1').prepend(PG.iconCanvas(0, 2));
  fillYears();
  render();
})();
