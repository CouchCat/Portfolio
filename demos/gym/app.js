(function () {
  const $ = function (id) { return document.getElementById(id); };
  const SHORT = { FX1: "Floor 1", FX2: "Floor 2", PH: "Pommel", SR: "Rings", VT1: "Vault 1", VT2: "Vault 2", PB: "P-bars", HB: "High bar", TR: "Track/rod" };
  const ICONS = {
    FX: "M2 17 7 8h15l-5 9zM5 12h14", PH: "M4 10h16v4H4zM7 14l-2 6M17 14l2 6M8 10c0-4 3-4 3 0M13 10c0-4 3-4 3 0",
    SR: "M7 2v9M17 2v9M7 11a3 3 0 1 0 .01 0M17 11a3 3 0 1 0 .01 0", VT: "M9 8c4-2 9-2 12 0v4H9zM15 12v8M2 20l6-3",
    PB: "M2 7h20M5 10h17M6 7v13M18 7v13", HB: "M4 21V4h16v17M1 21h6M17 21h6", TR: "M2 12h20M3 19l3-7 3 7 3-7 3 7 3-7 3 7",
  };
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const pad = function (n) { return String(n).padStart(2, "0"); };
  const hhmm = function (m) { return pad(Math.floor(m / 60)) + ":" + pad(Math.floor(m % 60)); };
  const dateStr = function (d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); };
  const clamp = function (v, a, b) { return Math.max(a, Math.min(b, v)); };
  const pct = function (v) { return v * 100 + "%"; };
  const bare = function (m) { return fmt(m).slice(0, -3); };
  const mins = function (n) { const h = Math.floor(n / 60), m = n % 60; return n < 60 ? n + " min" : h + " hr" + (m ? " " + m + " min" : ""); };
  function el(tag, cls, text) { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function changeText(o) { return o.cancel ? o.note || "Practice cancelled today." : "Schedule change" + (o.note ? ": " + o.note : " for this day."); }

  const S = { date: dateStr(new Date()), s: null, e: null, set: null, only: false, filt: new Set(), open: new Set(), sel: null, over: "auto", view: store.get("demo-gym.view") === "plan" ? "plan" : "hall" };
  if (/^[12]$/.test(store.get("demo-gym.weekOverride"))) S.over = store.get("demo-gym.weekOverride");
  let D = null, gl = true;

  function resolve(d) {
    const c = cycleInfo(d), ymd = dateStr(d);
    return { week: S.over === "auto" ? c.week : Number(S.over), dayKey: c.dayKey, dayName: c.dayName, ymd: ymd, change: dayOverride(ymd) };
  }
  const minuteNow = function () { const n = new Date(); return n.getHours() * 60 + n.getMinutes(); };

  function loadDay() {
    if (!S.date) { D = null; return; }
    const p = S.date.split("-").map(Number), r = resolve(new Date(p[0], p[1] - 1, p[2], 12));
    const blocks = dayEntries(r.week, r.dayKey, r.ymd).map(function (x) {
      return { group: x[0], s: toMin(x[1]), e: toMin(x[2]), events: x[3].split(/\s+/).filter(Boolean), label: x[4], mine: x[0] === MY_GROUP };
    });
    const mine = myRotations(r.week, r.dayKey, r.ymd), span = function (l) {
      return l.length ? { s: Math.min.apply(null, l.map(function (x) { return x.s; })), e: Math.max.apply(null, l.map(function (x) { return x.e; })) } : null;
    };
    D = Object.assign(r, { blocks: blocks, mine: mine, gym: span(blocks), practice: span(mine) || span(blocks), today: S.date === dateStr(new Date()) });
  }
  function wholePractice() {
    if (D && D.practice) { S.s = D.practice.s; S.e = D.practice.e; }
  }
  const range = function () { return { s: Math.min(Math.max(D.gym.s, D.practice.s - 90), S.s), e: Math.max(Math.min(D.gym.e, D.practice.e + 90), S.e) }; };
  const problem = function () {
    if (!D || S.s == null || S.e == null) return "Pick a date, start and end time.";
    if (S.e <= S.s) return "End time must be after the start time.";
    if (!D.blocks.length) return D.change && D.change.cancel ? changeText(D.change) : "No schedule data for " + D.dayName + " (no practice listed).";
    return "";
  };
  const isLive = function () { return D && D.today && D.gym && minuteNow() >= range().s && minuteNow() < range().e; };
  function lookAt() {
    if (S.set != null) return clamp(S.set, range().s, range().e);
    return isLive() ? minuteNow() : S.s;
  }

  // ---------- now ----------
  let count = null;
  function renderNow() {
    const now = new Date(), r = resolve(now), m = minuteNow(), rots = myRotations(r.week, r.dayKey, r.ymd);
    const i = rots.findIndex(function (x) { return m >= x.s && m < x.e; }), later = rots.find(function (x) { return x.s > m; });
    let when, what, next = "", note = "Sample schedule. You are in " + MY_GROUP + ".";
    if (i >= 0) {
      const nx = rots[i + 1];
      when = "On now"; what = rots[i].label; count = { to: rots[i].e, word: "left" };
      next = nx ? "Next at " + fmt(nx.s) + ": " + nx.label : "Last rotation. Practice ends " + fmt(rots[i].e) + ".";
    } else if (later) {
      const first = later === rots[0];
      when = first ? "Practice starts " + fmt(later.s) : "Break until " + fmt(later.s);
      what = later.label; count = { to: later.s, word: "to go" };
      next = (first ? "First rotation, " : "Up next, ") + rng(later.s, later.e);
    } else {
      when = rots.length ? "Practice is over. Next up" : "No rotations today. Next up"; count = null; what = "None found"; next = "No upcoming rotations in the next 14 days.";
      for (let k = 1; k <= 14; k++) {
        const q = resolve(new Date(now.getFullYear(), now.getMonth(), now.getDate() + k, 12)), l = myRotations(q.week, q.dayKey, q.ymd);
        if (l.length) { what = l[0].label; next = q.dayName + " at " + fmt(l[0].s); break; }
      }
    }
    if (r.change) { note = changeText(r.change); if (r.change.cancel) when = "Cancelled today. Next up"; }
    $("nowWhen").textContent = when; $("nowWhat").textContent = what; $("nowNext").textContent = next;
    $("nowWhat").classList.toggle("long", what.length > 14);
    $("nowNote").textContent = note; $("nowNote").hidden = !note;
    tick();
  }
  let lastMin = -1, lastDay = dateStr(new Date());
  function tick() {
    const n = new Date(), sec = n.getHours() * 3600 + n.getMinutes() * 60 + n.getSeconds();
    $("clock").textContent = DAY_KEYS[n.getDay()] + " " + MONTHS[n.getMonth()] + " " + n.getDate() + ", " + fmt(minuteNow());
    if (count) {
      const left = count.to * 60 - sec;
      if (left <= 0) { count = null; renderNow(); return; }
      const h = Math.floor(left / 3600), c = $("nowCount");
      c.textContent = (h ? h + ":" + pad(Math.floor(left % 3600 / 60)) : Math.floor(left / 60)) + ":" + pad(left % 60);
      c.appendChild(el("span", "", " " + count.word));
    }
    $("nowCount").hidden = !count;
    if (n.getMinutes() !== lastMin) {
      const first = lastMin < 0; lastMin = n.getMinutes();
      if (first) return;
      if (dateStr(n) !== lastDay) { lastDay = dateStr(n); buildDays(); loadDay(); }
      renderNow(); render();
    }
  }

  // ---------- rail ----------
  const bar = $("bar");
  function renderRail(bad) {
    const ok = D && D.gym && S.s != null && S.e != null && S.e > S.s;
    $("dayTitle").textContent = D ? (D.today ? "Today's" : D.dayName + "'s") + " rotations" : "Rotations";
    $("dayTag").textContent = D ? "Week " + D.week + (S.over !== "auto" ? " (forced)" : "") + (D.change ? ", changed" : "") : "";
    $("fStart").value = S.s == null ? "" : hhmm(S.s); $("fEnd").value = S.e == null ? "" : hhmm(S.e);
    bar.hidden = $("axis").hidden = !ok;
    $("railNone").hidden = !!ok; $("railNone").textContent = bad;
    const steps = $("steps"), agenda = $("agenda"), axis = $("axis");
    steps.textContent = agenda.textContent = axis.textContent = "";
    $("toNow").hidden = !(S.set != null && isLive());
    if (!ok) { agenda.appendChild(el("li", "none", D && D.change && D.change.cancel ? changeText(D.change) : "No rotations on this day.")); return; }
    const R = range(), at = function (m) { return pct((m - R.s) / (R.e - R.s)); }, m = D.today ? minuteNow() : -1, cut = S.s > D.practice.s || S.e < D.practice.e;
    D.mine.forEach(function (x) {
      const a = Math.max(x.s, S.s), b = Math.min(x.e, S.e), out = b <= a, part = !out && (a > x.s || b < x.e);
      const cls = (m >= x.s && m < x.e ? "current " : x.e <= m ? "past " : "") + (out ? "out" : part ? "part" : "");
      const partText = part ? (a > x.s && b < x.e ? rng(a, b) + " only" : a > x.s ? "from " + fmt(a) : "until " + fmt(b)) : "";
      const split = x.label.indexOf(" | ") >= 0 ? "Group splits in two" : "";
      const li = el("li", cls);
      li.style.left = at(x.s); li.style.width = pct((x.e - x.s) / (R.e - R.s));
      li.appendChild(el("small", "", bare(x.s))); li.appendChild(el("b", "", x.label));
      li.dataset.tip = [rng(x.s, x.e), x.label, partText && "You are here " + partText, split].filter(Boolean).join("\n");
      steps.appendChild(li);
      const row = el("li", cls);
      if (cls.indexOf("current") === 0) row.setAttribute("aria-current", "true");
      row.style.setProperty("--len", (x.e - x.s) / 15);
      row.appendChild(el("span", "t", rng(x.s, x.e))); row.appendChild(el("b", "", x.label));
      const extra = partText || (split && "split") || "";
      if (extra) row.appendChild(el("i", "", extra));
      agenda.appendChild(row);
    });
    if (!D.mine.length) { steps.appendChild(el("li", "none", "No rotations for " + MY_GROUP + " this day. The gym is open to other groups.")); agenda.appendChild(el("li", "none", "No rotations on " + D.dayName + ".")); }
    const every = (R.e - R.s) / 60 > 5 && bar.clientWidth < 500 ? 120 : 60;
    for (let t = Math.ceil(R.s / every) * every; t <= R.e; t += every) { const a = el("span", "", fmt(t).replace(":00", "")); a.style.left = at(t); a.className = t - R.s < 20 ? "first" : R.e - t < 20 ? "last" : ""; axis.appendChild(a); }
    $("shadeL").style.width = at(S.s); $("shadeR").style.left = at(S.e);
    [["gripL", S.s], ["gripR", S.e], ["head", lookAt()]].forEach(function (g) {
      const n = $(g[0]);
      n.style.left = at(g[1]);
      n.setAttribute("aria-valuemin", R.s); n.setAttribute("aria-valuemax", R.e); n.setAttribute("aria-valuenow", Math.round(g[1])); n.setAttribute("aria-valuetext", fmt(g[1]));
    });
    const f = (lookAt() - R.s) / (R.e - R.s);
    $("headText").textContent = (S.set == null && isLive() ? "Now " : "") + fmt(lookAt());
    $("head").classList.toggle("lo", f < 0.1); $("head").classList.toggle("hi", f > 0.9);
    bar.classList.toggle("cut", cut);
    bar.style.setProperty("--q", (R.e - R.s) / 15);
  }
  function moveTo(what, m) {
    const R = range(), snap = what === "head" ? 5 : 15;
    m = clamp(Math.round(m / snap) * snap, R.s, R.e);
    if (what === "head") S.set = Math.min(m, R.e - 1);
    else if (what === "gripL") S.s = Math.min(m, S.e - 15);
    else S.e = Math.max(m, S.s + 15);
    render();
  }
  let drag = null;
  bar.addEventListener("pointerdown", function (ev) {
    if (ev.button) return;
    const g = ev.target.closest(".grip,.head");
    drag = g ? g.id : "head";
    drag = { id: drag, r: range() };
    bar.setPointerCapture(ev.pointerId); $(drag.id).focus({ preventScroll: true }); ev.preventDefault();
    if (!g) follow(ev);
  });
  function follow(ev) {
    if (!drag) return;
    const b = bar.getBoundingClientRect();
    moveTo(drag.id, drag.r.s + (ev.clientX - b.left) / b.width * (drag.r.e - drag.r.s));
  }
  bar.addEventListener("pointermove", follow);
  ["pointerup", "pointercancel"].forEach(function (n) { bar.addEventListener(n, function () { drag = null; }); });
  ["gripL", "gripR", "head"].forEach(function (id) {
    $(id).addEventListener("keydown", function (ev) {
      const v = id === "head" ? lookAt() : id === "gripL" ? S.s : S.e, d = id === "head" ? 5 : 15, R = range();
      const to = { ArrowRight: v + d, ArrowUp: v + d, ArrowLeft: v - d, ArrowDown: v - d, PageUp: v + 60, PageDown: v - 60, Home: R.s, End: R.e }[ev.key];
      if (to == null) return;
      ev.preventDefault(); moveTo(id, to);
    });
  });

  // ---------- open events ----------
  function renderOpen(bad) {
    const list = $("list"), msg = $("msg"), at = bad ? null : lookAt();
    const focus = document.activeElement && document.activeElement.closest && document.activeElement.closest("#list li");
    const back = focus && focus.dataset.code;
    list.textContent = "";
    msg.textContent = bad || (D.change ? changeText(D.change) : ""); msg.hidden = !msg.textContent;
    $("fAt").value = at == null ? "" : hhmm(at); $("fOnly").checked = S.only;
    $("fClear").hidden = !S.only && !S.filt.size;
    $("picks").querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", S.filt.has(b.dataset.code)); });
    if (bad) { $("counts").textContent = ""; return; }
    const evs = checkEvents(D.week, D.dayKey, S.s, S.e, D.ymd), n = function (k) { return evs.filter(function (x) { return x.status === k; }).length; };
    const sum = function (x) { return x.free.reduce(function (a, f) { return a + f[1] - f[0]; }, 0); };
    const rank = evs.map(function (x, i) { return { x: x, i: i, f: x.free.length ? x.free[0][0] : Infinity }; })
      .sort(function (a, b) { return (a.f === b.f ? 0 : a.f - b.f) || sum(b.x) - sum(a.x) || a.i - b.i; }).map(function (o) { return o.x; });
    const shown = rank.filter(function (x) { return (!S.filt.size || S.filt.has(x.code)) && (!S.only || x.free.some(function (f) { return f[0] <= at && at < f[1]; })); });
    $("counts").textContent = S.only || S.filt.size ? "Showing " + shown.length + " of 9" : n("open") + " open, " + n("partial") + " partly, " + n("taken") + " taken";
    if (S.only && (at < S.s || at >= S.e)) { msg.textContent = fmt(at) + " is outside your time window."; msg.hidden = false; }
    if (!shown.length) list.appendChild(el("li", "none", "No event matches the filters."));
    shown.forEach(function (x) {
      const li = el("li", "ev " + x.status + (S.sel === x.code ? " sel" : "")), b = el("button"), open = S.open.has(x.code);
      li.dataset.code = x.code;
      b.type = "button"; b.setAttribute("aria-expanded", open); b.setAttribute("aria-controls", "who-" + x.code);
      b.appendChild(el("span", "name", x.name));
      b.appendChild(el("span", "sum", x.status === "open" ? "Open, " + mins(S.e - S.s) : x.status === "taken" ? "Taken" : mins(sum(x)) + " free"));
      const strip = el("span", "strip"); strip.setAttribute("aria-hidden", "true");
      x.free.forEach(function (f) { const i = el("i"); i.style.left = pct((f[0] - S.s) / (S.e - S.s)); i.style.width = pct((f[1] - f[0]) / (S.e - S.s)); strip.appendChild(i); });
      b.appendChild(strip);
      b.appendChild(el("span", "when", x.status === "open" ? "Free the whole time" : x.status === "taken" ? "Taken the whole time" : x.free.map(function (f) { return bare(f[0]) + "–" + bare(f[1]); }).join(", ")));
      b.addEventListener("click", function () { choose(x.code); });
      li.appendChild(b);
      const who = el("ul", "who"); who.id = "who-" + x.code; who.hidden = !open;
      if (!x.busy.length) who.appendChild(el("li", "", "No other group is on it."));
      x.busy.concat(x.mine.map(function (m) { return Object.assign({ mine: true, group: "Your group" }, m); })).sort(function (a, c) { return a.s - c.s; }).forEach(function (w) {
        const row = el("li", w.mine ? "mine" : "");
        row.appendChild(el("span", "", rng(w.s, w.e))); const g = el("b", "", w.group); g.appendChild(el("small", "", w.label)); row.appendChild(g); who.appendChild(row);
      });
      li.appendChild(who); list.appendChild(li);
      if (back === x.code) b.focus({ preventScroll: true });
    });
  }
  function choose(code, show) {
    const on = show || !S.open.has(code);
    if (show) S.open.clear();
    if (on) S.open.add(code); else S.open.delete(code);
    S.sel = on ? code : null;
    if (show && S.filt.size && !S.filt.has(code)) S.filt.clear();
    if (show) S.only = false;
    render();
    const li = show && $("list").querySelector('[data-code="' + code + '"]');
    if (li) { li.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); li.querySelector("button").focus({ preventScroll: true }); }
  }

  // ---------- gym ----------
  function statusAt(code, m) {
    const on = D.blocks.filter(function (b) { return b.events.indexOf(code) >= 0; });
    const run = function (list) { let end = m, go = true; while (go) { go = false; list.forEach(function (b) { if (b.s <= end && b.e > end) { end = b.e; go = true; } }); } return end; };
    const here = on.filter(function (b) { return b.s <= m && b.e > m; }), mine = here.filter(function (b) { return b.mine; });
    if (mine.length) return { kind: "mine", who: "Your group", until: mine[0].e };
    if (here.length) return { kind: "busy", who: here[0].group + (here.length > 1 ? " +" + (here.length - 1) : ""), until: run(on.filter(function (b) { return !b.mine; })) };
    const nx = on.filter(function (b) { return b.s > m; }).map(function (b) { return b.s; });
    return { kind: "free", who: "Free", until: nx.length ? Math.min.apply(null, nx) : null };
  }
  const spots = {};
  EVENT_LIST.forEach(function (ev) {
    const b = el("button", "spot"); b.type = "button";
    b.appendChild(el("b", "long", SHORT[ev[0]])); b.appendChild(el("b", "code", ev[0])); b.appendChild(el("span", "who-now")); b.appendChild(el("span", "until"));
    b.addEventListener("click", function () { choose(ev[0], true); });
    $("spots").appendChild(b); spots[ev[0]] = b;
    const p = el("button"); p.type = "button"; p.dataset.code = ev[0]; p.setAttribute("aria-label", ev[1]); p.title = ev[1];
    p.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[ev[0].slice(0, 2)] + '"/></svg>';
    p.appendChild(el("span", "", ev[0]));
    p.addEventListener("click", function () { if (!S.filt.delete(ev[0])) S.filt.add(ev[0]); render(); });
    $("picks").appendChild(p);
  });
  const hourEls = [], desk = matchMedia("(min-width: 1200px) and (min-height: 780px)");
  function placeLabels(pos, hours, W) {
    Object.keys(pos).forEach(function (c) {
      const p = pos[c], b = spots[c];
      b.style.transform = "translate(" + (p.x - p.w / 2) + "px," + (p.y + 4) + "px)"; b.style.width = p.w + "px";
      b.style.opacity = p.on; b.style.visibility = p.on < 0.3 ? "hidden" : "";
    });
    while (hourEls.length < hours.length) { const h = el("span"); $("hours").appendChild(h); hourEls.push(h); }
    hourEls.forEach(function (h, i) {
      const p = hours[i]; h.hidden = !p; if (!p) return;
      h.textContent = fmt(p.t).replace(":00", ""); h.classList.toggle("dim", p.dim);
      h.style.transform = "translate(" + Math.max(p.x, !desk.matches ? 36 : 0) + "px," + p.y + "px) translate(-100%,-50%)";
    });
  }
  function renderHall(bad) {
    $("hall").classList.toggle("empty", !!bad);
    document.querySelectorAll("[data-view]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.view === S.view); });
    document.body.dataset.view = S.view;
    if (bad) return;
    const m = lookAt(), status = {};
    EVENT_LIST.forEach(function (ev) {
      const c = ev[0], s = status[c] = statusAt(c, m), b = spots[c], til = s.until ? "until " + bare(s.until) : "rest of day";
      b.className = "spot " + s.kind + (S.sel === c ? " sel" : "");
      b.querySelector(".who-now").textContent = s.who; b.querySelector(".until").textContent = til;
      b.setAttribute("aria-label", ev[1] + " at " + fmt(m) + ": " + s.who + ", " + til + ". Show in list.");
    });
    if (gl) Hall.update({ dayKey: D.week + D.dayKey + D.ymd, blocks: D.blocks, mine: D.mine, range: range(), ph: m, win: { s: S.s, e: S.e }, shown: new Set(S.filt), sel: S.sel, status: status, view: S.view });
  }

  const tip = $("tip"), glBox = $("gl");
  function showTip(text, x, y) {
    tip.textContent = text; tip.hidden = false;
    tip.style.left = clamp(x - tip.offsetWidth / 2, 8, innerWidth - tip.offsetWidth - 8) + "px";
    tip.style.top = (y - tip.offsetHeight - 16 < 8 ? y + 20 : y - tip.offsetHeight - 16) + "px";
  }
  const hideTip = function () { tip.hidden = true; };
  function hoverHall(ev) {
    const b = glBox.getBoundingClientRect(), h = gl && Hall.pick(ev.clientX - b.left, ev.clientY - b.top);
    const R = D && D.gym && !problem() && range();
    if (!h || !R || h.min < R.s || h.min >= R.e) { hideTip(); glBox.style.cursor = ""; return null; }
    const on = D.blocks.filter(function (x) { return x.events.indexOf(h.code) >= 0; }), hit = on.filter(function (x) { return x.s <= h.min && x.e > h.min; });
    const before = Math.max.apply(null, [R.s].concat(on.filter(function (x) { return x.e <= h.min; }).map(function (x) { return x.e; })));
    const after = Math.min.apply(null, [R.e].concat(on.filter(function (x) { return x.s > h.min; }).map(function (x) { return x.s; })));
    showTip(EVENT_LIST.find(function (e) { return e[0] === h.code; })[1] + "\n" + (hit.length ? hit.map(function (x) { return rng(x.s, x.e) + "  " + (x.mine ? "Your group" : x.group) + ", " + x.label; }).join("\n") : "Free " + rng(before, after)), ev.clientX, ev.clientY);
    glBox.style.cursor = "pointer";
    return h;
  }
  let pull = null;
  glBox.addEventListener("pointerdown", function (ev) {
    if (ev.button || problem()) return;
    pull = { y: ev.clientY, from: lookAt(), moved: false };
    if (ev.pointerType === "mouse") glBox.setPointerCapture(ev.pointerId);
  });
  glBox.addEventListener("pointermove", function (ev) {
    if (pull && ev.pointerType === "mouse") {
      const d = ev.clientY - pull.y;
      if (Math.abs(d) > 5) pull.moved = true;
      if (pull.moved && S.view === "hall") { hideTip(); glBox.style.cursor = "grabbing"; moveTo("head", pull.from + d / 5); }
    } else hoverHall(ev);
  });
  glBox.addEventListener("pointerup", function (ev) {
    const p = pull; pull = null;
    if (!p || p.moved) return;
    const h = hoverHall(ev);
    if (h && ev.pointerType === "mouse") choose(h.code, true);
    else if (h) { S.sel = h.code; render(); }
  });
  glBox.addEventListener("pointercancel", function () { pull = null; hideTip(); });
  glBox.addEventListener("pointerleave", function (ev) { if (ev.pointerType === "mouse") hideTip(); });
  let roll = 0;
  glBox.addEventListener("wheel", function (ev) {
    if (!desk.matches || problem() || ev.ctrlKey) return;
    ev.preventDefault(); hideTip(); roll += ev.deltaY * (ev.deltaMode ? 30 : 1);
    const n = Math.trunc(roll / 20); if (n) { roll -= n * 20; moveTo("head", lookAt() + n); if (Math.abs(n) < 5) moveTo("head", lookAt() + Math.sign(n) * 5); }
  }, { passive: false });
  bar.addEventListener("pointermove", function (ev) { const t = ev.target.closest("[data-tip]"); if (t && !drag) showTip(t.dataset.tip, ev.clientX, bar.getBoundingClientRect().top - 12); else hideTip(); });
  bar.addEventListener("pointerleave", hideTip);
  addEventListener("scroll", hideTip, { passive: true });
  document.addEventListener("keydown", function (ev) { if (ev.key === "Escape") hideTip(); });

  // ---------- header ----------
  function buildDays() {
    const box = $("days"), t = new Date(); box.textContent = "";
    for (let i = 0; i < 7; i++) {
      const d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i, 12), ch = dayOverride(dateStr(d));
      const b = el("button"); b.type = "button"; b.dataset.date = dateStr(d);
      b.setAttribute("aria-label", (i ? "" : "Today, ") + DAY_NAMES[d.getDay()] + " " + MONTHS[d.getMonth()] + " " + d.getDate());
      b.appendChild(el("span", "", i ? DAY_KEYS[d.getDay()] : "Today")); b.appendChild(el("b", "", d.getDate()));
      if (ch) { b.classList.add("changed"); b.title = changeText(ch); }
      b.addEventListener("click", function () { goDay(b.dataset.date); });
      box.appendChild(b);
    }
  }
  function goDay(ymd) { S.date = ymd; S.set = null; loadDay(); wholePractice(); render(); }
  const dark = function () { return (document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark"; };
  function syncLights() { $("lights").setAttribute("aria-pressed", dark()); $("lightsText").textContent = dark() ? "Lights off" : "Lights on"; }
  $("lights").addEventListener("click", function () { const t = dark() ? "light" : "dark"; document.documentElement.dataset.theme = t; store.set("demo-gym.theme", t); syncLights(); render(); });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", function () { syncLights(); render(); });
  document.querySelectorAll("[data-ov]").forEach(function (b) { b.addEventListener("click", function () { S.over = b.dataset.ov; store.set("demo-gym.weekOverride", S.over); loadDay(); renderNow(); render(); }); });
  document.querySelectorAll("[data-view]").forEach(function (b) { b.addEventListener("click", function () { S.view = b.dataset.view; store.set("demo-gym.view", S.view); render(); }); });
  const read = function (id) { return $(id).value ? toMin($(id).value) : null; };
  $("fDate").addEventListener("change", function () { S.date = this.value; S.set = null; loadDay(); if (S.s == null || (D && D.practice)) wholePractice(); render(); });
  $("fStart").addEventListener("change", function () { S.s = read("fStart"); render(); });
  $("fEnd").addEventListener("change", function () { S.e = read("fEnd"); render(); });
  $("fAt").addEventListener("change", function () { const v = read("fAt"); if (v == null) S.set = null; else { S.set = v; S.only = true; } render(); });
  $("fOnly").addEventListener("change", function () { S.only = this.checked; render(); });
  $("fFull").addEventListener("click", function () { wholePractice(); render(); });
  $("toNow").addEventListener("click", function () { S.set = null; render(); $("head").focus({ preventScroll: true }); });
  $("fClear").addEventListener("click", function () { S.filt.clear(); S.only = false; render(); $("picks").querySelector("button").focus(); });

  function render() {
    const bad = problem();
    if ($("fDate").value !== S.date) $("fDate").value = S.date;
    document.querySelectorAll("[data-date]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.date === S.date); });
    document.querySelectorAll("[data-ov]").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.ov === S.over); });
    renderRail(bad); renderOpen(bad); renderHall(bad);
  }

  syncLights(); buildDays(); loadDay(); wholePractice(); renderNow();
  Promise.all(["700 16px 'Instrument Sans'", "500 16px 'Instrument Sans'", "800 16px Anybody"].map(function (f) { return document.fonts.load(f); })).catch(function () {}).then(function () {
    try { Hall.init($("hall"), glBox, placeLabels); } catch (e) { gl = false; document.body.classList.add("no-gl"); }
    render();
  });
  setInterval(tick, 1000);
  addEventListener("resize", function () { render(); });
})();
