import { load, save } from "../store.js";

// Keep awake: the extension does this in its background worker. A page can only hold a screen wake lock
// while it is open and in front.
const CHOICES = [[30, "30m"], [60, "1h"], [90, "1.5h"], [120, "2h"]];
let lock = null;
async function hold(on) {
  if (!on) { lock?.release(); lock = null; return true; }
  if (lock && !lock.released) return true;
  try { lock = await navigator.wakeLock.request("screen"); return true; } catch { return false; }
}

export function mount(el, item, { settings, toast }) {
  el.setAttribute("aria-label", "Keep awake");
  el.innerHTML = `<div class="pane-head"><h2 class="pane-title">Keep awake</h2><span class="spacer"></span><i class="awake-dot" aria-hidden="true"></i></div>
    <div class="awake-state"><small></small><b class="awake-time"></b><div class="awake-bar" aria-hidden="true"><i></i></div><span class="awake-left"></span></div>
    <div class="seg awake-seg">${CHOICES.map(([m, t]) => `<button data-m="${m}">${t}</button>`).join("")}<button data-m="0">Off</button></div>`;
  const state = el.querySelector(".awake-state"), label = state.querySelector("small"), big = state.querySelector("b"),
    fill = state.querySelector(".awake-bar i"), meta = state.querySelector(".awake-left");
  let a = { min: 0, until: 0 }, t;

  function render() {
    clearTimeout(t);
    const left = a.until - Date.now(), on = left > 0;
    el.classList.toggle("is-on", on);
    if (!on) hold(false);
    if (on) {
      const d = new Date(a.until), h = d.getHours(), m = String(d.getMinutes()).padStart(2, "0");
      big.innerHTML = settings?.clock24 ? `${String(h).padStart(2, "0")}:${m}` : `${h % 12 || 12}:${m}<small>${h < 12 ? "AM" : "PM"}</small>`;
      const mins = Math.ceil(left / 60000);
      meta.textContent = mins >= 60 ? `${Math.floor(mins / 60)}h ${String(mins % 60).padStart(2, "0")}m left` : `${mins}m left`;
      fill.style.width = `${Math.min(100, (left / (a.min * 60000)) * 100)}%`;
    } else big.textContent = "Off";
    label.textContent = on ? "Awake until" : "Sleeps as usual";
    el.querySelectorAll(".awake-seg button").forEach(b => b.setAttribute("aria-pressed", +b.dataset.m === (on ? a.min : 0)));
    if (on && !document.hidden) t = setTimeout(render, Math.min(left, 30000) + 50);
  }
  el.querySelectorAll(".awake-seg button").forEach(b => b.onclick = async () => {
    const m = +b.dataset.m;
    if (!(await hold(m > 0))) return toast("This browser didn't allow it.");
    a = { min: m, until: m ? Date.now() + m * 60000 : 0 };
    save("awake", a);
    render();
  });
  const onVis = () => { if (document.hidden) return; render(); if (a.until > Date.now()) hold(true); };
  document.addEventListener("visibilitychange", onVis);
  load("awake", a).then(v => { a = v; onVis(); });
  return { destroy() { clearTimeout(t); hold(false); document.removeEventListener("visibilitychange", onVis); } };
}
