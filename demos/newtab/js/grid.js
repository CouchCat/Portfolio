// 12 x 8 snapping grid: render panes, drag to move, corner to resize, overlap check.
export const COLS = 12, ROWS = 8;
const GAP = 16;
export const MIN = { clock: [3, 2], calendar: [4, 3], tasks: [3, 2], links: [2, 1], notes: [2, 1], awake: [2, 2] };

const overlaps = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const place = (el, it) => { el.style.gridColumn = `${it.x + 1} / span ${it.w}`; el.style.gridRow = `${it.y + 1} / span ${it.h}`; };

export function fits(items, it, skipId) {
  return it.x >= 0 && it.y >= 0 && it.x + it.w <= COLS && it.y + it.h <= ROWS &&
    !items.some(o => o.id !== skipId && overlaps(o, it));
}

export function firstFree(items, w, h) {
  for (let y = 0; y + h <= ROWS; y++)
    for (let x = 0; x + w <= COLS; x++)
      if (fits(items, { x, y, w, h })) return { x, y };
  return null;
}

const CHROME = `
  <span class="grip edit-chrome" title="Drag to move"><svg class="icon"><use href="#i-grip"/></svg></span>
  <button class="remove edit-chrome" aria-label="Remove widget"><svg class="icon"><use href="#i-x"/></svg></button>
  <span class="resize edit-chrome" title="Drag to resize"><svg class="icon"><use href="#i-resize"/></svg></span>`;

// items: live array of {id, type, x, y, w, h}. mount(el, item) fills a pane and may return {destroy}.
export function createGrid(grid, items, { mount, onChange, onRemove }) {
  grid.querySelector(".guides").innerHTML = "<span></span>".repeat(COLS * ROWS);
  const live = new Map();

  function add(item) {
    const el = document.createElement("section");
    el.className = `pane w-${item.type}`;
    el.dataset.id = item.id;
    place(el, item);
    grid.append(el);
    const inst = mount(el, item) || {};
    el.insertAdjacentHTML("beforeend", CHROME);
    el.querySelector(".remove").onclick = () => onRemove(item.id);
    el.querySelector(".grip").onpointerdown = e => drag(e, item, el, "move");
    el.querySelector(".resize").onpointerdown = e => drag(e, item, el, "resize");
    live.set(item.id, { el, inst });
  }

  function remove(id) {
    const l = live.get(id);
    l?.inst.destroy?.();
    l?.el.remove();
    live.delete(id);
  }

  function drag(e, item, el, mode) {
    e.preventDefault();
    const h = e.currentTarget;
    h.setPointerCapture(e.pointerId);
    const cs = getComputedStyle(grid);
    const innerW = grid.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const innerH = grid.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const cw = (innerW + GAP) / COLS, rh = (innerH + GAP) / ROWS;
    const sx = e.clientX, sy = e.clientY, orig = { ...item };
    const [mw, mh] = MIN[item.type] || [2, 1];
    const ghost = document.createElement("div");
    ghost.className = "ghost";
    place(ghost, orig);
    grid.append(ghost);
    el.classList.add("dragging");
    let next = orig, ok = true;

    h.onpointermove = ev => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (mode === "move") {
        el.style.transform = `translate(${dx}px, ${dy}px)`;
        next = { ...orig, x: clamp(orig.x + Math.round(dx / cw), 0, COLS - orig.w), y: clamp(orig.y + Math.round(dy / rh), 0, ROWS - orig.h) };
      } else {
        next = { ...orig, w: clamp(orig.w + Math.round(dx / cw), mw, COLS - orig.x), h: clamp(orig.h + Math.round(dy / rh), mh, ROWS - orig.y) };
        place(el, next);
      }
      ok = fits(items, next, item.id);
      place(ghost, next);
      ghost.classList.toggle("bad", !ok);
    };
    h.onpointerup = h.onpointercancel = () => {
      h.onpointermove = h.onpointerup = h.onpointercancel = null;
      ghost.remove();
      el.classList.remove("dragging");
      el.style.transform = "";
      if (ok) Object.assign(item, next);
      place(el, item);
      if (ok && (next.x !== orig.x || next.y !== orig.y || next.w !== orig.w || next.h !== orig.h)) onChange();
    };
  }

  items.forEach(add);
  return { add, remove, panes: live };
}
