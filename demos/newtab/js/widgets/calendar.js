import { load, save } from "../store.js";
import { CALENDARS, sampleEvents, formTimes, ymd, hm } from "../sample.js";

const DAY = 86400000;
const PALETTE = ["#7cc4ff", "#f5b26b", "#8fe3b0", "#ff9fb2", "#e8d67a", "#b4a8ff"];
const col = c => /^#[0-9a-f]{6}$/i.test(c) ? c : PALETTE[0];
const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const dayStart = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (ms, n) => { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime(); };
const fmt = (ms, o) => new Date(ms).toLocaleDateString(undefined, o);

export function mount(el, item, { settings, onSettings, togglePop, closePop, toast }) {
  el.setAttribute("aria-label", "Calendar");
  el.innerHTML = `<div class="pane-head">
      <h2 class="pane-title">Calendar</h2><span class="pane-meta"></span><span class="spacer"></span>
      <div class="seg" role="group" aria-label="Calendar view">
        <button data-view="agenda">Agenda</button><button data-view="week">Week</button><button data-view="month">Month</button>
      </div>
      <button class="icon-btn add-ev" aria-label="New event" aria-expanded="false"><svg class="icon"><use href="#i-plus"/></svg></button>
      <button class="icon-btn menu" aria-label="Manage calendars" aria-expanded="false"><svg class="icon"><use href="#i-more"/></svg></button>
    </div>
    <div class="cal-body"></div>
    <div class="legend"></div>`;
  const body = el.querySelector(".cal-body"), meta = el.querySelector(".pane-meta"), legend = el.querySelector(".legend");
  const pop = document.getElementById("pop-cal");
  let view = "agenda", agendaFrom = null, jumpTo = null;
  // Calendar list [{id, name, color, writable, shown}] and events {calId: [...]}.
  let cals = [], events = {}, shown = [];

  function allEvents() {
    return cals.filter(c => c.shown).flatMap(c => (events[c.id] || []).map(e => ({ ...e, color: c.color }))).sort((a, b) => a.start - b.start);
  }
  // Events open the edit form; data-k indexes the last rendered list.
  const editAttrs = (e, label) => (e.writable ? ` data-k="${e.k}" role="button" tabindex="0" aria-label="Edit ${esc(e.title)}${label}"` : "");
  const on = (events, d) => {
    const e = addDays(d, 1);
    return events.filter(x => (x.allDay ? x.start < e && x.end > d : x.start >= d && x.start < e));
  };
  const time = ms => {
    const d = new Date(ms), h = d.getHours(), m = String(d.getMinutes()).padStart(2, "0");
    return settings.clock24 ? `${String(h).padStart(2, "0")}:${m}` : `${h % 12 || 12}:${m}<small>${h < 12 ? "am" : "pm"}</small>`;
  };

  function agenda(events) {
    const today = dayStart(Date.now()), now = Date.now();
    const from = Math.min(today, agendaFrom ?? today);
    const until = Math.max(addDays(today, 14), addDays(agendaFrom ?? today, 1));
    let html = "";
    for (let d = from; d < until; d = addDays(d, 1)) {
      const list = on(events, d);
      if (!list.length) continue;
      const name = d === today ? "Today" : d === addDays(today, 1) ? "Tomorrow" : fmt(d, { weekday: "long" });
      const rest = d === today || d === addDays(today, 1) ? fmt(d, { weekday: "short", month: "short", day: "numeric" }) : fmt(d, { month: "short", day: "numeric" });
      html += `<div class="day-group" data-day="${d}"><p class="day-label"><b>${name}</b>${rest}</p>` + list.map(e => {
        const isNow = !e.allDay && e.start <= now && now < e.end;
        const past = d === today && !e.allDay && e.end <= now;
        return `<div class="event${isNow ? " now" : ""}${past ? " past" : ""}"${editAttrs(e, "")}>
          <time>${e.allDay ? "All day" : time(e.start)}</time><i class="dot" style="background:${col(e.color)}"></i>
          <div><span class="t">${esc(e.title)}</span>${isNow ? `<span class="pill">Now</span>` : ""}${e.location ? `<span class="s">${esc(e.location)}</span>` : ""}</div></div>`;
      }).join("") + "</div>";
    }
    return html || `<div class="empty">Nothing in the next two weeks.</div>`;
  }

  function weekStartOf(ms) {
    const d = new Date(dayStart(ms));
    return addDays(d.getTime(), -((d.getDay() - settings.weekStart + 7) % 7));
  }

  function week(events) {
    const today = dayStart(Date.now()), start = weekStartOf(today);
    let html = `<div class="week">`;
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i);
      html += `<div class="wk-col${d === today ? " today" : ""}"><h4>${fmt(d, { weekday: "short" })}<b>${new Date(d).getDate()}</b></h4>` +
        on(events, d).map(e => `<div class="chip" style="--c:${col(e.color)}"${editAttrs(e, `, ${fmt(d, { weekday: "long" })}`)}>${esc(e.title)}<i>${e.allDay ? "All day" : time(e.start).replace(/<\/?small>/g, "")}</i></div>`).join("") + `</div>`;
    }
    return html + `</div>`;
  }

  function month(events) {
    const now = new Date(), today = dayStart(now);
    const first = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const start = weekStartOf(first);
    const days = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const cells = Math.ceil(((first - start) / DAY + days) / 7) * 7;
    let html = `<div class="month">`;
    for (let i = 0; i < 7; i++) html += `<span class="dow">${fmt(addDays(start, i), { weekday: "short" })}</span>`;
    for (let i = 0; i < cells; i++) {
      const d = addDays(start, i), date = new Date(d);
      const dots = on(events, d).slice(0, 4).map(e => `<i style="background:${col(e.color)}"></i>`).join("");
      html += `<button class="mday${date.getMonth() !== now.getMonth() ? " out" : ""}${d === today ? " today" : ""}" data-day="${d}" aria-label="${fmt(d, { weekday: "long", month: "long", day: "numeric" })}"><span>${date.getDate()}</span><span class="dots">${dots}</span></button>`;
    }
    return html + `</div>`;
  }

  function render() {
    const list = shown = allEvents();
    list.forEach((e, i) => { e.k = i; });
    el.querySelectorAll("[data-view]").forEach(b => b.setAttribute("aria-pressed", b.dataset.view === view));
    meta.textContent = view === "agenda" ? "" : fmt(Date.now(), { month: "long", year: "numeric" });
    body.innerHTML = view === "week" ? week(list) : view === "month" ? month(list) : agenda(list);
    body.querySelectorAll(".mday").forEach(b => b.onclick = () => {
      agendaFrom = jumpTo = +b.dataset.day;
      view = "agenda";
      save("calView", view);
      render();
    });
    body.querySelectorAll("[data-k]").forEach(x => {
      x.onclick = () => openForm(shown[+x.dataset.k], x);
      x.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openForm(shown[+x.dataset.k], x); } };
    });
    if (view === "agenda" && jumpTo != null) {
      const groups = [...body.querySelectorAll(".day-group")];
      const g = groups.find(x => +x.dataset.day >= jumpTo) || groups.at(-1);
      body.scrollTop = g ? g.offsetTop - body.offsetTop : 0;
      jumpTo = null;
    }
    legend.innerHTML = cals.filter(c => c.shown).map(f => `<span><i class="dot" style="background:${col(f.color)}"></i>${esc(f.name)}</span>`).join("") +
      `<span class="sync">Sample events</span>`;
  }

  // Calendars popover (shared element; this widget owns it while mounted)
  function renderCals() {
    const box = document.getElementById("cals");
    box.innerHTML = cals.map((c, i) => `<div class="feed"><label class="swatch" style="--c:${col(c.color)}" title="Change color"><input type="color" value="${col(c.color)}" data-i="${i}" aria-label="Color for ${esc(c.name)}"></label>
      <div><b>${esc(c.name)}</b>${c.writable ? "" : "<small>Read only</small>"}</div>
      <input type="checkbox" class="show-cal" data-i="${i}"${c.shown ? " checked" : ""} aria-label="Show ${esc(c.name)}"></div>`).join("");
    box.querySelectorAll("input[type=color]").forEach(inp => {
      inp.oninput = () => { cals[+inp.dataset.i].color = inp.value; inp.parentElement.style.setProperty("--c", inp.value); render(); };
      inp.onchange = () => save("cals", cals);
    });
    box.querySelectorAll(".show-cal").forEach(inp => inp.onchange = () => {
      const c = cals[+inp.dataset.i];
      c.shown = inp.checked;
      save("cals", cals);
      render();
    });
  }
  const menuBtn = el.querySelector(".menu");
  const openMenu = () => { renderCals(); togglePop(pop, menuBtn); };
  menuBtn.onclick = openMenu;

  // New / edit event form (shared #pop-event)
  const evPop = document.getElementById("pop-event"), form = document.getElementById("event-form");
  const f = id => document.getElementById(id);
  const addBtn = el.querySelector(".add-ev");
  let editing = null, span = 0;
  addBtn.onclick = () => openForm(null, addBtn);

  async function openForm(ev, anchor) {
    editing = ev;
    const start = new Date(ev ? ev.start : Math.ceil(Date.now() / 3600000) * 3600000);
    const end = new Date(ev ? ev.end : start.getTime() + 3600000);
    // Keep a multi-day event's length in days when it's saved again.
    span = ev ? Math.max(0, Math.round((dayStart(ev.end) - dayStart(ev.start)) / DAY) - (ev.allDay ? 1 : 0)) : 0;
    f("ev-head").textContent = ev ? "Edit event" : "New event";
    f("ev-title").value = ev?.title || "";
    f("ev-date").value = ymd(start);
    f("ev-allday").checked = !!ev?.allDay;
    f("ev-start").value = ev?.allDay ? "09:00" : hm(start);
    f("ev-end").value = ev?.allDay ? "10:00" : hm(end);
    f("ev-loc").value = ev?.location || "";
    const last = await load("lastCal", "");
    const pick = ev?.gcal || (cals.some(c => c.writable && c.id === last) ? last : "");
    f("ev-cal").innerHTML = cals.filter(c => c.writable).map(c => `<option value="${esc(c.id)}"${c.id === pick ? " selected" : ""}>${esc(c.name)}</option>`).join("");
    f("ev-del").hidden = !ev;
    times();
    if (evPop.classList.contains("open")) closePop();
    togglePop(evPop, anchor);
    // Anchored pops open under the trigger; lift this taller one if it would run off the bottom.
    const over = evPop.getBoundingClientRect().top + evPop.offsetHeight - (innerHeight - 12);
    if (over > 0) evPop.style.top = `${Math.max(12, parseFloat(evPop.style.top) - over)}px`;
    if (evPop.classList.contains("open")) f("ev-title").focus();
  }
  const times = () => {
    const all = f("ev-allday").checked;
    f("ev-times").hidden = all;
    f("ev-start").required = f("ev-end").required = !all;
  };
  f("ev-allday").onchange = times;

  // Sample events are dated from today, so saved edits only last for the day they were made.
  const today = new Date().toDateString();
  function changed() {
    save("events", { day: today, events });
    closePop();
    render();
  }
  const drop = ev => { events[ev.gcal] = events[ev.gcal].filter(x => x.id !== ev.id); };

  form.onsubmit = e => {
    e.preventDefault();
    const ev = editing, calId = f("ev-cal").value, cal = cals.find(c => c.id === calId);
    if (!cal) return toast("Pick a calendar.");
    const allDay = f("ev-allday").checked;
    const when = formTimes({ date: f("ev-date").value, allDay, start: f("ev-start").value, end: f("ev-end").value, days: span });
    save("lastCal", calId);
    if (ev) drop(ev);
    events[calId].push({ ...when, title: f("ev-title").value.trim(), location: f("ev-loc").value.trim(), allDay, gcal: calId, id: ev?.id || `e${Date.now()}`, writable: true });
    changed();
  };

  f("ev-del").onclick = () => {
    const ev = editing;
    if (!ev) return;
    drop(ev);
    changed();
    toast("Event deleted");
  };

  el.querySelectorAll("[data-view]").forEach(b => b.onclick = () => { view = b.dataset.view; agendaFrom = null; save("calView", view); render(); });
  const onVis = () => { if (!document.hidden) render() };
  document.addEventListener("visibilitychange", onVis);
  const off = onSettings(render);
  Promise.all([load("calView", view), load("cals", CALENDARS), load("events", null)]).then(([v, c, saved]) => {
    view = v; cals = c;
    events = saved?.day === today ? saved.events : sampleEvents();
    render();
  });

  return { destroy() { off(); document.removeEventListener("visibilitychange", onVis); } };
}
