const button = document.getElementById("switch");
const state = document.getElementById("state");
const msg = document.getElementById("msg");
const HINT = "Turn it on and your screen stays on while this page is open.";

let wanted = false; // what the visitor asked for
let lock = null;    // what the browser gave us

function show(text) {
  const on = Boolean(lock);
  button.setAttribute("aria-checked", on);
  state.textContent = on ? "Awake: on" : "Awake: off";
  document.body.classList.toggle("on", on);
  msg.textContent = text;
}

async function hold() {
  try {
    const got = await navigator.wakeLock.request("screen");
    if (!wanted || lock) return got.release(); // switched off, or asked twice, while waiting
    lock = got;
    got.addEventListener("release", () => {
      if (lock !== got) return;
      lock = null;
      // A hidden page always loses the lock, and we take it back when the page returns.
      if (document.visibilityState === "visible") wanted = false;
      show(wanted ? "Paused while this page is hidden." : "The browser let the screen sleep again. Turn it back on if you still need it.");
    });
    show("Your screen will stay on while this page is open.");
  } catch {
    if (document.visibilityState !== "visible") return; // try again when the page is back
    wanted = false;
    show("The browser said no. This can happen when battery saver is on.");
  }
}

button.addEventListener("click", () => {
  wanted = !wanted;
  if (wanted) return hold();
  const old = lock;
  lock = null;
  old?.release();
  show(HINT);
});

document.addEventListener("visibilitychange", () => {
  if (wanted && !lock && document.visibilityState === "visible") hold();
});

if (!("wakeLock" in navigator)) {
  button.disabled = true;
  show("This browser can't keep the screen on. Try a recent version of Chrome, Edge or Safari.");
}
