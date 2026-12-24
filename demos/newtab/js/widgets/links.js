import { load, save } from "../store.js";

const DEFAULTS = [
  { url: "https://www.nasa.gov/", name: "NASA" },
  { url: "https://arxiv.org/", name: "arXiv" },
  { url: "https://www.wikipedia.org/", name: "Wikipedia" },
  { url: "https://www.desmos.com/calculator", name: "Desmos" },
];

const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);

export function mount(el, item, { togglePop, closePop }) {
  el.setAttribute("aria-label", "Quick links");
  el.innerHTML = `<div class="pane-head"><h2 class="pane-title">Links</h2><span class="spacer"></span>
    <button class="icon-btn add" aria-label="Add a link" aria-expanded="false"><svg class="icon"><use href="#i-plus"/></svg></button></div>
    <nav class="links"></nav>`;
  const box = el.querySelector(".links");
  let links = [];

  // Free-cell grid: each link keeps its own {x, y} slot, so gaps are allowed (like a phone home screen).
  const TW = 56, TH = 66, GAP = 4;
  let cols = 1;

  // Give a slot to links that have none, sit outside the current columns, or collide.
  function arrange() {
    const used = new Set();
    const free = () => { for (let i = 0; ; i++) if (!used.has(`${i % cols},${Math.floor(i / cols)}`)) return { x: i % cols, y: Math.floor(i / cols) }; };
    const bad = [];
    links.forEach(l => Number.isInteger(l.x) && Number.isInteger(l.y) && l.x >= 0 && l.y >= 0 && l.x < cols && !used.has(`${l.x},${l.y}`) ? used.add(`${l.x},${l.y}`) : bad.push(l));
    bad.forEach(l => { Object.assign(l, free()); used.add(`${l.x},${l.y}`); });
  }

  function render() {
    cols = Math.max(1, Math.floor((box.clientWidth + GAP) / (TW + GAP)));
    arrange();
    const fit = Math.max(1, Math.floor((box.clientHeight + GAP) / (TH + GAP)));
    const rows = Math.max(fit, ...links.map(l => l.y + 2));
    box.style.gridTemplateColumns = `repeat(${cols}, ${TW}px)`;
    const taken = new Set(links.map(l => `${l.x},${l.y}`));
    let slots = "";
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
      if (!taken.has(`${x},${y}`)) slots += `<span class="slot" data-x="${x}" data-y="${y}" style="grid-area:${y + 1}/${x + 1}"></span>`;
    box.innerHTML = slots + links.map((l, i) => `<span class="tile" data-i="${i}" data-x="${l.x}" data-y="${l.y}" style="grid-area:${l.y + 1}/${l.x + 1}">
      <a class="link" href="${esc(l.url)}" target="_blank" rel="noopener"><span class="fav">${esc(l.name[0] || "")}</span><span>${esc(l.name)}</span></a>
      <button class="del" data-i="${i}" aria-label="Delete ${esc(l.name)}"><svg class="icon"><use href="#i-x"/></svg></button></span>`).join("");
    box.querySelectorAll(".del").forEach(b => b.onclick = () => { links.splice(+b.dataset.i, 1); save("links", links); render(); });
  }
  new ResizeObserver(() => { if (Math.max(1, Math.floor((box.clientWidth + GAP) / (TW + GAP))) !== cols || !box.children.length) render(); }).observe(box);

  // Edit mode: drag a tile to any empty slot, or onto another tile to swap them.
  box.onpointerdown = e => {
    const tile = e.target.closest(".tile");
    if (!document.body.classList.contains("editing") || !tile || e.target.closest(".del")) return;
    e.preventDefault();
    e.stopPropagation();
    const me = links[+tile.dataset.i];
    let target = null;
    tile.classList.add("moving");
    box.setPointerCapture(e.pointerId);
    box.onpointermove = ev => {
      const over = document.elementFromPoint(ev.clientX, ev.clientY)?.closest(".slot, .tile");
      const t = over && over.parentElement === box && over !== tile ? over : null;
      if (t === target) return;
      target?.classList.remove("target");
      (target = t)?.classList.add("target");
    };
    box.onpointerup = box.onpointercancel = () => {
      box.onpointermove = box.onpointerup = box.onpointercancel = null;
      if (target) {
        const x = +target.dataset.x, y = +target.dataset.y;
        if (target.classList.contains("tile")) Object.assign(links[+target.dataset.i], { x: me.x, y: me.y });
        Object.assign(me, { x, y });
        save("links", links);
      }
      render();
    };
  };

  load("links", DEFAULTS).then(v => { links = v; render(); });

  const pop = document.getElementById("pop-link");
  el.querySelector(".add").onclick = e => {
    togglePop(pop, e.currentTarget);
    document.getElementById("link-url").focus();
  };
  document.getElementById("link-form").onsubmit = e => {
    e.preventDefault();
    const raw = document.getElementById("link-url").value.trim();
    let url;
    try { url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`).href; } catch { return; }
    const host = new URL(url).hostname.replace(/^www\./, "");
    const name = document.getElementById("link-name").value.trim() || host.split(".")[0].replace(/^./, c => c.toUpperCase());
    links.push({ url, name });
    save("links", links);
    render();
    e.target.reset();
    closePop();
  };
}
