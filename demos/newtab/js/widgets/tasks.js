import { load, save } from "../store.js";
import { sampleTasks } from "../sample.js";

const esc = s => String(s).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const dueMs = t => (t.dueDate ? Date.parse(t.dueDate) : Infinity);
const dayStart = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

// "Today" / "6:00 PM" / "Yesterday" / "Fri" / "Dec 12", and whether it's overdue.
function due(t) {
  if (!t.dueDate) return { label: "", late: false };
  const ms = dueMs(t);
  const today = dayStart(Date.now()), d = dayStart(ms), days = Math.round((d - today) / 86400000);
  const late = t.isAllDay ? d < today : ms < Date.now();
  let label;
  if (days === 0) label = t.isAllDay ? "Today" : new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  else if (days === -1) label = "Yesterday";
  else if (days === 1) label = "Tomorrow";
  else if (days > 1 && days < 7) label = new Date(ms).toLocaleDateString(undefined, { weekday: "short" });
  else label = new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  return { label, late };
}

const HEX = /^#[0-9a-f]{6}$/i;

export function mount(el) {
  el.setAttribute("aria-label", "Tasks");
  // Re-rendered part lives in a display:contents box so the grid's edit chrome survives.
  el.innerHTML = `<div style="display:contents"></div>`;
  const root = el.firstChild;
  let tasks = [];
  let color = "#9aa6ff";
  const paint = () => { el.style.setProperty("--task", color); el.style.setProperty("--task-ring", color + "99"); };
  load("taskColor", color).then(c => { if (HEX.test(c)) color = c; paint(); });
  // Per-task highlight colors, keyed by task id.
  let colors = {};
  const ready = load("taskColors", {}).then(c => { colors = c; });

  function render() {
    root.innerHTML = `<div class="pane-head">
        <label class="swatch" style="--c:var(--task)" title="Change task color"><input type="color" value="${color}" aria-label="Task color"></label>
        <h2 class="pane-title">To do</h2>
        <span class="spacer"></span><span class="pane-meta">${tasks.length ? `${tasks.length} left` : ""}</span></div>
      <ul class="tasks">${tasks.map((t, i) => {
        const d = due(t);
        const c = HEX.test(colors[t.id]) ? colors[t.id] : "";
        return `<li class="task${c ? " tinted" : ""}" data-i="${i}"${c ? ` style="--t:${c}"` : ""}><button class="check" role="checkbox" aria-checked="false" aria-label="Done: ${esc(t.title)}"><svg class="icon"><use href="#i-check"/></svg></button><span class="task-text">${esc(t.title)}</span><span class="due${d.late ? " late" : ""}">${d.label}</span><label class="swatch task-swatch" style="--c:${c || "var(--task)"}" title="Highlight color"><input type="color" value="${c || color}" aria-label="Highlight color for ${esc(t.title)}"></label>${c ? `<button class="icon-btn clear-tint" aria-label="Remove highlight from ${esc(t.title)}"><svg class="icon"><use href="#i-x"/></svg></button>` : ""}</li>`;
      }).join("") || `<li class="empty">All done.</li>`}</ul>
      <label class="add-row"><svg class="icon"><use href="#i-plus"/></svg><input placeholder="Add a task" aria-label="Add a task"></label>`;
    const pick = root.querySelector(".swatch input");
    pick.oninput = () => { color = pick.value; paint(); };
    pick.onchange = () => save("taskColor", color);
    root.querySelectorAll(".task").forEach(li => {
      const t = tasks[+li.dataset.i], inp = li.querySelector(".task-swatch input");
      li.querySelector(".check").onclick = () => complete(li, t);
      inp.oninput = () => { li.classList.add("tinted"); li.style.setProperty("--t", inp.value); inp.parentElement.style.setProperty("--c", inp.value); };
      inp.onchange = () => { colors[t.id] = inp.value; save("taskColors", colors); render(); };
      const clr = li.querySelector(".clear-tint");
      if (clr) clr.onclick = () => { delete colors[t.id]; save("taskColors", colors); render(); };
    });
    root.querySelector(".add-row input").onkeydown = e => { if (e.key === "Enter" && e.target.value.trim()) add(e.target); };
  }

  // Sample due dates are set from today, so a saved list only lasts for the day it was made.
  const today = new Date().toDateString();
  const keep = () => save("tasks", { day: today, tasks });

  function complete(li, t) {
    if (li.hasAttribute("data-done")) return;
    li.setAttribute("data-done", "");
    li.querySelector(".check").setAttribute("aria-checked", "true");
    tasks = tasks.filter(x => x.id !== t.id);
    keep();
    setTimeout(render, 1500);
  }

  function add(input) {
    tasks.push({ id: `t${Date.now()}`, title: input.value.trim() });
    keep();
    render();
    root.querySelector(".add-row input").focus();
  }

  Promise.all([load("tasks", null), ready]).then(([saved]) => {
    tasks = (saved?.day === today ? saved.tasks : sampleTasks()).sort((a, b) => dueMs(a) - dueMs(b));
    render();
  });
}
