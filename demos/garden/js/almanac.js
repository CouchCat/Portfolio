// Planting Almanac: a full-page month calendar with every assignment (plant) and event (letter).
(function () {
  const $ = s => document.querySelector(s);
  let state = PG.load();
  const today = new Date();
  let view = new Date(today.getFullYear(), today.getMonth(), 1);
  let selected = null; // { kind: 'plant'|'letter'|'day', uid | date }
  let flashUid = null;

  const dayKey = d => d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();

  // Everything that belongs on the calendar, grouped by day.
  function items() {
    const map = new Map();
    const add = (d, it) => { const k = dayKey(d); if (!map.has(k)) map.set(k, []); map.get(k).push(it); };
    for (const p of Object.values(state.plants)) {
      if (p.status === 'removed') continue;
      add(new Date(p.due), { kind: 'plant', uid: p.uid, title: p.title, due: p.due, ref: p });
    }
    for (const e of Object.values(state.events || {})) {
      add(new Date(e.due), { kind: 'letter', uid: e.uid, title: e.title, due: e.due, ref: e });
    }
    for (const list of map.values()) list.sort((a, b) => new Date(a.due) - new Date(b.due));
    return map;
  }

  function render() {
    const map = items();
    $('#alm-month').textContent = view.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
    const nPlants = Object.values(state.plants).filter(p => p.status === 'growing').length;
    const unread = Object.values(state.events || {}).filter(e => !e.opened).length;
    $('#alm-sub').textContent = nPlants + ' growing assignment' + (nPlants === 1 ? '' : 's') + ', ' + unread + ' unopened letter' + (unread === 1 ? '' : 's') + '. Click anything for details.';

    const grid = $('#alm-grid');
    grid.innerHTML = '';
    for (let i = 0; i < 7; i++) {
      const h = document.createElement('div'); h.className = 'alm-dow';
      h.textContent = new Date(2026, 1, 1 + i).toLocaleDateString(undefined, { weekday: 'short' }); // Feb 1 2026 is a Sunday
      grid.appendChild(h);
    }
    const start = new Date(view); start.setDate(1 - view.getDay());
    const weeks = Math.ceil((view.getDay() + new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate()) / 7);
    grid.style.setProperty('--weeks', weeks);
    for (let i = 0; i < weeks * 7; i++) {
      const d = new Date(start); d.setDate(start.getDate() + i);
      const cell = document.createElement('div');
      cell.className = 'alm-day';
      if (d.getMonth() !== view.getMonth()) cell.classList.add('other');
      if (dayKey(d) === dayKey(today)) cell.classList.add('today');
      if (selected && selected.kind === 'day' && selected.date === dayKey(d)) cell.classList.add('sel');
      const num = document.createElement('div'); num.className = 'alm-num'; num.textContent = d.getDate();
      cell.appendChild(num);
      const list = map.get(dayKey(d)) || [];
      const max = 4;
      list.slice(0, list.length > max ? max - 1 : max).forEach(it => cell.appendChild(chip(it)));
      if (list.length > max) {
        const more = document.createElement('button'); more.type = 'button'; more.className = 'alm-more';
        more.textContent = '+' + (list.length - max + 1) + ' more';
        more.addEventListener('click', ev => { ev.stopPropagation(); select({ kind: 'day', date: dayKey(d), d, list }); });
        cell.appendChild(more);
      }
      cell.addEventListener('click', () => { if (list.length) select({ kind: 'day', date: dayKey(d), d, list }); });
      grid.appendChild(cell);
    }
    renderDetail();
  }

  function chip(it) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'alm-chip ' + it.kind;
    b.dataset.uid = it.uid;
    if (it.kind === 'letter' && !it.ref.opened) b.classList.add('unread');
    if (it.kind === 'plant') {
      b.classList.add(it.ref.status);
      b.appendChild(PG.iconCanvas(it.ref.species, 1, it.ref.status === 'growing' ? PG.stage(it.ref, today) : 4));
    } else {
      const c = document.createElement('canvas'); c.width = 10; c.height = 22; c.className = 'alm-letter-icon';
      PG.drawLetter(c.getContext('2d'), 1, 15, { sign: it.ref.opened ? null : '#ffe066' });
      b.appendChild(c);
    }
    const t = document.createElement('span'); t.textContent = it.title; b.appendChild(t);
    if (selected && selected.uid === it.uid) b.classList.add('sel');
    if (flashUid === it.uid) b.classList.add('flash');
    b.addEventListener('click', ev => { ev.stopPropagation(); select({ kind: it.kind, uid: it.uid }); });
    return b;
  }

  function select(sel) {
    selected = sel;
    if (sel.kind === 'letter') {
      const e = state.events[sel.uid];
      if (e && !e.opened) { e.opened = true; e.openedAt = new Date().toISOString(); PG.save(state); }
    }
    render();
  }

  function renderDetail() {
    const box = $('#alm-detail');
    box.innerHTML = '';
    if (!selected) { box.classList.add('hidden'); return; }
    box.classList.remove('hidden');
    const close = document.createElement('button'); close.type = 'button'; close.className = 'pixel-btn small-btn alm-close'; close.textContent = 'CLOSE';
    close.addEventListener('click', () => { selected = null; render(); });
    box.appendChild(close);
    if (selected.kind === 'day') {
      const h = document.createElement('h3'); h.textContent = selected.d.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
      box.appendChild(h);
      for (const it of selected.list) box.appendChild(chip(it));
      return;
    }
    const now = new Date();
    if (selected.kind === 'plant') {
      const p = state.plants[selected.uid]; if (!p) return;
      const head = document.createElement('div'); head.className = 'info-head';
      head.appendChild(PG.iconCanvas(p.species, 3, p.status === 'growing' ? PG.stage(p, now) : 4));
      const meta = document.createElement('div');
      const h = document.createElement('h3'); h.textContent = p.title; meta.appendChild(h);
      const sub = document.createElement('div'); sub.className = 'muted';
      sub.textContent = 'Assignment · ' + PG.SPECIES[p.species].name + ' · ' + ({ growing: PG.STAGE_NAMES[PG.stage(p, now)], harvested: 'harvested', exploded: 'exploded' }[p.status] || p.status);
      meta.appendChild(sub); head.appendChild(meta); box.appendChild(head);
      line(box, 'Due', PG.fmtDue(p.due, p.allDay) + (p.status === 'growing' ? ' (' + PG.fmtLeft(p.due, now) + ')' : ''));
      if (p.course) line(box, 'Class', p.course);
      if (p.description) { const d = document.createElement('p'); d.className = 'desc'; d.textContent = p.description.slice(0, 400); box.appendChild(d); }
      const actions = document.createElement('div'); actions.className = 'actions';
      const g = document.createElement('a'); g.href = 'index.html'; g.className = 'pixel-btn'; g.textContent = 'GO TO GARDEN'; actions.appendChild(g);
      box.appendChild(actions);
    } else {
      const e = state.events[selected.uid]; if (!e) return;
      const h = document.createElement('h3'); h.textContent = e.title; box.appendChild(h);
      const sub = document.createElement('div'); sub.className = 'muted'; sub.textContent = 'Event · delivered by the carrier pigeon'; box.appendChild(sub);
      line(box, 'When', PG.fmtDue(e.due, e.allDay) + (new Date(e.due) < now ? ' (already happened)' : ' (' + PG.fmtLeft(e.due, now).replace(' left', ' from now') + ')'));
      if (e.description) { const d = document.createElement('p'); d.className = 'desc'; d.textContent = e.description.slice(0, 400); box.appendChild(d); }
    }
  }

  function line(box, label, text) {
    const p = document.createElement('p'); const b = document.createElement('b'); b.textContent = label + ': ';
    p.append(b, document.createTextNode(text)); box.appendChild(p);
  }

  // almanac.html#event=<uid> comes from a letter's VIEW IN CALENDAR button.
  function jumpFromHash() {
    const uid = new URLSearchParams(location.hash.slice(1)).get('event');
    if (!uid || !state.events || !state.events[uid]) return;
    const d = new Date(state.events[uid].due);
    view = new Date(d.getFullYear(), d.getMonth(), 1);
    flashUid = uid;
    selected = { kind: 'letter', uid };
    history.replaceState(null, '', location.pathname);
    render();
    const el = document.querySelector('#alm-grid .alm-chip[data-uid="' + CSS.escape(uid) + '"]');
    if (el) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    setTimeout(() => { flashUid = null; }, 3000);
  }

  $('#alm-prev').addEventListener('click', () => { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); render(); });
  $('#alm-next').addEventListener('click', () => { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); render(); });
  $('#alm-today').addEventListener('click', () => { view = new Date(today.getFullYear(), today.getMonth(), 1); render(); });
  document.addEventListener('keydown', ev => {
    if (ev.key === 'Escape' && selected) { ev.preventDefault(); selected = null; render(); }
    if (ev.target.tagName === 'INPUT') return;
    if (ev.key === 'ArrowLeft') $('#alm-prev').click();
    if (ev.key === 'ArrowRight') $('#alm-next').click();
  });

  $('.top h1').prepend(PG.iconCanvas(0, 2));
  render();
  jumpFromHash();
  window.addEventListener('hashchange', jumpFromHash);
})();
