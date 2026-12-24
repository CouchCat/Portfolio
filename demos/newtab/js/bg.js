import { load, save, saveSoon, blobGet, blobPut, blobDel } from "./store.js";
import { SCENE_IDS, sceneUrl } from "./scenes.js";

// Daily scene = SCENE_IDS[day number % length].
const today = () => { const d = new Date(); return Math.floor((d - d.getTimezoneOffset() * 60000) / 86400000); };
const $ = s => document.querySelector(s);
const rootStyle = document.documentElement.style;

export async function initBg({ toast, togglePop }) {
  const cfg = await load("bg", { mode: "daily", pin: null, mine: null, shuffle: false, dim: 28, blur: 0, avg: null });
  let photos = await load("photos", []); // IndexedDB keys of uploaded photos
  const bg = $("#bg");
  const urls = new Map(); // blob key -> object URL

  const applyLook = () => {
    rootStyle.setProperty("--dim", cfg.dim / 100);
    rootStyle.setProperty("--blur", cfg.blur + "px");
    $("#dim").value = cfg.dim; $("#dim-o").textContent = cfg.dim + "%";
    $("#blur").value = cfg.blur; $("#blur-o").textContent = cfg.blur + " px";
  };
  if (cfg.avg) rootStyle.setProperty("--bg-avg", cfg.avg);
  applyLook();

  async function objectUrl(key) {
    if (urls.has(key)) return urls.get(key);
    const rec = await blobGet(key);
    const blob = rec?.blob || rec;
    if (!(blob instanceof Blob)) return null;
    urls.set(key, URL.createObjectURL(blob));
    return urls.get(key);
  }

  // Remember the average colour so the next tab paints something close instantly.
  function show(url) {
    bg.style.backgroundImage = `url("${url}")`;
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 1;
      const g = c.getContext("2d");
      g.drawImage(img, 0, 0, 1, 1);
      const [r, gg, b] = g.getImageData(0, 0, 1, 1).data;
      const avg = `rgb(${r}, ${gg}, ${b})`;
      if (avg === cfg.avg) return;
      cfg.avg = avg;
      save("bg", cfg);
    };
    img.src = url;
  }

  const currentDailyId = () => cfg.pin || SCENE_IDS[today() % SCENE_IDS.length];
  const currentMineKey = () => (cfg.shuffle ? photos[today() % photos.length] : photos.includes(cfg.mine) ? cfg.mine : photos[0]);

  async function apply() {
    if (cfg.mode === "mine" && photos.length) {
      const url = await objectUrl(currentMineKey());
      if (url) return show(url);
    }
    show(sceneUrl(currentDailyId()));
  }

  // Popover
  function renderThumbs() {
    document.querySelectorAll("#pop-bg [data-mode]").forEach(b => b.setAttribute("aria-pressed", b.dataset.mode === cfg.mode));
    const box = $("#thumbs");
    if (cfg.mode === "daily") {
      const cur = currentDailyId();
      box.innerHTML = SCENE_IDS.map(id => `<button class="th" data-id="${id}" aria-pressed="${id === cur && !!cfg.pin}" aria-label="${id}" style="background-image:url(&quot;${sceneUrl(id)}&quot;)"></button>`).join("");
      $("#bg-hint").textContent = cfg.pin ? "Pinned. Click it again to go back to a new scene each day." : "The scene changes at midnight. Pick one to pin it.";
      box.querySelectorAll(".th").forEach(b => b.onclick = () => {
        cfg.pin = cfg.pin === b.dataset.id ? null : b.dataset.id;
        save("bg", cfg); renderThumbs(); apply();
      });
    } else {
      const cur = currentMineKey();
      box.innerHTML = `<label class="up" role="button" tabindex="0" aria-label="Upload photos"><svg class="icon"><use href="#i-upload"/></svg></label>` +
        photos.map(k => `<span><button class="th" data-k="${k}" aria-pressed="${k === cur && !cfg.shuffle}" aria-label="My photo"></button><button class="x" data-k="${k}" aria-label="Delete photo"><svg class="icon"><use href="#i-x"/></svg></button></span>`).join("");
      box.querySelector(".up").onclick = () => $("#bg-file").click();
      box.querySelector(".up").onkeydown = e => { if (e.key === "Enter" || e.key === " ") $("#bg-file").click(); };
      box.querySelectorAll(".th").forEach(async b => {
        b.style.backgroundImage = `url("${await objectUrl(b.dataset.k)}")`;
        b.onclick = () => { cfg.mine = b.dataset.k; cfg.shuffle = false; save("bg", cfg); renderThumbs(); apply(); };
      });
      box.querySelectorAll(".x").forEach(b => b.onclick = async () => {
        const k = b.dataset.k;
        photos = photos.filter(p => p !== k);
        save("photos", photos);
        await blobDel(k);
        URL.revokeObjectURL(urls.get(k)); urls.delete(k);
        renderThumbs(); apply();
      });
      $("#bg-hint").innerHTML = photos.length
        ? `<label style="display:flex;align-items:center;gap:8px"><input type="checkbox" id="shuffle"${cfg.shuffle ? " checked" : ""}> Shuffle my photos daily</label>`
        : "Upload photos to use your own. They stay on this computer.";
      const sh = $("#shuffle");
      if (sh) sh.onchange = () => { cfg.shuffle = sh.checked; save("bg", cfg); renderThumbs(); apply(); };
    }
  }

  $("#bg-file").onchange = async e => {
    const files = [...e.target.files];
    e.target.value = "";
    let first;
    for (const [i, f] of files.entries()) {
      try {
        const bmp = await createImageBitmap(f);
        const s = Math.min(1, 2560 / Math.max(bmp.width, bmp.height));
        const c = document.createElement("canvas");
        c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
        c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
        const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.86));
        const key = `p-${Date.now()}-${i}`;
        await blobPut(key, blob);
        photos.push(key);
        first ??= key;
      } catch {
        toast(`Couldn't read ${f.name}.`);
      }
    }
    if (!first) return;
    save("photos", photos);
    Object.assign(cfg, { mode: "mine", mine: first, shuffle: false });
    save("bg", cfg); renderThumbs(); apply();
  };

  document.querySelectorAll("#pop-bg [data-mode]").forEach(b => b.onclick = () => {
    cfg.mode = b.dataset.mode; save("bg", cfg); renderThumbs(); apply();
  });
  $("#dim").oninput = e => { cfg.dim = +e.target.value; applyLook(); saveSoon("bg", cfg); };
  $("#blur").oninput = e => { cfg.blur = +e.target.value; applyLook(); saveSoon("bg", cfg); };
  $("#btn-bg").onclick = e => { renderThumbs(); togglePop($("#pop-bg"), e.currentTarget); };

  apply();
}
