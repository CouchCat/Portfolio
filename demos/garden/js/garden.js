// Main garden page: draws the plots, harvests plants, queues cutscenes.
(function () {
  const state = PG.load();
  let selected = null;
  let focusEvent = null;  // the letter just opened, highlighted in the mailbag
  let showDash = false;   // the big mailbag dashboard over the garden
  let hover = null;
  let layout = [];
  let cutsceneBusy = false;
  const effects = [];

  const $ = s => document.querySelector(s);
  const canvas = $('#garden');
  const ctx = canvas.getContext('2d');
  const tip = $('#tip');

  // ---------- data ----------
  function visiblePlants() {
    return Object.values(state.plants)
      .filter(p => p.status === 'growing' || p.status === 'exploded')
      .sort((a, b) => new Date(a.due) - new Date(b.due));
  }

  function persist() { PG.save(state); renderSide(); }

  function status(msg, bad) {
    const el = $('#status');
    el.textContent = msg;
    el.classList.toggle('bad', !!bad);
  }

  // ---------- late check + cutscenes ----------
  async function checkLate() {
    if (cutsceneBusy) return;
    const now = new Date();
    const due = Object.values(state.plants).filter(p => PG.isLate(p, now))
      .sort((a, b) => new Date(a.due) - new Date(b.due));
    if (!due.length) { document.title = 'Pixel Garden'; return; }
    if (document.visibilityState !== 'visible') { blinkTitle(); return; }
    cutsceneBusy = true;
    for (const p of due) {
      await PG.playCutscene(p);
      PG.explode(state, p.uid);
      persist();
    }
    cutsceneBusy = false;
    document.title = 'Pixel Garden';
  }

  let blinkTimer = null;
  function blinkTitle() {
    if (blinkTimer) return;
    let on = false;
    blinkTimer = setInterval(() => {
      if (document.visibilityState === 'visible') { clearInterval(blinkTimer); blinkTimer = null; document.title = 'Pixel Garden'; return; }
      on = !on;
      document.title = on ? '!! PLANT ABOUT TO BLOW !!' : 'Pixel Garden';
    }, 900);
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkLate(); });

  // ---------- drawing ----------
  const L = PG.LAYOUT;
  let scene = null;

  // Paint the static scenery once per garden size; only plants and effects redraw each frame.
  function ensureScene() {
    const rows = PG.rows(Math.max(visiblePlants().length, L.MIN_SLOTS));
    if (scene && scene.rows === rows) return;
    const W = L.W, H = PG.worldH(rows);
    canvas.width = W; canvas.height = H;
    const bg = document.createElement('canvas');
    bg.width = W; bg.height = H;
    const spec = PG.gardenSpec(rows);
    const fixtures = PG.paintScenery(bg.getContext('2d'), W, H, spec);
    scene = { rows, W, H, bg, spec, fixtures };
    fitCanvas();
  }

  // Scale by whole numbers when there is room, so every pixel stays the same size.
  function fitCanvas() {
    const avail = canvas.parentElement.clientWidth - 12;
    let s = avail / canvas.width;
    if (s >= 2) s = Math.floor(s);
    canvas.style.width = Math.floor(canvas.width * s) + 'px';
    canvas.style.height = Math.floor(canvas.height * s) + 'px';
  }
  window.addEventListener('resize', () => { if (scene) fitCanvas(); });

  function drawPlot(p, pos, i, now, t) {
    const bx = pos.x, by = pos.y;
    const sel = selected === p.uid, hov = hover === p.uid;
    layout.push({ uid: p.uid, x: bx - 3, y: by - 26, w: L.BW + 6, h: 26 + L.BD + L.FH + 4 });
    const highlight = sel ? '#ffe066' : hov ? 'rgba(255,255,255,0.75)' : null;
    if (p.status === 'exploded') {
      PG.drawBed(ctx, bx, by, { charred: true, t, highlight });
      PG.drawSprite(ctx, PG.STUMP, bx + 9, by + 10);
      PG.drawSmoke(ctx, bx + 16, by + 3, t, i);
      PG.drawSign(ctx, bx, by, '#e0393e');
      if (sel) arrowAt = { x: bx + 17, y: by - 16 };
      return;
    }
    const stage = PG.stage(p, now);
    PG.drawBed(ctx, bx, by, { highlight });
    const sway = stage >= 2 && Math.floor(t * 1.2 + i * 0.7) % 2 === 0 ? 1 : 0;
    PG.drawBedPlant(ctx, bx, by, p.species, stage, { sway, t, i, look: sel || hov ? 'gold' : 'dark' });
    if ((new Date(p.due) - now) < 86400000) PG.drawSign(ctx, bx, by, Math.floor(t * 3) % 2 ? '#f7d046' : '#f07c2a');
    if (sel) arrowAt = { x: bx + 17, y: by + 8 - PG.spriteFor(p.species, stage).length - 8 };
  }

  let arrowAt = null;

  function drawEffects(t) {
    for (const e of effects) {
      const age = t - e.start;
      if (age > 1.4) { e.done = true; continue; }
      const rise = Math.round(age * 18);
      ctx.globalAlpha = Math.max(0, 1 - age / 1.4);
      PG.drawSprite(ctx, PG.spriteFor(e.species, 4), e.x, e.y - rise);
      ctx.fillStyle = '#ffe066';
      for (const [dx, dy] of [[3, -27], [13, -25], [8, -31]]) {
        ctx.fillRect(e.x + dx, e.y + dy - rise, 1, 3); ctx.fillRect(e.x + dx - 1, e.y + dy + 1 - rise, 3, 1);
      }
      ctx.globalAlpha = 1;
    }
    for (let i = effects.length - 1; i >= 0; i--) if (effects[i].done) effects.splice(i, 1);
  }

  let drawn = 0;
  function loop(ms) {
    requestAnimationFrame(loop);
    if (ms - drawn < 30) return; // pixel art needs no more than 30 frames a second
    drawn = ms;
    const t = ms / 1000;
    const now = new Date();
    const hour = now.getHours();
    ensureScene();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(scene.bg, 0, 0);
    PG.drawSceneFx(ctx, scene, t, hour);
    layout = [];
    arrowAt = null;
    const plants = visiblePlants();
    const slots = scene.rows * L.COLS;
    for (let i = 0; i < slots; i++) {
      const pos = PG.bedPos(i);
      if (plants[i]) drawPlot(plants[i], pos, i, now, t);
      else PG.drawBed(ctx, pos.x, pos.y);
    }
    drawEffects(t);
    if (!scene.folk || scene.folk.rows !== scene.rows) { scene.folk = PG.gardenFolk(scene.rows); scene.folk.rows = scene.rows; }
    PG.drawFolk(ctx, scene.folk, t);
    PG.drawLighting(ctx, scene, hour, t);
    if (arrowAt) PG.drawArrow(ctx, arrowAt.x, arrowAt.y + Math.round(Math.abs(Math.sin(t * 4)) * -2));
    drawMail(t);
    $('#empty-hint').classList.toggle('hidden', plants.length > 0);
  }

  // ---------- mail bird and letters ----------
  function droppedLetters(nowMs) {
    return Object.values(state.events || {})
      .filter(e => !e.opened && +new Date(e.dropAt) <= nowMs)
      .sort((a, b) => new Date(a.dropAt) - new Date(b.dropAt));
  }

  function drawMail(t) {
    const nowMs = Date.now(), W = scene.W, H = scene.H, hits = [];
    const pending = Object.values(state.events || {}).some(e => !e.opened && +new Date(e.dropAt) > nowMs);
    droppedLetters(nowMs).forEach((e, k) => {
      const spot = PG.letterSpot(k);
      const age = (nowMs - new Date(e.dropAt)) / 2400;
      let x = spot.x, y = spot.y;
      if (age < 1) {
        // falling from where the bird was when it let go, fluttering side to side
        const from = PG.birdAt(+new Date(e.dropAt) / 1000, W, H);
        x = Math.round(from.x + (spot.x - from.x) * age + Math.sin(age * 10) * 3 * (1 - age));
        y = Math.round(from.y + 3 + (spot.y - from.y - 3) * age * age);
      }
      const sign = age < 1 ? null : (Math.floor(t * 3 + k) % 2 ? '#ffe066' : '#f07c2a');
      PG.drawLetter(ctx, x, y, { sign, bob: Math.floor(t * 2 + k * 0.7) % 2 ? -1 : 0, hover: hover === 'ev:' + e.uid });
      hits.unshift({ uid: e.uid, kind: 'letter', x: x - 1, y: y - 14, w: 10, h: 20 });
    });
    const b = PG.birdAt(nowMs / 1000, W, H);
    PG.drawBird(ctx, b.x, b.y, b.dir, Math.floor(t * 6) % 2 === 0, pending);
    hits.unshift({ uid: 'bird', kind: 'bird', x: b.x - 14, y: b.y - 9, w: 28, h: 19 });
    layout = hits.concat(layout);
  }

  function openEvent(uid) {
    const e = state.events && state.events[uid];
    if (!e) return;
    focusEvent = uid;
    if (!e.opened) { e.opened = true; e.openedAt = new Date().toISOString(); }
    showDash = true;
    persist();
    const card = document.querySelector('#dash-cards [data-uid="' + CSS.escape(uid) + '"]');
    if (card) card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  function openEventsList() {
    focusEvent = null;
    showDash = true;
    renderSide();
    $('#mail-dash').scrollTop = 0;
  }

  // ---------- pointer ----------
  function hit(ev) {
    const r = canvas.getBoundingClientRect();
    const x = (ev.clientX - r.left - canvas.clientLeft) * canvas.width / canvas.clientWidth;
    const y = (ev.clientY - r.top - canvas.clientTop) * canvas.height / canvas.clientHeight;
    return layout.find(c => x >= c.x && x < c.x + c.w && y >= c.y && y < c.y + c.h);
  }
  canvas.addEventListener('mousemove', ev => {
    const c = hit(ev);
    hover = !c ? null : c.kind === 'letter' ? 'ev:' + c.uid : c.uid;
    canvas.style.cursor = c ? 'pointer' : 'default';
    if (c && c.kind) {
      tip.innerHTML = '';
      const strong = document.createElement('strong');
      const line = document.createElement('div');
      if (c.kind === 'bird') {
        const unread = droppedLetters(Date.now()).length;
        strong.textContent = 'Mail bird';
        line.textContent = 'Click to see all your events' + (unread ? ' (' + unread + ' unopened)' : '');
      } else {
        strong.textContent = state.events[c.uid].title;
        line.textContent = 'Event letter. Click to open it.';
      }
      tip.append(strong, line);
      tip.style.left = (ev.clientX + 14) + 'px';
      tip.style.top = (ev.clientY + 14) + 'px';
      tip.classList.remove('hidden');
    } else if (c) {
      const p = state.plants[c.uid];
      const now = new Date();
      tip.innerHTML = '';
      const strong = document.createElement('strong'); strong.textContent = p.title; tip.appendChild(strong);
      const line = document.createElement('div');
      line.textContent = p.status === 'exploded' ? 'EXPLODED. Was due ' + PG.fmtDue(p.due, p.allDay) : PG.fmtLeft(p.due, now) + ' · ' + PG.STAGE_NAMES[PG.stage(p, now)];
      tip.appendChild(line);
      tip.style.left = (ev.clientX + 14) + 'px';
      tip.style.top = (ev.clientY + 14) + 'px';
      tip.classList.remove('hidden');
    } else tip.classList.add('hidden');
  });
  canvas.addEventListener('mouseleave', () => { hover = null; tip.classList.add('hidden'); });
  canvas.addEventListener('click', ev => {
    const c = hit(ev);
    if (c && c.kind === 'bird') { openEventsList(); return; }
    if (c && c.kind === 'letter') { openEvent(c.uid); return; }
    selected = c ? c.uid : null;
    renderSide();
  });

  // ---------- side panels ----------
  function renderSide() {
    renderInfo();
    renderDash();
    renderList();
    const all = Object.values(state.plants);
    const harvested = all.filter(p => p.status === 'harvested').length;
    $('#basket').textContent = harvested;
    const now = new Date();
    const growing = all.filter(p => p.status === 'growing');
    const soon = growing.filter(p => new Date(p.due) - now < 86400000).length;
    const week = growing.filter(p => new Date(p.due) - now < 7 * 86400000).length;
    const boom = all.filter(p => p.status === 'exploded').length;
    const chips = [['', growing.length, 'growing'], ['warn', soon, 'due within a day'], ['', week, 'due this week'], ['', harvested, 'harvested']];
    if (boom) chips.push(['bad', boom, 'exploded']);
    const letters = droppedLetters(Date.now()).length;
    if (letters) chips.push(['warn', letters, letters === 1 ? 'letter to open' : 'letters to open']);
    const box = $('#chips');
    box.innerHTML = '';
    for (const [cls, n, label] of chips) {
      const c = document.createElement('span'); c.className = 'chip ' + cls;
      const b = document.createElement('b'); b.textContent = n;
      c.append(b, document.createTextNode(label));
      box.appendChild(c);
    }
  }

  function renderInfo() {
    const box = $('#info');
    const p = selected && state.plants[selected];
    box.innerHTML = '';
    if (!p || (p.status !== 'growing' && p.status !== 'exploded')) {
      box.innerHTML = '<p class="muted">Click a plant to see its assignment.</p>';
      return;
    }
    const now = new Date();
    const head = document.createElement('div'); head.className = 'info-head';
    head.appendChild(PG.iconCanvas(p.species, 3, p.status === 'exploded' ? 4 : PG.stage(p, now)));
    const meta = document.createElement('div');
    const h = document.createElement('h3'); h.textContent = p.title; meta.appendChild(h);
    const sp = document.createElement('div'); sp.className = 'muted';
    sp.textContent = PG.SPECIES[p.species].name + (p.status === 'exploded' ? ' · exploded' : ' · ' + PG.STAGE_NAMES[PG.stage(p, now)]);
    meta.appendChild(sp);
    head.appendChild(meta); box.appendChild(head);

    const due = document.createElement('p');
    due.innerHTML = '<b>Due:</b> ';
    due.appendChild(document.createTextNode(PG.fmtDue(p.due, p.allDay) + ' (' + PG.fmtLeft(p.due, now) + ')'));
    box.appendChild(due);

    if (p.status === 'growing') {
      const bar = document.createElement('div'); bar.className = 'bar';
      const fill = document.createElement('div'); fill.style.width = Math.round(PG.growth(p, now) * 100) + '%';
      bar.appendChild(fill); box.appendChild(bar);
    }

    const course = document.createElement('p');
    course.innerHTML = '<b>Class:</b> ';
    const ci = document.createElement('input'); ci.value = p.course || ''; ci.placeholder = 'add a class name';
    ci.addEventListener('change', () => { p.course = ci.value.trim(); p.courseEdited = true; p.changedAt = new Date().toISOString(); persist(); });
    course.appendChild(ci); box.appendChild(course);

    if (p.description) {
      const d = document.createElement('p'); d.className = 'desc'; d.textContent = p.description.slice(0, 400); box.appendChild(d);
    }
    const actions = document.createElement('div'); actions.className = 'actions';
    const hv = document.createElement('button'); hv.className = 'pixel-btn good';
    hv.textContent = p.status === 'exploded' ? 'TURNED IN LATE: CLEAR IT' : 'DONE! HARVEST';
    hv.addEventListener('click', () => doHarvest(p.uid));
    actions.appendChild(hv);
    box.appendChild(actions);
  }

  // The mailbag: a big dashboard over the garden with every event letter as a card.
  function renderDash() {
    const dash = $('#mail-dash');
    dash.classList.toggle('hidden', !showDash);
    if (!showDash) return;
    const nowMs = Date.now(), now = new Date();
    const all = Object.values(state.events || {});
    const byDue = (a, b) => new Date(a.due) - new Date(b.due);
    const fresh = all.filter(e => !e.opened && +new Date(e.dropAt) <= nowMs).sort(byDue);
    const coming = all.filter(e => !fresh.includes(e) && new Date(e.due) >= now).sort(byDue);
    const past = all.filter(e => !fresh.includes(e) && new Date(e.due) < now).sort((a, b) => byDue(b, a));
    $('#dash-sub').textContent = all.length
      ? fresh.length + ' new · ' + coming.length + ' coming up · ' + past.length + ' past'
      : 'No events yet.';
    const box = $('#dash-cards');
    box.innerHTML = '';
    const section = (title, list, cls) => {
      if (!list.length) return;
      const h = document.createElement('h3'); h.className = 'dash-section'; h.textContent = title; box.appendChild(h);
      const grid = document.createElement('div'); grid.className = 'dash-grid'; box.appendChild(grid);
      for (const e of list) grid.appendChild(card(e, cls));
    };
    const card = (e, cls) => {
      const c = document.createElement('div');
      c.className = 'dash-card ' + cls + (e.uid === focusEvent ? ' focus' : '');
      c.dataset.uid = e.uid;
      const top = document.createElement('div'); top.className = 'dash-card-top';
      const icon = document.createElement('canvas'); icon.width = 10; icon.height = 22; icon.className = 'letter-icon';
      PG.drawLetter(icon.getContext('2d'), 1, 15, { sign: cls === 'new' ? '#ffe066' : null });
      const title = document.createElement('h4'); title.textContent = e.title;
      top.append(icon, title);
      if (cls === 'new') { const b = document.createElement('span'); b.className = 'dash-badge'; b.textContent = 'NEW'; top.appendChild(b); }
      c.appendChild(top);
      const when = document.createElement('div'); when.className = 'dash-when';
      const arriving = !e.opened && +new Date(e.dropAt) > nowMs;
      const rel = new Date(e.due) < now ? 'already happened' : PG.fmtLeft(e.due, now).replace(' left', ' from now');
      when.textContent = PG.fmtDue(e.due, e.allDay) + ' · ' + rel + (arriving ? ' · letter on its way' : '');
      c.appendChild(when);
      if (e.description) { const d = document.createElement('p'); d.className = 'dash-desc'; d.textContent = e.description.slice(0, 280); c.appendChild(d); }
      const actions = document.createElement('div'); actions.className = 'dash-actions';
      const cal = document.createElement('a'); cal.href = 'almanac.html#event=' + encodeURIComponent(e.uid);
      cal.className = 'pixel-btn small-btn'; cal.textContent = 'VIEW IN CALENDAR';
      cal.addEventListener('click', () => { if (!e.opened) { e.opened = true; e.openedAt = new Date().toISOString(); PG.save(state); } });
      actions.appendChild(cal);
      if (!e.opened) {
        const r = document.createElement('button'); r.type = 'button'; r.className = 'pixel-btn small-btn good'; r.textContent = 'MARK READ';
        r.addEventListener('click', ev => { ev.stopPropagation(); openEvent(e.uid); });
        actions.appendChild(r);
      }
      c.appendChild(actions);
      return c;
    };
    section('New letters', fresh, 'new');
    section('Coming up', coming, 'coming');
    section('Already happened', past, 'past');
    if (!all.length) box.innerHTML = '<p class="dash-empty">No events yet. When the calendar has a test, trip or other event, the pigeon brings a letter for it.</p>';
  }
  $('#dash-close').addEventListener('click', () => { showDash = false; focusEvent = null; renderSide(); });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && showDash) { ev.preventDefault(); showDash = false; focusEvent = null; renderSide(); } });

  function doHarvest(uid) {
    const p = state.plants[uid];
    const cell = layout.find(c => c.uid === uid);
    if (cell && p.status === 'growing') {
      effects.push({ species: p.species, x: cell.x + 3 + 9, y: cell.y + 26 + 8, start: performance.now() / 1000 });
      chime();
    }
    const wasExploded = p.status === 'exploded';
    PG.harvest(state, uid);
    selected = null;
    persist();
    status(wasExploded ? `Cleared the crater. "${p.title}" is logged as turned in late.` : `Harvested "${p.title}" into your collection.`);
  }

  function chime() {
    try {
      const a = new (window.AudioContext || window.webkitAudioContext)();
      [523, 659, 784, 1047].forEach((f, i) => {
        const o = a.createOscillator(), g = a.createGain();
        o.type = 'square'; o.frequency.value = f;
        g.gain.setValueAtTime(0.05, a.currentTime + i * 0.08);
        g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + i * 0.08 + 0.15);
        o.connect(g).connect(a.destination); o.start(a.currentTime + i * 0.08); o.stop(a.currentTime + i * 0.08 + 0.16);
      });
    } catch (e) { /* no sound */ }
  }

  function renderList() {
    const ul = $('#upcoming');
    ul.innerHTML = '';
    const now = new Date();
    for (const p of visiblePlants()) {
      const li = document.createElement('li');
      if (p.uid === selected) li.classList.add('sel');
      if (p.status === 'exploded') li.classList.add('late');
      li.appendChild(PG.iconCanvas(p.species, 1, p.status === 'exploded' ? 4 : PG.stage(p, now)));
      const s = document.createElement('span'); s.className = 'grow';
      s.textContent = p.title;
      const d = document.createElement('span'); d.className = 'when';
      d.textContent = p.status === 'exploded' ? 'BOOM' : PG.fmtLeft(p.due, now);
      li.append(s, d);
      li.addEventListener('click', () => { selected = p.uid; renderSide(); });
      ul.appendChild(li);
    }
    if (!ul.children.length) ul.innerHTML = '<li class="muted">Nothing planted yet.</li>';
  }

  // ---------- controls ----------
  $('#manual-form').addEventListener('submit', ev => {
    ev.preventDefault();
    const title = $('#m-title').value.trim();
    const due = $('#m-due').value;
    if (!title || !due) return;
    const p = PG.addManual(state, title, new Date(due).toISOString(), $('#m-course').value.trim());
    selected = p.uid;
    ev.target.reset();
    persist();
    status(`Planted a ${PG.SPECIES[p.species].name.toLowerCase()} for "${title}".`);
    checkLate();
  });

  window.addEventListener('resize', () => tip.classList.add('hidden'));

  // ---------- start ----------
  $('.top h1').prepend(PG.iconCanvas(0, 2));
  renderSide();
  requestAnimationFrame(loop);
  checkLate();
  setInterval(checkLate, 30000);
  setInterval(renderSide, 60000);

  // Expose for testing in the console.
  window.PG.state = state;
})();
