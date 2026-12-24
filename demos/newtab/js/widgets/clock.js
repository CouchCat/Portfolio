// Big time + date. Wakes once per minute on the boundary; sleeps while the tab is hidden.
export function mount(el, item, { settings, onSettings }) {
  el.setAttribute("aria-label", "Clock");
  el.innerHTML = `<p class="time"></p><div class="date"></div>`;
  const time = el.querySelector(".time"), date = el.querySelector(".date");
  let t;

  function tick() {
    clearTimeout(t);
    const now = new Date();
    const h = now.getHours(), m = String(now.getMinutes()).padStart(2, "0");
    time.innerHTML = settings.clock24
      ? `${String(h).padStart(2, "0")}:${m}`
      : `${h % 12 || 12}:${m}<small>${h < 12 ? "AM" : "PM"}</small>`;
    date.textContent = now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
    if (!document.hidden) t = setTimeout(tick, 60000 - now.getSeconds() * 1000 - now.getMilliseconds() + 20);
  }
  const onVis = () => (document.hidden ? clearTimeout(t) : tick());
  document.addEventListener("visibilitychange", onVis);
  const off = onSettings(tick);
  tick();
  return { destroy() { clearTimeout(t); off(); document.removeEventListener("visibilitychange", onVis); } };
}
