import { load, save } from "./store.js";
import { createGrid, firstFree } from "./grid.js";
import { initBg } from "./bg.js";
import * as clock from "./widgets/clock.js";
import * as calendar from "./widgets/calendar.js";
import * as tasks from "./widgets/tasks.js";
import * as links from "./widgets/links.js";
import * as notes from "./widgets/notes.js";
import * as awake from "./widgets/awake.js";

const $ = s => document.querySelector(s);
const WIDGETS = { clock, calendar, tasks, links, notes, awake };
const META = {
  clock: ["i-clock", "Clock", "Time and date", 5, 4],
  calendar: ["i-cal", "Calendar", "Agenda, week and month", 7, 6],
  tasks: ["i-tasks", "Tasks", "A to-do list", 5, 4],
  links: ["i-link", "Links", "Your sites, one click away", 4, 2],
  notes: ["i-note", "Notes", "A scratch pad that saves itself", 3, 2],
  awake: ["i-coffee", "Keep awake", "Keeps the screen on while this page is open", 2, 3],
};
const DEFAULT_LAYOUT = [
  { id: "clock", type: "clock", x: 0, y: 0, w: 5, h: 4 },
  { id: "calendar", type: "calendar", x: 5, y: 0, w: 7, h: 5 },
  { id: "tasks", type: "tasks", x: 0, y: 4, w: 5, h: 4 },
  { id: "links", type: "links", x: 5, y: 5, w: 4, h: 3 },
  { id: "notes", type: "notes", x: 9, y: 5, w: 3, h: 3 },
];

// Toast
let toastT;
export function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastT);
  toastT = setTimeout(() => t.classList.remove("show"), 3200);
}

// Popovers: one open at a time. Anchored ones sit under their trigger button.
let openPop = null, openBtn = null;
export function closePop() {
  openPop?.classList.remove("open");
  openBtn?.setAttribute("aria-expanded", false);
  openPop = openBtn = null;
}
export function togglePop(pop, btn) {
  if (openPop === pop) return closePop();
  closePop();
  if (pop.classList.contains("anchored")) {
    const r = btn.getBoundingClientRect();
    pop.style.top = `${Math.min(r.bottom + 8, innerHeight - 120)}px`;
    pop.style.left = `${Math.max(12, r.right - pop.offsetWidth)}px`;
  }
  pop.classList.add("open");
  btn.setAttribute("aria-expanded", true);
  openPop = pop; openBtn = btn;
  pop.dispatchEvent(new Event("open"));
}
document.addEventListener("pointerdown", e => {
  if (openPop && !e.target.closest(".pop") && !e.target.closest("[aria-expanded=true]")) closePop();
});
document.addEventListener("keydown", e => { if (e.key === "Escape") closePop(); });

// Settings shared with widgets
export const settings = await load("settings", { clock24: false, weekStart: 0 });
const listeners = new Set();
export const onSettings = fn => { listeners.add(fn); return () => listeners.delete(fn); };

function paintSettings() {
  document.querySelectorAll("[data-set]").forEach(b => b.setAttribute("aria-pressed", String(settings[b.dataset.set]) === b.dataset.val));
}
document.querySelectorAll("[data-set]").forEach(b => b.onclick = () => {
  settings[b.dataset.set] = JSON.parse(b.dataset.val);
  save("settings", settings);
  paintSettings();
  listeners.forEach(fn => fn());
});
paintSettings();
$("#btn-set").onclick = e => togglePop($("#pop-set"), e.currentTarget);

// Layout
const layout = await load("layout", DEFAULT_LAYOUT);
const saveLayout = () => save("layout", layout);
const ctx = { toast, togglePop, closePop, settings, onSettings };
const grid = createGrid($("#grid"), layout, {
  mount: (el, item) => WIDGETS[item.type].mount(el, item, ctx),
  onChange: saveLayout,
  onRemove: id => {
    layout.splice(layout.findIndex(i => i.id === id), 1);
    grid.remove(id);
    saveLayout();
  },
});

// Edit mode
$("#btn-edit").onclick = () => {
  const on = document.body.classList.toggle("editing");
  $("#btn-edit").setAttribute("aria-pressed", on);
  $("#edit-label").textContent = on ? "Done" : "Edit layout";
};

// Add widget: anything not on the page.
$("#btn-add").onclick = e => togglePop($("#pop-add"), e.currentTarget);
$("#pop-add").addEventListener("open", () => {
  const list = $("#widget-list");
  const types = Object.keys(META).filter(t => !layout.some(i => i.type === t));
  list.innerHTML = types.map(t => {
    const [ic, name, desc] = META[t];
    return `<button data-type="${t}"><span class="ic"><svg class="icon"><use href="#${ic}"/></svg></span><span><b>${name}</b><small>${desc}</small></span></button>`;
  }).join("") || `<p class="hint">Every widget is already on the page.</p>`;
  list.querySelectorAll("button").forEach(b => b.onclick = () => addWidget(b.dataset.type));
});

function addWidget(type) {
  const [, , , w, h] = META[type];
  const spot = firstFree(layout, w, h);
  if (!spot) return toast("No room. Make a widget smaller first.");
  let id = type;
  for (let n = 2; layout.some(i => i.id === id); n++) id = `${type}-${n}`;
  const item = { id, type, ...spot, w, h };
  layout.push(item);
  grid.add(item);
  saveLayout();
  closePop();
}

initBg({ toast, togglePop });
