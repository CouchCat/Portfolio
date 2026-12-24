// Garden scenery in a 3/4 top-down view: grass, dirt paths, a river with bridges,
// shaded trees, a cottage, a well and raised wooden planter beds.
// Everything is drawn in world pixels and scaled up with crisp edges.
window.PG = window.PG || {};

(function () {
  // ---------- layout ----------
  const L = PG.LAYOUT = {
    COLS: 4,      // beds per row: two on each side of the river
    CW: 48,       // cell width
    CH: 54,       // cell height
    SIDE: 34,     // tree margin left and right
    TOP: 56,      // meadow with the cottage and well
    BOTTOM: 30,   // tree margin at the bottom
    RG: 26,       // river gap between the two halves
    BW: 34,       // bed width
    BD: 16,       // bed depth (top surface)
    FH: 5,        // bed front face height
    BED_DY: 26,   // bed top, measured from the top of its row
    MIN_SLOTS: 8, // always show at least two rows of beds
  };
  L.W = 2 * L.SIDE + L.COLS * L.CW + L.RG;
  L.RIVER = L.SIDE + 2 * L.CW + L.RG / 2;
  L.HOUSE_X = L.SIDE + L.CW;
  L.WELL_X = L.SIDE + 3 * L.CW + L.RG;

  PG.rows = n => Math.max(2, Math.ceil(n / L.COLS));
  PG.worldH = rows => L.TOP + rows * L.CH + L.BOTTOM;
  PG.rowTop = row => L.TOP + row * L.CH;
  PG.bedPos = function (i) {
    const col = i % L.COLS, row = Math.floor(i / L.COLS);
    const cellX = L.SIDE + col * L.CW + (col >= 2 ? L.RG : 0);
    return { x: cellX + (L.CW - L.BW) / 2, y: PG.rowTop(row) + L.BED_DY, row, col };
  };
  PG.riverX = y => L.RIVER + Math.round(3.5 * Math.sin(y / 17) + 1.5 * Math.sin(y / 6.5 + 1));

  // ---------- helpers ----------
  PG.rng = function (seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  function hash(x, y) {
    let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }
  const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
  const dith = (x, y) => BAYER[y & 3][x & 3] / 16 - 0.47;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const hexCache = {};
  function rgb(hex) {
    let c = hexCache[hex];
    if (!c) c = hexCache[hex] = [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
    return c;
  }
  function px(g, x, y, c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); }
  function blockEllipse(g, cx, cy, rx, ry) {
    for (let y = Math.ceil(-ry); y <= Math.floor(ry); y++) {
      const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))));
      g.fillRect(Math.round(cx - hw), Math.round(cy + y), hw * 2 + 1, 1);
    }
  }
  PG.blockEllipse = blockEllipse;

  const C = {
    grass: ['#47912f', '#529f37', '#5dae3e', '#6bbd48'],
    grassLip: '#3b7f29',
    blade: '#86d25c', bladeMid: '#5fb042', bladeDark: '#3b7f29',
    dirt: ['#a8784a', '#b88a56', '#c69a63'],
    dirtEdge: '#93663b',
    water: '#3f9be8', waterEdge: '#2a66b8', waterMid: '#3486d8', waterHi: '#74c4f6', foam: '#c4e9fb',
    mud: '#5b3d22', mudHi: '#7a5530',
  };

  // ---------- terrain ----------
  function inDirtRect(x, y, r) {
    const ex0 = Math.round(Math.sin(y * 0.41 + r.x0) + (hash(y, r.x0) - 0.5) * 1.4);
    const ex1 = Math.round(Math.sin(y * 0.37 + r.x1) + (hash(y, r.x1 + 7) - 0.5) * 1.4);
    const ey0 = Math.round(Math.sin(x * 0.33 + r.y0) + (hash(x, r.y0) - 0.5) * 1.4);
    const ey1 = Math.round(Math.sin(x * 0.29 + r.y1) + (hash(x, r.y1 + 7) - 0.5) * 1.4);
    const a = r.x0 + ex0, b = r.x1 + ex1, c = r.y0 + ey0, d = r.y1 + ey1;
    if (x < a || x > b || y < c || y > d) return false;
    const R = r.round == null ? 3 : r.round;
    const cx = x < a + R ? a + R : x > b - R ? b - R : x;
    const cy = y < c + R ? c + R : y > d - R ? d - R : y;
    const dx = x - cx, dy = y - cy;
    return dx * dx + dy * dy <= R * R + 1;
  }

  // mask values: 0 grass, 1 dirt, 2 water, 3 river bank
  function paintTerrain(g, w, h, spec) {
    const img = g.createImageData(w, h), d = img.data;
    const mask = new Uint8Array(w * h);
    for (const r of spec.dirt || []) {
      for (let y = Math.max(0, r.y0 - 3); y <= Math.min(h - 1, r.y1 + 3); y++)
        for (let x = Math.max(0, r.x0 - 3); x <= Math.min(w - 1, r.x1 + 3); x++)
          if (inDirtRect(x, y, r)) mask[y * w + x] = 1;
    }
    if (spec.river) {
      for (let y = 0; y < h; y++) {
        const c = PG.riverX(y);
        for (let x = c - 7; x <= c + 7; x++) if (x >= 0 && x < w) mask[y * w + x] = Math.abs(x - c) <= 5 ? 2 : 3;
      }
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, m = mask[i];
      const n = 0.5 + 0.2 * Math.sin(x * 0.09 + Math.sin(y * 0.06) * 2.2) + 0.16 * Math.sin(y * 0.11 - x * 0.04)
        + 0.22 * (hash(x >> 2, y >> 2) - 0.5) + dith(x, y) * 0.3;
      let col;
      if (m === 0) {
        const below = y + 1 < h ? mask[i + w] : 0;
        col = below === 1 ? (spec.grassLip || C.grassLip) : (spec.grass || C.grass)[clamp(Math.floor(n * 4), 0, 3)];
      } else if (m === 1) {
        const edge = (x > 0 && mask[i - 1] === 0) || (x < w - 1 && mask[i + 1] === 0) ||
          (y > 0 && mask[i - w] === 0) || (y < h - 1 && mask[i + w] === 0);
        if (spec.pathStyle === 'cobble') col = edge ? '#7d776e' : cobble(x, y);
        else if (spec.pathStyle === 'earth') col = edge ? '#2a3a1c' : earth(x, y, n);
        else col = edge ? C.dirtEdge : C.dirt[clamp(Math.floor(n * 3), 0, 2)];
      } else if (m === 2) {
        const dist = Math.abs(x - PG.riverX(y));
        if (dist === 5) col = C.waterEdge;
        else if (dist === 4) col = hash(x, y) > 0.84 ? C.foam : C.waterMid;
        else col = Math.sin(y * 0.45 + x * 1.3 + Math.sin(y * 0.1) * 3) > 0.88 ? C.waterHi : C.water;
      } else {
        col = Math.abs(x - PG.riverX(y)) === 6 ? C.mud : C.mudHi;
      }
      const c3 = rgb(col);
      d[i * 4] = c3[0]; d[i * 4 + 1] = c3[1]; d[i * 4 + 2] = c3[2]; d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return mask;
  }

  // Cobblestones in staggered rows, with mossy joints.
  function cobble(x, y) {
    const row = Math.floor(y / 3), cx = x + (row & 1) * 2, col = Math.floor(cx / 5);
    if (y % 3 === 0 || cx % 5 === 0) return hash(col * 3 + x, row) > 0.86 ? '#5d8a3a' : '#7d776e';
    if (y % 3 === 1 && cx % 5 === 1) return '#ddd7cc';
    if (y % 3 === 2 && cx % 5 === 4) return '#938d83';
    const k = hash(col, row);
    return k < 0.33 ? '#b3ada3' : k < 0.66 ? '#c4beb3' : '#a8a298';
  }

  // Dark jungle earth with fallen leaves and roots.
  function earth(x, y, n) {
    const k = hash(x, y);
    if (k > 0.965) return ['#b5652a', '#d08a2e', '#8a9a2a', '#a0452a'][Math.floor(k * 1000) % 4];
    if (Math.sin(x * 0.7 + y * 0.23) > 0.97) return '#3a2414';
    return n < 0.35 ? '#4a3220' : n < 0.7 ? '#5a3d26' : '#694a2e';
  }

  function freeRect(mask, w, h, x, y, ww, hh, blocked) {
    if (x < 0 || y < 0 || x + ww > w || y + hh > h) return false;
    for (let j = 0; j < hh; j++) for (let i = 0; i < ww; i++) if (mask[(y + j) * w + x + i] !== 0) return false;
    for (const b of blocked) if (x < b.x1 && x + ww > b.x0 && y < b.y1 && y + hh > b.y0) return false;
    return true;
  }

  function paintDecor(g, w, h, mask, rnd, blocked, density) {
    const at = () => [Math.floor(rnd() * w), Math.floor(rnd() * h)];
    // grass tufts
    for (let k = 0; k < (w * h / 55) * density; k++) {
      const [x, y] = at();
      if (!freeRect(mask, w, h, x, y - 1, 3, 2, blocked)) continue;
      px(g, x, y - 1, C.blade); px(g, x + 2, y - 1, C.blade); px(g, x + 1, y - 1, C.bladeMid); px(g, x + 1, y, C.bladeDark);
    }
    // flowers
    const petals = ['#f4f4f0', '#f4f4f0', '#f29bc0', '#f7d046', '#a8d8ff', '#e0393e', '#c39bf2'];
    // patches of one color, like real wildflowers
    for (let k = 0; k < (w * h / 2600) * density; k++) {
      const [cx, cy] = at();
      const pc = petals[Math.floor(rnd() * petals.length)];
      for (let f = 0; f < 9; f++) {
        const x = cx + Math.round((rnd() - 0.5) * 12), y = cy + Math.round((rnd() - 0.5) * 7);
        if (!freeRect(mask, w, h, x - 1, y - 1, 3, 3, blocked)) continue;
        if (rnd() < 0.5) { px(g, x, y, pc); px(g, x, y + 1, C.bladeDark); }
        else { px(g, x - 1, y, pc); px(g, x + 1, y, pc); px(g, x, y - 1, pc); px(g, x, y + 1, pc); px(g, x, y, '#f7d046'); }
      }
    }
    for (let k = 0; k < (w * h / 230) * density; k++) {
      const [x, y] = at();
      if (!freeRect(mask, w, h, x - 1, y - 1, 3, 4, blocked)) continue;
      const pc = petals[Math.floor(rnd() * petals.length)];
      if (rnd() < 0.35) { px(g, x, y, pc); px(g, x, y + 1, C.bladeDark); continue; }
      px(g, x - 1, y, pc); px(g, x + 1, y, pc); px(g, x, y - 1, pc); px(g, x, y + 1, pc);
      px(g, x, y, pc === '#f7d046' ? '#f07c2a' : '#f7d046');
      px(g, x + 1, y + 2, C.bladeDark);
    }
    // rocks
    for (let k = 0; k < 10 * density; k++) {
      const [x, y] = at();
      if (!freeRect(mask, w, h, x, y, 4, 3, blocked)) continue;
      g.fillStyle = '#3b7f29'; g.fillRect(x + 1, y + 2, 3, 1);
      g.fillStyle = '#8e8e9a'; g.fillRect(x, y, 3, 2);
      g.fillStyle = '#c8c8d0'; g.fillRect(x, y, 2, 1);
      px(g, x + 2, y + 1, '#62626e');
    }
    // mushrooms
    for (let k = 0; k < 6 * density; k++) {
      const [x, y] = at();
      if (!freeRect(mask, w, h, x, y, 6, 4, blocked)) continue;
      g.fillStyle = '#e0393e'; g.fillRect(x, y, 3, 1);
      g.fillStyle = '#9b1d2a'; g.fillRect(x, y + 1, 3, 1);
      px(g, x + 1, y, '#f4f4f0'); px(g, x + 1, y + 2, '#f4f4f0');
      if (rnd() < 0.6) { g.fillStyle = '#e0393e'; g.fillRect(x + 3, y + 1, 2, 1); px(g, x + 3, y + 2, '#f4f4f0'); }
    }
    // stumps
    for (let k = 0; k < 2 * density; k++) {
      const [x, y] = at();
      if (!freeRect(mask, w, h, x - 1, y, 9, 6, blocked)) continue;
      g.fillStyle = 'rgba(20,50,15,0.35)'; g.fillRect(x + 1, y + 5, 8, 1);
      g.fillStyle = '#4a2c18'; g.fillRect(x, y + 2, 7, 3);
      g.fillStyle = '#6b4226'; g.fillRect(x + 1, y + 2, 4, 3);
      g.fillStyle = '#c8925a'; g.fillRect(x + 1, y, 5, 1); g.fillRect(x, y + 1, 7, 1);
      px(g, x + 3, y + 1, '#8f5a32'); px(g, x + 2, y, '#e0b070');
      px(g, x - 1, y + 4, '#4a2c18'); px(g, x + 7, y + 4, '#4a2c18');
    }
  }

  // ---------- trees and bushes ----------
  const LEAF = ['#123a1c', '#1d5428', '#2a7531', '#3f963b', '#6cc04f'];
  const BUSH = ['#173f1c', '#25632b', '#358a36', '#52ad45', '#86d460'];

  PG.drawCanopy = function (g, cx, cy, r, rnd, pal) {
    pal = pal || LEAF;
    const blobs = [];
    const n = r < 7 ? 3 : 6 + Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd() * 0.5;
      blobs.push({ x: cx + Math.cos(a) * r * 0.48, y: cy + Math.sin(a) * r * 0.4, r: r * (0.48 + rnd() * 0.14) });
    }
    blobs.push({ x: cx, y: cy - r * 0.12, r: r * 0.62 });
    blobs.sort((a, b) => a.y - b.y); // lower lumps sit in front
    const front = (x, y) => {
      let f = -1;
      for (let k = 0; k < blobs.length; k++) {
        const b = blobs[k], dx = x + 0.5 - b.x, dy = y + 0.5 - b.y;
        if (dx * dx + dy * dy <= b.r * b.r) f = k;
      }
      return f;
    };
    const ext = Math.ceil(r * 1.2);
    for (let y = Math.floor(cy) - ext; y <= Math.floor(cy) + ext; y++) {
      for (let x = Math.floor(cx) - ext; x <= Math.floor(cx) + ext; x++) {
        const k = front(x, y);
        if (k < 0) continue;
        let tone;
        if (front(x - 1, y) < 0 || front(x + 1, y) < 0 || front(x, y - 1) < 0 || front(x, y + 1) < 0) tone = 0;
        else {
          const below = front(x, y + 1);
          if (below !== k) tone = 1; // dark crease above the lump in front
          else {
            const b = blobs[k];
            const nx = (x + 0.5 - b.x) / b.r, ny = (y + 0.5 - b.y) / b.r;
            const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
            const lum = nx * -0.45 + ny * -0.65 + nz * 0.62 + dith(x, y) * 0.35;
            tone = lum < -0.05 ? 1 : lum < 0.35 ? 2 : lum < 0.72 ? 3 : 4;
            if (tone > 1 && tone < 4 && hash(x * 3, y * 5) > 0.93) tone++;
            if (pal.speckle && tone >= 2) {
              const hs = hash(x * 7 + 1, y * 11 + 3);
              if (hs > 0.9) tone = Math.max(1, tone - 1); else if (hs < 0.07) tone = 4;
            }
          }
        }
        px(g, x, y, pal[tone]);
      }
    }
  };

  PG.drawTree = function (g, cx, cy, r, rnd, part, pal) {
    if (part === 'shadow') {
      g.fillStyle = 'rgba(16,40,12,0.32)';
      blockEllipse(g, cx + 3, cy + r * 0.9, r * 1.05, r * 0.42);
      return;
    }
    const top = Math.round(cy + r * 0.2), bot = Math.round(cy + r + 5);
    const tw = Math.max(4, Math.round(r * 0.36)), tx = Math.round(cx - tw / 2);
    for (let y = top; y <= bot; y++) {
      for (let x = tx; x < tx + tw; x++) {
        const f = (x - tx) / (tw - 1);
        let c = f < 0.3 ? '#8f5a32' : f < 0.75 ? '#6b4226' : '#4a2c18';
        if (hash(x, y * 3) > 0.86) c = '#4a2c18';
        px(g, x, y, c);
      }
    }
    g.fillStyle = '#6b4226'; g.fillRect(tx - 2, bot - 1, 2, 2); g.fillRect(tx + tw, bot - 1, 2, 2);
    g.fillStyle = '#4a2c18'; g.fillRect(tx - 3, bot, 1, 1); g.fillRect(tx + tw + 1, bot, 2, 1);
    PG.drawCanopy(g, cx, cy, r, rnd, pal);
  };

  function drawBush(g, x, y, r, rnd) {
    g.fillStyle = 'rgba(16,40,12,0.3)';
    blockEllipse(g, x + 1, y + r * 0.8, r * 1.1, r * 0.4);
    PG.drawCanopy(g, x, y, r, rnd, BUSH);
    if (rnd() < 0.5) {
      for (let k = 0; k < 4; k++) {
        const bx = Math.round(x + (rnd() - 0.5) * r * 1.1), by = Math.round(y + (rnd() - 0.6) * r * 0.9);
        px(g, bx, by, '#e0393e'); px(g, bx, by - 1, '#ff9a9a');
      }
    }
  }

  // ---------- buildings and props ----------
  function drawCottage(g, cx, y0) {
    const x0 = cx - 16;
    g.fillStyle = 'rgba(16,40,12,0.35)'; g.fillRect(x0 + 3, y0 + 31, 32, 3);
    for (let y = y0 + 14; y <= y0 + 30; y++) {
      g.fillStyle = (y - y0) % 3 === 2 ? '#6e4320' : '#a0703c';
      g.fillRect(x0 + 1, y, 30, 1);
      if ((y - y0) % 3 === 0) { px(g, x0 + 1, y, '#d8a868'); px(g, x0 + 30, y, '#d8a868'); }
    }
    g.fillStyle = '#5a3518'; g.fillRect(x0, y0 + 14, 2, 17); g.fillRect(x0 + 30, y0 + 14, 2, 17);
    // door
    g.fillStyle = '#3e2410'; g.fillRect(x0 + 12, y0 + 20, 8, 11);
    g.fillStyle = '#7a4a24'; g.fillRect(x0 + 13, y0 + 21, 6, 10);
    g.fillStyle = '#5a3518'; g.fillRect(x0 + 15, y0 + 21, 1, 10); g.fillRect(x0 + 13, y0 + 25, 6, 1);
    px(g, x0 + 17, y0 + 27, '#f7d046');
    // windows with flower boxes
    for (const wx of [x0 + 4, x0 + 22]) {
      g.fillStyle = '#3e2410'; g.fillRect(wx, y0 + 18, 6, 6);
      g.fillStyle = '#8fd0ee'; g.fillRect(wx + 1, y0 + 19, 4, 4);
      g.fillStyle = '#3e2410'; g.fillRect(wx + 1, y0 + 21, 4, 1); g.fillRect(wx + 3, y0 + 19, 1, 4);
      px(g, wx + 1, y0 + 19, '#e8f8ff');
      g.fillStyle = '#6e4320'; g.fillRect(wx - 1, y0 + 25, 8, 2);
      px(g, wx, y0 + 24, '#e0393e'); px(g, wx + 2, y0 + 24, '#3a9d4a'); px(g, wx + 3, y0 + 24, '#f7d046');
      px(g, wx + 5, y0 + 24, '#e0393e'); px(g, wx + 6, y0 + 24, '#3a9d4a');
    }
    // roof
    for (let y = y0; y <= y0 + 13; y++) {
      const row = y - y0, inset = Math.max(0, 2 - row);
      g.fillStyle = row % 3 === 2 ? '#5e2620' : row < 2 ? '#b5584a' : '#8b3a2e';
      g.fillRect(x0 - 2 + inset, y, 36 - inset * 2, 1);
      if (row % 3 !== 2) {
        g.fillStyle = '#6e2b23';
        for (let x = x0 - 1 + (Math.floor(row / 3) % 2) * 3; x < x0 + 33; x += 6) g.fillRect(x, y, 1, 1);
      }
    }
    g.fillStyle = '#d27565'; g.fillRect(x0 + 2, y0, 28, 1);
    g.fillStyle = '#3e1a16'; g.fillRect(x0 - 2, y0 + 14, 36, 1);
    // chimney
    g.fillStyle = '#7a7a86'; g.fillRect(x0 + 23, y0 - 4, 5, 8);
    g.fillStyle = '#a4a4b0'; g.fillRect(x0 + 23, y0 - 4, 5, 1);
    g.fillStyle = '#55555f'; g.fillRect(x0 + 27, y0 - 3, 1, 7); g.fillRect(x0 + 23, y0 - 1, 4, 1);
    // doorstep
    g.fillStyle = '#9e9e9e'; g.fillRect(x0 + 11, y0 + 31, 10, 2);
    g.fillStyle = '#c8c8d0'; g.fillRect(x0 + 11, y0 + 31, 10, 1);
    return {
      windows: [{ x: x0 + 5, y: y0 + 19 }, { x: x0 + 23, y: y0 + 19 }],
      chimney: { x: x0 + 25, y: y0 - 5 },
    };
  }

  function drawWell(g, cx, y0) {
    g.fillStyle = 'rgba(16,40,12,0.35)'; blockEllipse(g, cx + 2, y0 + 21, 9, 3);
    // front wall
    for (let y = y0 + 14; y <= y0 + 20; y++) {
      for (let x = cx - 7; x <= cx + 7; x++) {
        const brick = ((x + (Math.floor((y - y0) / 2) % 2) * 2) % 4 === 0) || (y - y0) % 2 === 0;
        px(g, x, y, brick ? '#6a6a76' : (x < cx ? '#a4a4b0' : '#8a8a96'));
      }
    }
    // rim and water
    g.fillStyle = '#b8b8c4'; blockEllipse(g, cx, y0 + 14, 7, 3);
    g.fillStyle = '#1d3557'; blockEllipse(g, cx, y0 + 14, 5, 2);
    px(g, cx - 2, y0 + 13, '#4f86c6');
    // posts, crank and roof
    g.fillStyle = '#6b4226'; g.fillRect(cx - 7, y0 + 3, 2, 12); g.fillRect(cx + 6, y0 + 3, 2, 12);
    g.fillStyle = '#c99a5b'; g.fillRect(cx - 5, y0 + 6, 11, 1);
    g.fillStyle = '#d8c8a0'; g.fillRect(cx, y0 + 7, 1, 5);
    g.fillStyle = '#8f5a32'; g.fillRect(cx - 1, y0 + 11, 3, 2);
    for (let y = y0; y <= y0 + 3; y++) {
      g.fillStyle = y === y0 ? '#b5584a' : y === y0 + 3 ? '#5e2620' : '#8b3a2e';
      g.fillRect(cx - 9 + (y === y0 ? 1 : 0), y, 19 - (y === y0 ? 2 : 0), 1);
    }
  }

  function drawLamp(g, x, y0) {
    g.fillStyle = 'rgba(16,40,12,0.35)'; g.fillRect(x, y0 + 12, 4, 1);
    g.fillStyle = '#2a2a33'; g.fillRect(x, y0 + 3, 1, 9); g.fillRect(x - 1, y0 + 11, 3, 1);
    g.fillStyle = '#2a2a33'; g.fillRect(x - 1, y0, 3, 4);
    px(g, x, y0 + 1, '#f7e48a'); px(g, x, y0 + 2, '#f7d046');
    return { x, y: y0 + 1 };
  }

  function drawBridge(g, b) {
    let cmin = 1e9, cmax = -1e9;
    for (let y = b.y0; y <= b.y1; y++) { const c = PG.riverX(y); cmin = Math.min(cmin, c); cmax = Math.max(cmax, c); }
    const x0 = cmin - 9, x1 = cmax + 9;
    b.x0 = x0; b.x1 = x1;
    g.fillStyle = 'rgba(10,30,60,0.45)'; g.fillRect(x0 + 2, b.y1 + 1, x1 - x0 - 3, 2);
    for (let x = x0; x <= x1; x++) {
      const k = (x - x0) % 3;
      g.fillStyle = k === 2 ? '#6e4320' : (Math.floor((x - x0) / 3) % 2 ? '#a06a34' : '#b47c42');
      g.fillRect(x, b.y0 + 1, 1, b.y1 - b.y0 - 1);
      if (k !== 2 && hash(x, b.y0) > 0.7) px(g, x, b.y0 + 2 + Math.floor(hash(x, 9) * (b.y1 - b.y0 - 3)), '#8a5a2c');
    }
    g.fillStyle = '#c99a5b'; g.fillRect(x0, b.y0, x1 - x0 + 1, 1);
    g.fillStyle = '#5a3518'; g.fillRect(x0, b.y1, x1 - x0 + 1, 1); g.fillRect(x0, b.y0 + 1, x1 - x0 + 1, 1);
    g.fillStyle = '#4a2c18';
    for (const pxl of [x0, (x0 + x1) >> 1, x1 - 1]) { g.fillRect(pxl, b.y0 - 2, 2, 3); g.fillRect(pxl, b.y1 - 1, 2, 3); }
  }

  function drawReeds(g, h, rnd, bridges) {
    for (let k = 0; k < Math.floor(h / 9); k++) {
      const y = 4 + Math.floor(rnd() * (h - 8));
      if (bridges.some(b => y > b.y0 - 5 && y < b.y1 + 8)) continue;
      const side = rnd() < 0.5 ? -1 : 1;
      const x = PG.riverX(y) + side * (6 + Math.floor(rnd() * 2));
      for (let r = 0; r < 3; r++) {
        const rx = x + r * side, tall = 3 + Math.floor(rnd() * 3);
        g.fillStyle = r === 1 ? '#3f8a2e' : '#5fb042';
        g.fillRect(rx, y - tall, 1, tall);
        if (r === 1 && rnd() < 0.6) { g.fillStyle = '#6b4226'; g.fillRect(rx, y - tall - 2, 1, 2); }
      }
    }
    // stones in the stream with a little foam
    for (let k = 0; k < Math.max(2, Math.floor(h / 80)); k++) {
      const y = 6 + Math.floor(rnd() * (h - 12));
      if (bridges.some(b => y > b.y0 - 4 && y < b.y1 + 6)) continue;
      const x = PG.riverX(y) + Math.floor((rnd() - 0.5) * 6);
      g.fillStyle = '#8e8e9a'; g.fillRect(x, y, 2, 1);
      g.fillStyle = '#c8c8d0'; g.fillRect(x, y - 1, 1, 1);
      g.fillStyle = '#e8f8ff'; g.fillRect(x - 1, y + 1, 4, 1);
    }
  }

  function drawLilies(g, w, h, rnd, bridges) {
    for (let k = 0; k < Math.max(2, Math.floor(h / 70)); k++) {
      const y = 6 + Math.floor(rnd() * (h - 12));
      if (bridges.some(b => y > b.y0 - 6 && y < b.y1 + 6)) continue;
      const x = PG.riverX(y) + (rnd() < 0.5 ? -3 : 1);
      g.fillStyle = '#2f8a3a'; g.fillRect(x, y, 4, 2); g.fillRect(x + 1, y - 1, 2, 1);
      px(g, x + 2, y, '#1f6b3a');
      px(g, x + 1, y - 1, rnd() < 0.5 ? '#f29bc0' : '#f4f4f0');
    }
  }

  PG.paintTerrain = paintTerrain;
  PG.paintDecor = paintDecor;
  PG.freeRect = freeRect;
  PG.hash = hash;
  PG.px = px;

  // ---------- whole scene ----------
  // spec: { seed, dirt[], river, bridges[], trees[], bushes, blocked[], density, cottage, well, lamp }
  PG.paintScenery = function (g, w, h, spec) {
    const rnd = PG.rng(spec.seed || 7);
    const blocked = spec.blocked || [];
    const mask = paintTerrain(g, w, h, spec);
    // pebbles on the paths
    for (let k = 0; k < w * h / 150; k++) {
      const x = Math.floor(rnd() * w), y = Math.floor(rnd() * (h - 1));
      if (mask[y * w + x] !== 1 || mask[(y + 1) * w + x] !== 1) continue;
      const c = rnd();
      if (c < 0.6) px(g, x, y, '#d6ad78');
      else if (c < 0.85) px(g, x, y, '#9a6c40');
      else { px(g, x, y, '#c0c0c8'); px(g, x, y + 1, '#7a7a86'); }
    }
    for (const b of spec.bridges || []) drawBridge(g, b);
    if (spec.river) { drawLilies(g, w, h, rnd, spec.bridges || []); drawReeds(g, h, rnd, spec.bridges || []); }
    paintDecor(g, w, h, mask, rnd, blocked, spec.density || 1);
    for (let k = 0, placed = 0; k < 200 && placed < (spec.bushes || 0); k++) {
      const r = 4 + Math.floor(rnd() * 3);
      const x = Math.floor(rnd() * w), y = Math.floor(rnd() * h);
      if (!freeRect(mask, w, h, x - r - 1, y - r - 1, 2 * r + 3, 2 * r + 4, blocked)) continue;
      drawBush(g, x, y, r, rnd);
      blocked.push({ x0: x - r - 2, x1: x + r + 2, y0: y - r - 2, y1: y + r + 3 });
      placed++;
    }
    const fixtures = {};
    if (spec.cottage) Object.assign(fixtures, drawCottage(g, spec.cottage.x, spec.cottage.y));
    if (spec.well) drawWell(g, spec.well.x, spec.well.y);
    if (spec.lamp) fixtures.lamp = drawLamp(g, spec.lamp.x, spec.lamp.y);
    const trees = (spec.trees || []).slice().sort((a, b) => a.y - b.y);
    for (const t of trees) PG.drawTree(g, t.x, t.y, t.r, rnd, 'shadow');
    for (const t of trees) PG.drawTree(g, t.x, t.y, t.r, rnd, 'body');
    return fixtures;
  };

  PG.gardenSpec = function (rows) {
    const W = L.W, H = PG.worldH(rows);
    const rnd = PG.rng(1000 + rows);
    const dirt = [], bridges = [], blocked = [];
    for (let r = 0; r < rows; r++) {
      const top = PG.rowTop(r);
      dirt.push({ x0: L.SIDE - 4, x1: W - L.SIDE + 3, y0: top + 20, y1: top + 51, round: 4 });
      if (r < rows - 1) {
        dirt.push({ x0: L.HOUSE_X - 3, x1: L.HOUSE_X + 3, y0: top + 46, y1: top + L.CH + 24, round: 1 });
        dirt.push({ x0: L.WELL_X - 3, x1: L.WELL_X + 3, y0: top + 46, y1: top + L.CH + 24, round: 1 });
      }
      bridges.push({ y0: top + 32, y1: top + 40 });
    }
    // paths up to the cottage and the well
    dirt.push({ x0: L.HOUSE_X - 3, x1: L.HOUSE_X + 3, y0: 44, y1: L.TOP + 24, round: 1 });
    dirt.push({ x0: L.HOUSE_X - 10, x1: L.HOUSE_X + 10, y0: 43, y1: 49, round: 2 });
    dirt.push({ x0: L.WELL_X - 3, x1: L.WELL_X + 3, y0: 36, y1: L.TOP + 24, round: 1 });
    // keep scenery out of the space where plants grow
    for (let i = 0; i < rows * L.COLS; i++) {
      const p = PG.bedPos(i);
      blocked.push({ x0: p.x - 1, x1: p.x + L.BW + 1, y0: p.y - 26, y1: p.y + L.BD + L.FH + 3 });
    }
    blocked.push({ x0: L.HOUSE_X - 19, x1: L.HOUSE_X + 19, y0: 4, y1: 46 });
    blocked.push({ x0: L.WELL_X - 11, x1: L.WELL_X + 11, y0: 12, y1: 40 });
    blocked.push({ x0: L.HOUSE_X + 9, x1: L.HOUSE_X + 15, y0: 30, y1: 46 });

    const trees = [];
    const skipTop = x => Math.abs(x - L.HOUSE_X) < 27 || Math.abs(x - L.RIVER) < 17 || Math.abs(x - L.WELL_X) < 19;
    for (let x = -6; x <= W + 6; x += 21 + Math.floor(rnd() * 8)) {
      if (!skipTop(x)) trees.push({ x, y: 3 + Math.floor(rnd() * 8), r: 12 + Math.floor(rnd() * 5) });
    }
    for (let y = 38; y < H - 12; y += 22 + Math.floor(rnd() * 8)) {
      trees.push({ x: 4 + Math.floor(rnd() * 6), y, r: 11 + Math.floor(rnd() * 5) });
      trees.push({ x: W - 4 - Math.floor(rnd() * 6), y: y + 11, r: 11 + Math.floor(rnd() * 5) });
    }
    for (let x = -4; x <= W + 6; x += 21 + Math.floor(rnd() * 8)) {
      if (Math.abs(x - L.RIVER) >= 18) trees.push({ x, y: H - 2 + Math.floor(rnd() * 5), r: 12 + Math.floor(rnd() * 5) });
    }
    return {
      seed: 77 + rows, dirt, river: true, bridges, trees, blocked,
      bushes: 5 + rows * 3, density: 1,
      cottage: { x: L.HOUSE_X, y: 12 }, well: { x: L.WELL_X, y: 16 }, lamp: { x: L.HOUSE_X + 12, y: 32 },
    };
  };

  // ---------- raised bed ----------
  const WOOD = { rim: '#a8723a', hi: '#d29a5a', dark: '#7a4a24', face: '#7d4c25', faceDark: '#5a3518', seam: '#43260f', post: '#8a5a2c', postHi: '#e0b070', postDark: '#4a2c14' };
  const CHAR = { rim: '#4a3a30', hi: '#5e4a3c', dark: '#2a1e18', face: '#3b2c24', faceDark: '#251a14', seam: '#1a120e', post: '#3a2a20', postHi: '#6a5040', postDark: '#1a120e' };

  PG.drawBed = function (g, bx, by, opts) {
    opts = opts || {};
    const W = L.BW, D = L.BD, F = L.FH, c = opts.charred ? CHAR : WOOD;
    g.fillStyle = 'rgba(40,22,8,0.35)';
    g.fillRect(bx + 2, by + D + F, W - 1, 2);
    g.fillRect(bx + W, by + 3, 2, D + F - 1);
    if (opts.highlight) {
      g.fillStyle = opts.highlight;
      g.fillRect(bx - 3, by - 3, W + 6, 1); g.fillRect(bx - 3, by + D + F + 2, W + 6, 1);
      g.fillRect(bx - 3, by - 3, 1, D + F + 6); g.fillRect(bx + W + 2, by - 3, 1, D + F + 6);
    }
    // front face
    g.fillStyle = c.face; g.fillRect(bx, by + D, W, F);
    g.fillStyle = c.seam; g.fillRect(bx, by + D + 2, W, 1);
    g.fillRect(bx + 11, by + D, 1, 2); g.fillRect(bx + 23, by + D, 1, 2);
    g.fillRect(bx + 6, by + D + 3, 1, 1); g.fillRect(bx + 17, by + D + 3, 1, 1); g.fillRect(bx + 28, by + D + 3, 1, 1);
    g.fillStyle = c.faceDark; g.fillRect(bx, by + D + F - 1, W, 1);
    // rim
    g.fillStyle = c.rim; g.fillRect(bx, by, W, D);
    g.fillStyle = c.hi; g.fillRect(bx, by, W, 1); g.fillRect(bx, by, 1, D); g.fillRect(bx + 2, by + D - 2, W - 4, 1);
    g.fillStyle = c.dark; g.fillRect(bx + W - 1, by, 1, D);
    // soil
    const soil = opts.charred ? ['#1d1b22', '#2a252c', '#0f0f14'] : ['#5a3820', '#6e4a2c', '#432814'];
    g.fillStyle = soil[0]; g.fillRect(bx + 2, by + 2, W - 4, D - 4);
    g.fillStyle = soil[2]; g.fillRect(bx + 2, by + 2, W - 4, 1); g.fillRect(bx + 2, by + 2, 1, D - 4);
    for (const fy of [by + 5, by + 8, by + 11]) {
      g.fillStyle = soil[2]; g.fillRect(bx + 4, fy, W - 8, 1);
      g.fillStyle = soil[1]; g.fillRect(bx + 4, fy + 1, W - 8, 1);
    }
    // corner posts
    for (const x of [bx - 1, bx + W - 2]) {
      g.fillStyle = c.post; g.fillRect(x, by - 1, 3, 3);
      g.fillStyle = c.postHi; g.fillRect(x, by - 1, 2, 1);
      g.fillStyle = c.post; g.fillRect(x, by + D - 2, 3, F + 2);
      g.fillStyle = c.postHi; g.fillRect(x, by + D - 2, 2, 1);
      g.fillStyle = c.postDark; g.fillRect(x + 2, by + D - 1, 1, F + 1);
    }
    if (opts.charred) {
      const t = opts.t || 0;
      for (let k = 0; k < 7; k++) {
        if (Math.floor(t * 3 + k * 1.7) % 3 === 0) continue;
        px(g, bx + 4 + ((k * 11) % (W - 8)), by + 3 + ((k * 7) % (D - 6)), k % 2 ? '#f07c2a' : '#e0393e');
      }
      g.fillStyle = c.seam;
      g.fillRect(bx + 3, by + D + 1, 4, 1); g.fillRect(bx + 20, by + D + 3, 5, 1); g.fillRect(bx + 13, by, 3, 1);
    }
  };

  function drawMini(g, rows, x, baseY, tint) {
    if (tint) PG.drawSprite(g, rows, x, baseY, { tint });
    else PG.drawMiniImg(g, rows.join('/'), rows, x, baseY);
  }

  // The plant and its companion crops inside a bed.
  PG.drawBedPlant = function (g, bx, by, species, stage, opts) {
    opts = opts || {};
    const sp = PG.SPECIES[species % PG.SPECIES.length];
    const tuft = stage >= 4 ? PG.MINI[sp.id] : PG.TUFT[stage];
    const tw = tuft ? tuft[0].length : 0;
    const back = [3, 26], front = [4, 11, 18, 25];
    if (tuft) for (const ox of back) drawMini(g, tuft, bx + ox + Math.floor((5 - tw) / 2), by + 6, opts.tint);
    if (stage <= 1) {
      // seed marker stake in the back corner, painted in the plant's color
      g.fillStyle = '#c99a5b'; g.fillRect(bx + 4, by + 1, 1, 6);
      g.fillStyle = PG.ACCENT[sp.id]; g.fillRect(bx + 3, by - 1, 3, 2);
      px(g, bx + 3, by - 1, '#ffffff');
    }
    if (opts.tint) PG.drawSprite(g, PG.spriteFor(species, stage), bx + 9, by + 8, { sway: opts.sway, tint: opts.tint });
    else {
      if (stage >= 2) { g.fillStyle = 'rgba(20,8,0,0.35)'; g.fillRect(bx + 12, by + 7, 11, 2); }
      PG.drawPlant(g, species, stage, bx + 9, by + 8, opts.sway, opts.look);
    }
    if (tuft) for (const ox of front) drawMini(g, tuft, bx + ox + Math.floor((5 - tw) / 2), by + 13, opts.tint);
    if (stage >= 4 && opts.t != null) {
      const k = Math.floor(opts.t * 3 + (opts.i || 0)) % 4;
      const spots = [[2, 6], [13, 3], [4, 14], [12, 12]];
      px(g, bx + 9 + spots[k][0], by + 8 - 22 + spots[k][1], '#fff7b0');
    }
  };

  PG.drawSign = function (g, bx, by, color) {
    const x = bx + L.BW - 3, y = by - 9;
    g.fillStyle = '#5a3518'; g.fillRect(x + 2, y + 5, 1, 6);
    g.fillStyle = '#3e2410'; g.fillRect(x - 1, y - 1, 7, 7);
    g.fillStyle = color; g.fillRect(x, y, 5, 5);
    g.fillStyle = '#1b1b2a'; g.fillRect(x + 2, y + 1, 1, 2); g.fillRect(x + 2, y + 4, 1, 1);
  };

  PG.drawArrow = function (g, x, y) {
    const rows = ['kkkkkkk', 'kyyyyyk', '.kyyyk.', '..kyk..', '...k...'];
    rows.forEach((r, j) => {
      for (let i = 0; i < r.length; i++) if (r[i] !== '.') px(g, x + i - 3, y + j, r[i] === 'k' ? '#1b1b2a' : '#ffe066');
    });
  };

  PG.drawSmoke = function (g, x, y, t, seed, spread) {
    for (let k = 0; k < 4; k++) {
      const p = (t * 0.35 + k / 4 + seed * 0.17) % 1;
      const s = 1 + Math.floor(p * 3);
      g.fillStyle = 'rgba(' + (spread ? '200,200,210,' : '70,70,80,') + (0.6 * (1 - p)).toFixed(2) + ')';
      g.fillRect(Math.round(x + p * (spread || 2) + Math.sin(p * 6 + k) * 1.5), Math.round(y - p * 16), s, s);
    }
  };

  // ---------- per-frame life ----------
  PG.drawSceneFx = function (g, scene, t, hour) {
    const W = scene.W, H = scene.H, bridges = scene.spec.bridges;
    // water glints drifting downstream
    for (let k = 0; k < Math.floor(H / 12); k++) {
      const y = Math.floor((k * 37 + t * 9) % (H + 6)) - 3;
      if (bridges.some(b => y >= b.y0 - 1 && y <= b.y1 + 2)) continue;
      const x = PG.riverX(y) + ((k * 5) % 7) - 3;
      g.fillStyle = k % 3 ? '#a8dcf7' : '#e8f8ff';
      g.fillRect(x, y, k % 2 ? 2 : 1, 1);
    }
    if (scene.fixtures.chimney) PG.drawSmoke(g, scene.fixtures.chimney.x, scene.fixtures.chimney.y, t, 0, 8);
    const night = hour >= 20 || hour < 6;
    if (!night) {
      // cloud shadows
      g.fillStyle = 'rgba(10,20,40,0.07)';
      for (let k = 0; k < 2; k++) {
        const x = ((t * 2.5 + k * 170) % (W + 140)) - 70;
        PG.blockEllipse(g, x, (k * 97 + 60) % H, 34, 13);
      }
      // a few leaves drifting on the breeze
      for (let k = 0; k < 7; k++) {
        const x = Math.round(((hash(k, 5) * W) + t * (7 + k)) % (W + 20)) - 10;
        const y = Math.round(((hash(k, 6) * H) + t * (4 + (k % 3) * 2)) % (H + 10)) - 5 + Math.round(Math.sin(t * 1.7 + k) * 3);
        g.fillStyle = k % 3 === 0 ? '#e0b03a' : k % 3 === 1 ? '#7ccb55' : '#a6d65a';
        g.fillRect(x, y, 2, 1);
        if (Math.floor(t * 3 + k) % 2) g.fillRect(x + 1, y - 1, 1, 1);
      }
      // butterflies
      const cols = ['#f4f4f0', '#f7d046', '#f29bc0'];
      for (let k = 0; k < 3; k++) {
        const x = Math.round(((k * 97 + t * (6 + k * 2)) % (W - 60)) + 30);
        const y = Math.round((k === 0 ? 40 : PG.rowTop(Math.min(k, scene.rows - 1)) + 4) + Math.sin(t * 2.2 + k) * 5);
        const open = Math.floor(t * 8 + k) % 2 === 0;
        px(g, x, y, '#1b1b2a');
        g.fillStyle = cols[k];
        if (open) { g.fillRect(x - 1, y - 1, 1, 2); g.fillRect(x + 1, y - 1, 1, 2); }
        else g.fillRect(x, y - 1, 1, 1);
      }
    }
  };

  // Time of day tint, lit windows and fireflies. Drawn after everything else.
  PG.drawLighting = function (g, scene, hour, t) {
    const W = scene.W, H = scene.H;
    const night = hour >= 20 || hour < 6;
    if (night) { g.fillStyle = 'rgba(12,18,56,0.5)'; g.fillRect(0, 0, W, H); }
    else if (hour >= 17) { g.fillStyle = 'rgba(255,120,60,0.13)'; g.fillRect(0, 0, W, H); }
    else if (hour < 8) { g.fillStyle = 'rgba(255,200,140,0.08)'; g.fillRect(0, 0, W, H); }
    if (!night && hour < 17) return;
    const f = scene.fixtures;
    for (const w of f.windows || []) {
      g.fillStyle = 'rgba(255,210,90,0.22)'; g.fillRect(w.x - 2, w.y - 2, 8, 8);
      g.fillStyle = '#ffd35a'; g.fillRect(w.x, w.y, 4, 4);
      g.fillStyle = '#5a3518'; g.fillRect(w.x, w.y + 2, 4, 1); g.fillRect(w.x + 2, w.y, 1, 4);
    }
    if (f.lamp) {
      g.fillStyle = 'rgba(255,230,140,0.18)'; PG.blockEllipse(g, f.lamp.x, f.lamp.y + 1, 7, 5);
      g.fillStyle = '#fff2a8'; g.fillRect(f.lamp.x, f.lamp.y, 1, 2);
    }
    if (!night) return;
    for (let k = 0; k < 16; k++) {
      if (Math.sin(t * 2 + k * 3) < 0.1) continue;
      const x = Math.round(hash(k, 1) * W + Math.sin(t * 0.5 + k) * 8);
      const y = Math.round(hash(k, 2) * H + Math.cos(t * 0.4 + k * 2) * 6);
      g.fillStyle = 'rgba(247,247,138,0.3)'; g.fillRect(x - 1, y - 1, 3, 3);
      g.fillStyle = '#f7f78a'; g.fillRect(x, y, 1, 1);
    }
  };
})();
