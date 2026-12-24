import { load, save, saveSoon } from "../store.js";

const SAMPLE = "Ask about lab hours\nRover wheel is 64 mm, not 60\nMovie night: Robin picks";

// Plain text scratch pad; each notes widget keeps its own text under note:<id>.
export function mount(el, item) {
  el.setAttribute("aria-label", "Notes");
  el.innerHTML = `<div class="pane-head"><h2 class="pane-title">Notes</h2></div>
    <textarea class="notes" aria-label="Notes" placeholder="Write anything. It saves on its own."></textarea>`;
  const ta = el.querySelector("textarea");
  const key = `note:${item.id}`;
  load(key, item.id === "notes" ? SAMPLE : "").then(v => { ta.value = v; });
  ta.oninput = () => saveSoon(key, ta.value, 400);
  ta.onblur = () => save(key, ta.value);
}
