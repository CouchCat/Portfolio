// The Harvest Grove: every assignment you finished, in full bloom, in a lush jungle.
// A waterfall pours off a mossy cliff into a turquoise lagoon beside an overgrown temple.
// Mossy stone terraces hold the harvest along an earthen path down to a glowing spring.
window.PG = window.PG || {};

(function () {
  const G = PG.GROVE = {
    W: 320, BASE: 320, TOP: 100, ROW: 42, BOTTOM: 68,
    PER_BED: 5, BED_W: 120, BED_D: 18, BED_F: 5,
    LEFT: 26, RIGHT: 175, PATH_X: 160, MIN_ROWS: 2,
  };
  G.perRow = G.PER_BED * 2;
  G.rows = n => Math.max(G.MIN_ROWS, Math.ceil(n / G.perRow));
  G.height = rows => G.TOP + rows * G.ROW + G.BOTTOM;
  G.rowTop = r => G.TOP + r * G.ROW;
  G.bedTop = r => G.rowTop(r) + 14;
  G.slot = function (i) {
    const r = Math.floor(i / G.perRow), k = i % G.perRow, side = k < G.PER_BED ? 0 : 1, j = k % G.PER_BED;
    const bx = side ? G.RIGHT : G.LEFT;
    return { x: bx + 9 + j * 22, base: G.bedTop(r) + 10, row: r, side, j };
  };

  const px = (g, x, y, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); };
  const pal = (a, speckle) => { a.speckle = speckle; return a; };

  // palettes: outline, shade, mid, light, highlight
  const BANANA = ['#0c2a12', '#2a6e22', '#3f8f2c', '#62b23a', '#b4e06a'];
  const MONSTERA = ['#08231a', '#13573a', '#1b7646', '#2c9a55', '#86d68a'];
  const FROND = ['#0e2c16', '#2b7428', '#3f932e', '#66b83e', '#c2e47a'];
  const BACKLEAF = ['#06190f', '#0e3220', '#15462b', '#1f5e38', '#3f8452'];
  const FG = ['#020c06', '#082414', '#0d331d', '#154a2a', '#2f6e44'];
  const JUNGLE = pal(['#0b2b18', '#14462a', '#1f6535', '#33873f', '#6abf4f'], true);
  const TEAL = pal(['#08281f', '#0f4535', '#18644a', '#2a8a62', '#62c08a'], true);
  const LIME = pal(['#15360f', '#255a18', '#3a7f22', '#5aa52e', '#9bd650'], true);
  const DEEP = pal(['#04140b', '#0a2616', '#113a22', '#1a5030', '#2f7044'], true);
  const GRASS = ['#256b2f', '#2c7a35', '#34893c', '#3f9744'];
  const FLOWERS = ['#e0393e', '#f2689b', '#f08a2a', '#f7d046', '#c06bff'];

  // waterfall and lagoon
  const FALL = { x0: 146, x1: 174, y0: 12, y1: 70 };
  const LAGOON = { x: 160, y: 79, rx: 50, ry: 11 };

  // ---------- plant primitives ----------
  // A big leaf drawn along a drooping midrib. o: droop, slits (banana tears), holes (monstera), stem.
  function leaf(g, x0, y0, ang, len, wid, p, o) {
    o = o || {};
    const droop = o.droop == null ? 0.5 : o.droop, stem = o.stem || 0;
    const pts = [];
    let x = x0, y = y0;
    const N = Math.ceil(len * 2);
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const a = ang + (Math.PI / 2 - ang) * droop * t * t;
      pts.push({ x, y, a, t });
      x += Math.cos(a) * 0.5; y += Math.sin(a) * 0.5;
    }
    for (const pass of [0, 1]) {
      for (const q of pts) {
        if (q.t < stem) { if (pass) px(g, q.x, q.y, p[1]); continue; }
        const tt = (q.t - stem) / (1 - stem);
        const w = wid * Math.pow(Math.sin(Math.PI * Math.pow(tt, 0.8)), 0.75);
        const nx = -Math.sin(q.a), ny = Math.cos(q.a);
        const up = ny < 0 ? 1 : -1;
        const pad = pass ? 0 : 1;
        for (let s = -w - pad; s <= w + pad; s += 0.5) {
          const X = Math.round(q.x + nx * s), Y = Math.round(q.y + ny * s);
          if (!pass) { px(g, X, Y, p[0]); continue; }
          const f = Math.abs(s) / (w + 0.01), along = tt * len;
          if (o.slits && f > 0.3 && ((along - f * wid * 0.9) % 4 + 4) % 4 < 0.55) { px(g, X, Y, p[0]); continue; }
          if (o.holes) {
            const seg = along % 5.5;
            if (f > 0.4 && f < 0.7 && seg > 2 && seg < 3.4 && tt > 0.2 && tt < 0.85) { px(g, X, Y, p[0]); continue; }
            if (f > 0.85 && seg < 0.8 && tt > 0.15) { px(g, X, Y, p[0]); continue; }
          }
          const upper = s * up > 0;
          let c = upper ? (f < 0.6 ? p[3] : p[2]) : (f < 0.5 ? p[2] : p[1]);
          if (Math.abs(s) < 0.4 && tt > 0.05 && tt < 0.9) c = p[4];
          else if (upper && f > 0.15 && f < 0.35 && tt > 0.2 && tt < 0.6) c = p[4] === c ? c : (PG.hash(X, Y) > 0.6 ? p[4] : p[3]);
          px(g, X, Y, c);
        }
      }
    }
  }

  function palm(g, x, base, h, lean, rnd, dark) {
    // ringed trunk, lit from the left
    let tx = x;
    for (let i = 0; i < h; i++) {
      const t = i / h, w = t > 0.65 ? 3 : 4;
      tx = Math.round(x + lean * t * t * h * 0.4);
      for (let k = 0; k < w; k++) {
        let c = k === 0 ? '#b08a5a' : k === w - 1 ? '#5a3f26' : '#8a6a44';
        if (i % 3 === 0) c = k === 0 ? '#8a6a44' : '#4a3220';
        px(g, tx + k - 1, base - i, c);
      }
    }
    const cx = tx + 1, cy = base - h;
    const p = dark ? BACKLEAF : FROND;
    const back = [-2.75, -1.95, -1.15, -0.4];
    const front = [Math.PI - 0.15, -2.35, -1.55, -0.8, 0.15, Math.PI - 0.7, 0.7];
    for (const a of back) leaf(g, cx, cy, a + (rnd() - 0.5) * 0.2, 13 + rnd() * 4, 2.6, BACKLEAF, { slits: true, droop: 0.85 });
    // coconuts
    g.fillStyle = '#5a3a1a'; g.fillRect(cx - 2, cy + 1, 2, 2); g.fillRect(cx + 1, cy + 2, 2, 2);
    g.fillStyle = '#8a6a2a'; g.fillRect(cx - 2, cy + 1, 1, 1); g.fillRect(cx + 1, cy + 2, 1, 1);
    for (const a of front) leaf(g, cx, cy, a + (rnd() - 0.5) * 0.2, 14 + rnd() * 6, 3, p, { slits: true, droop: 0.8 });
    return { x: cx, y: cy };
  }

  function banana(g, x, base, rnd, scale, p) {
    scale = scale || 1;
    const sh = Math.round(9 * scale);
    g.fillStyle = 'rgba(8,30,12,0.35)'; PG.blockEllipse(g, x + 2, base + 1, 6 * scale, 2);
    for (let i = 0; i < sh; i++) { px(g, x, base - i, '#9cc05a'); px(g, x + 1, base - i, '#6a9a3a'); px(g, x - 1, base - i, '#bcd878'); }
    const angs = [-2.55, -0.55, -1.95, -1.15, Math.PI - 0.3, 0.25];
    for (const a of angs) leaf(g, x, base - sh, a + (rnd() - 0.5) * 0.25, (13 + rnd() * 5) * scale, 4.3 * scale, p || BANANA, { slits: true, droop: 0.5 });
  }

  function monstera(g, x, base, rnd, scale, p) {
    scale = scale || 1;
    g.fillStyle = 'rgba(8,30,12,0.35)'; PG.blockEllipse(g, x + 1, base + 1, 8 * scale, 2);
    const angs = [-2.7, -0.45, -2.0, -1.1, -1.55];
    for (const a of angs) leaf(g, x, base, a + (rnd() - 0.5) * 0.3, (12 + rnd() * 4) * scale, 5 * scale, p || MONSTERA, { holes: true, droop: 0.35, stem: 0.3 });
  }

  function fern(g, x, base, rnd, size) {
    size = size || 1;
    const n = 7;
    for (let k = 0; k < n; k++) {
      const a0 = -Math.PI + 0.25 + (k / (n - 1)) * (Math.PI - 0.5);
      const len = (7 + rnd() * 4) * size;
      let fx = x, fy = base;
      for (let i = 0; i < len; i++) {
        const t = i / len, a = a0 + (Math.PI / 2 - a0) * 0.6 * t * t;
        fx += Math.cos(a); fy += Math.sin(a);
        px(g, fx, fy, '#2a7a2e');
        if (i % 2 === 0 && t < 0.9) {
          const nx = -Math.sin(a), ny = Math.cos(a), lw = Math.max(1, Math.round((1 - t) * 2.2 * size));
          for (let s = 1; s <= lw; s++) { px(g, fx + nx * s, fy + ny * s, '#4faa3e'); px(g, fx - nx * s, fy - ny * s, s === lw ? '#7fd05a' : '#4faa3e'); }
        }
      }
    }
  }

  function hibiscus(g, x, y, c) {
    px(g, x - 1, y, c); px(g, x + 1, y, c); px(g, x, y - 1, c); px(g, x, y + 1, c);
    px(g, x - 1, y - 1, c); px(g, x + 1, y + 1, c);
    px(g, x, y, '#ffe680'); px(g, x + 1, y - 1, '#ffd0d8');
  }

  function birdOfParadise(g, x, y) {
    g.fillStyle = '#3f8a2e'; g.fillRect(x, y, 1, 6);
    g.fillStyle = '#2f6a3a'; g.fillRect(x - 3, y, 4, 1);
    px(g, x - 3, y - 1, '#2a4ad0'); px(g, x - 2, y - 1, '#4a7af0');
    px(g, x - 1, y - 2, '#f08a2a'); px(g, x, y - 3, '#ffb03a'); px(g, x - 2, y - 3, '#f08a2a'); px(g, x - 1, y - 4, '#ffd060');
  }

  function bromeliad(g, x, base, rnd) {
    const cols = ['#2a8a4a', '#3fa85a', '#c03a5a'];
    for (let k = 0; k < 7; k++) {
      const a = -Math.PI + 0.3 + k * (Math.PI - 0.6) / 6, len = 3 + Math.floor(rnd() * 3);
      for (let i = 1; i <= len; i++) px(g, x + Math.cos(a) * i, base + Math.sin(a) * i * 0.8, i === len ? '#7fd07a' : cols[k % 2]);
    }
    px(g, x, base - 1, '#e0395a'); px(g, x, base - 2, '#ff6a8a'); px(g, x - 1, base - 1, '#c02a4a'); px(g, x + 1, base - 1, '#c02a4a');
  }

  function mossyRock(g, x, y, r, rnd) {
    g.fillStyle = 'rgba(6,24,10,0.4)'; PG.blockEllipse(g, x + 1, y + 1, r + 1, r * 0.5 + 1);
    for (let yy = -r; yy <= 0; yy++) for (let xx = -r; xx <= r; xx++) {
      if (xx * xx + yy * yy * 2.2 > r * r) continue;
      let c = xx < -r * 0.3 ? '#9aa394' : xx > r * 0.4 ? '#5d685a' : '#7c877a';
      if (yy < -r * 0.45 && PG.hash(x + xx, y + yy) > 0.25) c = PG.hash(xx, yy + x) > 0.5 ? '#5ea83a' : '#7cc44a';
      px(g, x + xx, y + yy, c);
    }
  }

  function vineStatic(g, x, y, len, rnd) {
    for (let i = 0; i < len; i++) {
      const xx = x + Math.round(Math.sin(i * 0.35 + x) * 1.2);
      px(g, xx, y + i, '#24561c');
      if (i % 3 === 1) { px(g, xx + (i % 2 ? 1 : -1), y + i, '#4f9a2a'); }
    }
    if (rnd() < 0.5) hibiscus(g, x, y + len, FLOWERS[Math.floor(rnd() * 3)]);
  }

  // ---------- big set pieces ----------
  function cliffEdges(y) {
    return [104 + Math.round(4 * Math.sin(y * 0.2) + 2 * Math.sin(y * 0.07)), 216 + Math.round(4 * Math.sin(y * 0.17 + 1))];
  }
  const cliffTop = x => 8 + Math.round(3 * Math.sin(x * 0.15) + 2 * Math.sin(x * 0.41));

  function drawCliff(g, rnd) {
    for (let y = 4; y < 76; y++) {
      const [xl, xr] = cliffEdges(y);
      for (let x = xl; x <= xr; x++) {
        if (y < cliffTop(x)) continue;
        const row = Math.floor(y / 5), off = (row % 2) * 4, col = Math.floor((x + off) / 9), k = PG.hash(col, row);
        let c;
        if (y % 5 === 0 || (x + off) % 9 === 0) c = '#2e3a33';
        else if (y % 5 === 1 || (x + off) % 9 === 1) c = '#8e9e8a';
        else c = k < 0.33 ? '#56655a' : k < 0.66 ? '#647366' : '#718073';
        if (x - xl < 3) c = x === xl ? '#1e2a22' : '#3e4c42';
        if (xr - x < 2) c = '#1e2a22';
        // moss on block tops and around the crest
        const mossy = (k > 0.55 && y % 5 <= 2 && y % 5 > 0) || y - cliffTop(x) < 3 + Math.floor(PG.hash(x, 3) * 4);
        if (mossy) c = PG.hash(x, y) > 0.5 ? '#4e9a30' : '#69b83c';
        if (y - cliffTop(x) === 0) c = '#8fd65a';
        px(g, x, y, c);
      }
    }
    // moss drips
    for (let k = 0; k < 40; k++) {
      const x = 106 + Math.floor(rnd() * 110), y = cliffTop(x) + 3 + Math.floor(rnd() * 50), len = 2 + Math.floor(rnd() * 5);
      if (x > FALL.x0 - 2 && x < FALL.x1 + 2) continue;
      for (let i = 0; i < len; i++) px(g, x, y + i, i === len - 1 ? '#3f7a2a' : '#5a9a34');
    }
    for (const fx of [112, 126, 136, 188, 200, 210]) fern(g, fx, cliffTop(fx) + 2 + Math.floor(rnd() * 3), rnd, 0.8);
    for (const [x, y] of [[118, 34], [132, 52], [192, 30], [206, 48], [124, 20], [198, 58]]) fern(g, x, y, rnd, 0.6);
    for (const [x, y] of [[120, 26], [196, 40], [130, 44]]) hibiscus(g, x, y, '#f2689b');
  }

  function drawFall(g) {
    for (let x = FALL.x0; x <= FALL.x1; x++) {
      const k = (x - FALL.x0) / (FALL.x1 - FALL.x0);
      const streak = PG.hash(x, 7) > 0.72;
      for (let y = FALL.y0; y <= FALL.y1; y++) {
        let c;
        if (k < 0.05 || k > 0.95) c = '#2a7f9a';
        else if (k < 0.12 || k > 0.88) c = '#4aaecb';
        else {
          const h = PG.hash(x, Math.floor(y / 6) + x * 3);
          c = h < 0.33 ? '#7fd6ec' : h < 0.66 ? '#a8e6f5' : '#5ec5e0';
          if (streak) c = '#e4f8ff';
        }
        if (y < FALL.y0 + 3) c = y === FALL.y0 ? '#4aaecb' : '#e8fbff';
        px(g, x, y, c);
      }
    }
  }

  function drawLagoon(g, rnd) {
    const { x, y, rx, ry } = LAGOON;
    // mossy boulders around the rim
    for (let a = 0; a < Math.PI * 2; a += 0.21) {
      const bx = x + Math.cos(a) * (rx + 2), by = y + Math.sin(a) * (ry + 2);
      if (Math.sin(a) < -0.6 && Math.abs(Math.cos(a)) < 0.5) continue;
      mossyRock(g, Math.round(bx), Math.round(by + 2), 3 + Math.floor(rnd() * 2), rnd);
    }
    g.fillStyle = '#4fd6c8'; PG.blockEllipse(g, x, y, rx, ry);
    g.fillStyle = '#35bcb8'; PG.blockEllipse(g, x, y + 1, rx - 4, ry - 2);
    g.fillStyle = '#259ea8'; PG.blockEllipse(g, x + 1, y + 2, rx - 14, ry - 4);
    g.fillStyle = '#1a7f94'; PG.blockEllipse(g, x + 2, y + 3, rx - 26, ry - 7);
    // caustic light squiggles
    for (let k = 0; k < 60; k++) {
      const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.9;
      const cx = Math.round(x + Math.cos(a) * rx * r), cy = Math.round(y + Math.sin(a) * ry * r);
      g.fillStyle = 'rgba(190,255,240,0.45)'; g.fillRect(cx, cy, 2, 1);
    }
    // lotus pads
    for (const [dx, dy] of [[-36, 2], [-28, 6], [30, 4], [38, -1], [22, 7]]) {
      const lx = x + dx, ly = y + dy;
      g.fillStyle = '#2f8a3a'; g.fillRect(lx, ly, 5, 2); g.fillRect(lx + 1, ly - 1, 3, 1); g.fillRect(lx + 1, ly + 2, 3, 1);
      g.fillStyle = '#5fc04a'; g.fillRect(lx + 1, ly, 2, 1);
      if (rnd() < 0.7) { px(g, lx + 2, ly - 1, '#f7b6c8'); px(g, lx + 1, ly - 1, '#f29bc0'); px(g, lx + 3, ly - 1, '#f29bc0'); px(g, lx + 2, ly - 2, '#fff0f4'); }
    }
    // white water where the fall lands
    for (let k = 0; k < 90; k++) {
      const fx = FALL.x0 - 4 + rnd() * (FALL.x1 - FALL.x0 + 8), fy = FALL.y1 - 2 + rnd() * 6;
      px(g, fx, fy, rnd() < 0.5 ? '#ffffff' : '#d8f6ff');
    }
  }

  function drawTemple(g, rnd) {
    const tiers = [
      { x0: 16, x1: 98, y0: 76, y1: 95 },
      { x0: 26, x1: 88, y0: 60, y1: 76 },
      { x0: 36, x1: 78, y0: 46, y1: 60 },
    ];
    g.fillStyle = 'rgba(6,24,10,0.45)'; g.fillRect(20, 95, 82, 3); g.fillRect(98, 80, 3, 16);
    for (const t of tiers) {
      for (let y = t.y0; y < t.y1; y++) for (let x = t.x0; x < t.x1; x++) {
        const r = y - t.y0, row = Math.floor(r / 4), off = (row % 2) * 5, col = Math.floor((x + off) / 10);
        let c;
        if (r < 3) c = r === 0 ? '#c4c8a8' : '#a4a88c';
        else if (r % 4 === 3 || (x + off) % 10 === 0) c = '#4a4e3e';
        else { const k = PG.hash(col, row + t.y0); c = k < 0.4 ? '#8a8e74' : k < 0.75 ? '#7a7e66' : '#969a80'; }
        if (x === t.x0) c = '#b4b898';
        if (x >= t.x1 - 2) c = '#5a5e4c';
        // moss: thick on ledges, patchy below
        const m = PG.hash(Math.floor(x / 3), Math.floor(y / 2) + 50);
        if ((r < 3 && m > 0.35) || (r >= 3 && m > 0.82)) c = PG.hash(x, y) > 0.5 ? '#4e9a30' : '#69b83c';
        px(g, x, y, c);
      }
      // moss curtains
      for (let x = t.x0 + 2; x < t.x1 - 2; x++) {
        if (PG.hash(x, t.y0) < 0.75) continue;
        const len = 2 + Math.floor(PG.hash(x, 9) * 6);
        for (let i = 0; i < len; i++) px(g, x, t.y0 + 2 + i, i === len - 1 ? '#3f7a2a' : '#5aa234');
      }
    }
    // central staircase
    for (let y = 46; y < 95; y++) {
      for (let x = 50; x < 66; x++) {
        const s = (y - 46) % 3;
        let c = s === 0 ? '#d4d8b8' : s === 1 ? '#a8ac90' : '#5a5e4c';
        if (x === 50 || x === 65) c = '#4a4e3e';
        if (PG.hash(x, y) > 0.9) c = '#5aa234';
        px(g, x, y, c);
      }
    }
    // shrine on top with a carved face and a roof comb
    const sx0 = 44, sx1 = 72, sy0 = 28, sy1 = 46;
    for (let y = sy0; y < sy1; y++) for (let x = sx0; x < sx1; x++) {
      let c = (y - sy0) % 4 === 3 ? '#4a4e3e' : (x < sx0 + 2 ? '#b4b898' : x > sx1 - 3 ? '#5a5e4c' : '#8a8e74');
      if (PG.hash(Math.floor(x / 3), y + 7) > 0.8) c = '#5aa234';
      px(g, x, y, c);
    }
    g.fillStyle = '#a4a88c'; g.fillRect(sx0 - 2, sy0 - 3, sx1 - sx0 + 4, 3);
    g.fillStyle = '#c4c8a8'; g.fillRect(sx0 - 2, sy0 - 3, sx1 - sx0 + 4, 1);
    for (let k = 0; k < 4; k++) { g.fillStyle = k % 2 ? '#7a7e66' : '#969a80'; g.fillRect(sx0 + 4 + k * 5, sy0 - 9, 3, 6); }
    g.fillStyle = '#5aa234'; g.fillRect(sx0 + 4, sy0 - 9, 3, 1); g.fillRect(sx0 + 14, sy0 - 9, 3, 1);
    // doorway
    g.fillStyle = '#12160f'; g.fillRect(53, 35, 10, 11);
    g.fillStyle = '#1e2418'; g.fillRect(54, 36, 8, 1);
    g.fillStyle = '#6a6e58'; g.fillRect(52, 33, 12, 2);
    // carved glyph eyes on the shrine
    g.fillStyle = '#4a4e3e'; g.fillRect(47, 33, 3, 3); g.fillRect(66, 33, 3, 3);
    px(g, 48, 34, '#2fd8c8'); px(g, 67, 34, '#2fd8c8');
    // hanging vines over the temple
    for (const vx of [20, 31, 41, 74, 84, 94]) vineStatic(g, vx, vx < 40 || vx > 80 ? 77 : 61, 5 + Math.floor(rnd() * 8), rnd);
    // braziers on the lowest tier
    const torches = [];
    for (const bx of [22, 90]) {
      g.fillStyle = '#3a3e30'; g.fillRect(bx, 70, 5, 6);
      g.fillStyle = '#6a6e58'; g.fillRect(bx - 1, 69, 7, 2);
      g.fillStyle = '#2a1a10'; g.fillRect(bx, 68, 5, 1);
      torches.push({ x: bx + 2, y: 66, big: true });
    }
    // bushes of flowers at the base
    for (const [bx, by] of [[14, 94], [100, 94], [40, 95], [76, 95]]) {
      PG.drawCanopy(g, bx, by - 3, 5, rnd, LIME);
      for (let k = 0; k < 4; k++) hibiscus(g, bx - 3 + Math.floor(rnd() * 7), by - 6 + Math.floor(rnd() * 5), FLOWERS[k % 3]);
    }
    return { torches, perch: { x: 58, y: sy0 - 10 } };
  }

  function drawTiki(g, x, y) {
    g.fillStyle = 'rgba(6,24,10,0.4)'; g.fillRect(x, y + 12, 4, 1);
    g.fillStyle = '#5a3a1a'; g.fillRect(x + 1, y + 3, 1, 9);
    g.fillStyle = '#8a6a3a'; g.fillRect(x + 1, y + 3, 1, 2);
    g.fillStyle = '#c99a5b'; g.fillRect(x, y, 3, 3);
    g.fillStyle = '#8a5a2c'; g.fillRect(x, y + 1, 3, 1); px(g, x + 1, y + 2, '#8a5a2c');
    return { x: x + 1, y: y - 1 };
  }

  function drawTerrace(g, x, y, w, rnd) {
    const D = G.BED_D, F = G.BED_F;
    g.fillStyle = 'rgba(6,24,10,0.45)';
    g.fillRect(x + 2, y + D + F, w - 1, 2); g.fillRect(x + w, y + 3, 2, D + F - 1);
    for (let yy = y + D; yy < y + D + F; yy++) {
      const row = yy - y - D;
      for (let xx = x; xx < x + w; xx++) {
        const off = (row >> 1) % 2 ? 3 : 0;
        let c = (xx - x + off) % 7 === 0 || row === 2 ? '#3e4a3a' : ((xx - x + off) % 14 < 7 ? '#8a9682' : '#7a8672');
        if (row === F - 1) c = '#34402f';
        if (PG.hash(xx >> 1, yy) > 0.78) c = '#4f8a2e';
        px(g, xx, yy, c);
      }
    }
    g.fillStyle = '#94a28a'; g.fillRect(x, y, w, D);
    g.fillStyle = '#b4c2a6'; g.fillRect(x, y, w, 1); g.fillRect(x, y, 1, D);
    g.fillStyle = '#6d7a66'; g.fillRect(x + w - 1, y, 1, D);
    for (let xx = x + 6; xx < x + w - 2; xx += 7) { px(g, xx, y + 1, '#6d7a66'); px(g, xx, y + D - 2, '#6d7a66'); }
    // moss creeping over the stone border
    for (let xx = x; xx < x + w; xx++) for (let yy = y; yy < y + D; yy++) {
      const inner = xx > x + 2 && xx < x + w - 3 && yy > y + 2 && yy < y + D - 3;
      if (inner) continue;
      const m = PG.hash(Math.floor(xx / 4), Math.floor(yy / 3) + 11);
      if (m > 0.55) px(g, xx, yy, PG.hash(xx, yy) > 0.45 ? '#5ea83a' : '#7cc44a');
    }
    // dark, rich soil
    g.fillStyle = '#3a2616'; g.fillRect(x + 3, y + 3, w - 6, D - 6);
    g.fillStyle = '#24160c'; g.fillRect(x + 3, y + 3, w - 6, 1); g.fillRect(x + 3, y + 3, 1, D - 6);
    for (let k = 0; k < w / 3; k++) {
      px(g, x + 4 + Math.floor(rnd() * (w - 8)), y + 4 + Math.floor(rnd() * (D - 8)), rnd() < 0.5 ? '#4f3420' : '#2f6a2a');
    }
    // ferns and flowering ivy spilling over the front wall
    for (let xx = x + 2; xx < x + w - 2; xx++) {
      if (rnd() < 0.62) continue;
      const len = 2 + Math.floor(rnd() * 5);
      for (let k = 0; k < len; k++) {
        const vx = xx + (k % 3 === 2 ? 1 : 0);
        px(g, vx, y + D - 1 + k, k % 2 ? '#2f7a2a' : '#5fb042');
        if (k % 2 === 0 && k > 0) px(g, vx + 1, y + D - 1 + k, '#8fd65a');
      }
      if (rnd() < 0.35) px(g, xx, y + D - 1 + len, FLOWERS[Math.floor(rnd() * FLOWERS.length)]);
    }
  }

  function drawSpring(g, cx, cy, rnd) {
    const rx = 30, ry = 9;
    for (let a = 0; a < Math.PI * 2; a += 0.26) {
      mossyRock(g, Math.round(cx + Math.cos(a) * (rx + 2)), Math.round(cy + Math.sin(a) * (ry + 2) + 2), 3 + Math.floor(rnd() * 2), rnd);
    }
    g.fillStyle = '#5fe0d0'; PG.blockEllipse(g, cx, cy, rx, ry);
    g.fillStyle = '#3cc6c0'; PG.blockEllipse(g, cx, cy + 1, rx - 4, ry - 2);
    g.fillStyle = '#28a6b0'; PG.blockEllipse(g, cx + 1, cy + 2, rx - 12, ry - 4);
    g.fillStyle = '#1c86a0'; PG.blockEllipse(g, cx + 1, cy + 2, rx - 20, ry - 6);
    // giant round lily pads
    for (const [dx, dy, r] of [[-17, 0, 5], [15, 2, 4], [2, -4, 3], [-6, 4, 3]]) {
      g.fillStyle = '#2f8a3a'; PG.blockEllipse(g, cx + dx, cy + dy, r, Math.max(1, Math.round(r * 0.45)));
      g.fillStyle = '#58b848'; PG.blockEllipse(g, cx + dx - 1, cy + dy, r - 1, Math.max(1, Math.round(r * 0.45) - 1));
      g.fillStyle = '#8a3a4a'; g.fillRect(cx + dx - r, cy + dy, r * 2 + 1, 1);
      g.fillStyle = '#58b848'; g.fillRect(cx + dx - r + 1, cy + dy, r * 2 - 1, 1);
      g.fillStyle = '#1c86a0'; g.fillRect(cx + dx, cy + dy, 1, 1);
    }
    hibiscus(g, cx - 16, cy - 2, '#f7b6c8'); hibiscus(g, cx + 15, cy, '#fff0f4');
    return { x: cx, y: cy, rx, ry };
  }

  function glowShroom(g, x, y) {
    g.fillStyle = '#d8e8e0'; g.fillRect(x + 1, y + 1, 1, 2);
    g.fillStyle = '#2fd8c8'; g.fillRect(x, y, 3, 1);
    g.fillStyle = '#1a9a9a'; g.fillRect(x, y + 1, 1, 1); g.fillRect(x + 2, y + 1, 1, 1);
    px(g, x + 1, y, '#bafff6');
  }

  function jungleFloor(g, W, H, mask, rnd, blocked) {
    const free = (x, y, w, h) => PG.freeRect(mask, W, H, x, y, w, h, blocked);
    for (let k = 0; k < W * H / 45; k++) {
      const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
      if (!free(x, y - 1, 3, 2)) continue;
      const c = rnd() < 0.5 ? '#4faa3e' : '#3a8a34';
      px(g, x, y, c); px(g, x + 2, y, c); px(g, x + 1, y - 1, '#7fd05a'); px(g, x + 1, y, '#1e5a26');
    }
    for (let k = 0; k < W * H / 180; k++) {
      const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
      if (!free(x - 1, y, 3, 2)) continue;
      px(g, x, y, ['#b5652a', '#d08a2a', '#8a9a2a', '#6a8a2a'][Math.floor(rnd() * 4)]); px(g, x + 1, y, '#5a3a1a');
    }
    // flowering shrubs
    for (let k = 0; k < W * H / 450; k++) {
      const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H), r = 4 + Math.floor(rnd() * 3);
      if (!free(x - r - 1, y - r - 1, 2 * r + 3, 2 * r + 3)) continue;
      g.fillStyle = 'rgba(0,24,10,0.35)'; PG.blockEllipse(g, x + 1, y + r * 0.7, r + 1, r * 0.4);
      PG.drawCanopy(g, x, y, r, rnd, [LIME, JUNGLE, TEAL][Math.floor(rnd() * 3)]);
      if (rnd() < 0.7) { const fc = FLOWERS[Math.floor(rnd() * FLOWERS.length)]; for (let q = 0; q < 4; q++) hibiscus(g, x - r + 1 + Math.floor(rnd() * (2 * r - 1)), y - r + 2 + Math.floor(rnd() * r), fc); }
      blocked.push({ x0: x - r - 1, x1: x + r + 2, y0: y - r - 1, y1: y + r + 2 });
    }
    for (let k = 0; k < W * H / 300; k++) {
      const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
      if (!free(x - 8, y - 8, 17, 10)) continue;
      fern(g, x, y, rnd, 0.8);
    }
    for (let k = 0; k < W * H / 900; k++) {
      const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
      if (!free(x - 5, y - 5, 11, 7)) continue;
      bromeliad(g, x, y, rnd);
    }
    for (let k = 0; k < W * H / 1400; k++) {
      const x = Math.floor(rnd() * W), y = Math.floor(rnd() * H);
      if (!free(x - 4, y - 4, 9, 6)) continue;
      mossyRock(g, x, y, 3, rnd);
    }
  }

  // ---------- build the static layers ----------
  function buildStatic(W, H, rows, entries) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const rnd = PG.rng(5151 + rows);
    const rowsEnd = G.rowTop(rows);
    const springY = rowsEnd + 32;
    // The core scene is G.BASE wide and sits in the middle; any extra width becomes more jungle.
    const OX = Math.floor((W - G.BASE) / 2), CW = G.BASE;

    const paths = [
      { x0: OX + G.PATH_X - 9, x1: OX + G.PATH_X + 9, y0: LAGOON.y + LAGOON.ry - 2, y1: springY, round: 2 },
    ];
    const mask = PG.paintTerrain(g, W, H, { dirt: paths, grass: GRASS, grassLip: '#1a4a22', pathStyle: 'earth' });

    const blocked = [
      { x0: 0, x1: W, y0: 0, y1: 98 },
      { x0: OX + G.PATH_X - 50, x1: OX + G.PATH_X + 50, y0: springY - 24, y1: springY + 18 },
    ];
    for (let r = 0; r < rows; r++) {
      blocked.push({ x0: OX + G.LEFT - 2, x1: OX + G.LEFT + G.BED_W + 3, y0: G.rowTop(r) - 1, y1: G.bedTop(r) + G.BED_D + G.BED_F + 3 });
      blocked.push({ x0: OX + G.RIGHT - 2, x1: OX + G.RIGHT + G.BED_W + 3, y0: G.rowTop(r) - 1, y1: G.bedTop(r) + G.BED_D + G.BED_F + 3 });
    }
    // dappled shade from the canopy overhead
    for (let k = 0; k < W * H / 700; k++) {
      g.fillStyle = 'rgba(0,28,12,' + (0.1 + rnd() * 0.12).toFixed(3) + ')';
      PG.blockEllipse(g, Math.floor(rnd() * W), Math.floor(rnd() * H), 8 + rnd() * 16, 4 + rnd() * 7);
    }
    for (let k = 0; k < W * H / 2500; k++) {
      g.fillStyle = 'rgba(220,255,150,0.08)';
      PG.blockEllipse(g, Math.floor(rnd() * W), Math.floor(rnd() * H), 4 + rnd() * 6, 2 + rnd() * 3);
    }
    jungleFloor(g, W, H, mask, rnd, blocked);

    // the deep canopy wall along the top
    for (let x = -10; x <= W + 10; x += 16 + Math.floor(rnd() * 6)) PG.drawCanopy(g, x, -2 + Math.floor(rnd() * 5), 13 + Math.floor(rnd() * 5), rnd, DEEP);
    for (let x = -4; x <= W + 10; x += 20 + Math.floor(rnd() * 8)) {
      if (x > OX + 100 && x < OX + 220) continue;
      PG.drawCanopy(g, x, 16 + Math.floor(rnd() * 6), 12 + Math.floor(rnd() * 4), rnd, [JUNGLE, TEAL][Math.floor(rnd() * 2)]);
    }
    // background leaves poking out of the canopy
    for (let k = 0; k < 10; k++) {
      const x = Math.floor(rnd() * W), a = Math.PI / 2 + (rnd() - 0.5) * 1.6;
      leaf(g, x, 12 + Math.floor(rnd() * 8), a, 10 + rnd() * 6, 3.5, BACKLEAF, { slits: rnd() < 0.5, droop: 0.3 });
    }

    const fixtures = { torches: [], glow: [], vines: [], perches: [] };
    g.save();
    g.translate(OX, 0);
    drawCliff(g, rnd);
    drawFall(g);
    drawLagoon(g, rnd);
    const temple = drawTemple(g, rnd);
    fixtures.torches.push(...temple.torches);
    fixtures.perches.push({ x: temple.perch.x, y: temple.perch.y, kind: 'parrot' });
    fixtures.perches.push({ x: 108, y: cliffTop(108) - 1, kind: 'toucan' });

    // the right side: palms, bananas and birds of paradise
    PG.drawTree(g, 300, 22, 16, rnd, 'shadow');
    PG.drawTree(g, 300, 22, 16, rnd, 'body', TEAL);
    const p1 = palm(g, 232, 94, 50, 0.35, rnd);
    banana(g, 266, 96, rnd, 1.1);
    const p2 = palm(g, 298, 92, 58, -0.45, rnd);
    fixtures.perches.push({ x: p2.x - 1, y: p2.y - 1, kind: 'parrot2' });
    monstera(g, 224, 98, rnd, 0.9);
    monstera(g, 314, 98, rnd, 0.9);
    for (const [bx, by] of [[246, 90], [252, 93], [282, 92], [288, 95]]) birdOfParadise(g, bx, by);
    void p1;

    // path: stepping stones and tiki torches
    for (let y = LAGOON.y + LAGOON.ry + 6, k = 0; y < springY - 12; y += 9, k++) {
      const sx = G.PATH_X + (k % 2 ? 3 : -3);
      g.fillStyle = 'rgba(6,24,10,0.4)'; PG.blockEllipse(g, sx + 1, y + 1, 4, 2);
      g.fillStyle = '#7a8672'; PG.blockEllipse(g, sx, y, 4, 2);
      g.fillStyle = '#a8b49c'; PG.blockEllipse(g, sx - 1, y - 1, 2, 1);
      if (k % 3 === 0) px(g, sx + 2, y - 1, '#5ea83a');
    }
    for (let r = 0; r < rows; r++) {
      const bt = G.bedTop(r);
      fixtures.torches.push(drawTiki(g, G.PATH_X - 13, bt + 1));
      fixtures.torches.push(drawTiki(g, G.PATH_X + 10, bt + 1));
    }

    // terraces with their companion minis
    for (let r = 0; r < rows; r++) for (const bx of [G.LEFT, G.RIGHT]) drawTerrace(g, bx, G.bedTop(r), G.BED_W, rnd);
    for (let i = 0; i < rows * G.perRow; i++) {
      const s = G.slot(i), e = entries[i];
      const bx = s.side ? G.RIGHT : G.LEFT, bt = G.bedTop(s.row);
      const mx = [bx + 5 + s.j * 22, bx + 16 + s.j * 22];
      if (!e) { for (const x of mx) PG.drawMiniImg(g, 'tuft2', PG.TUFT[2], x + 1, bt + 15); continue; }
      const mini = PG.MINI[PG.SPECIES[e.species % PG.SPECIES.length].id];
      g.fillStyle = 'rgba(20,8,0,0.4)'; g.fillRect(s.x + 3, s.base - 1, 11, 2);
      for (const x of mx) PG.drawMiniImg(g, mini.join('/'), mini, x, bt + 15);
    }

    // the glowing spring at the bottom
    fixtures.spring = drawSpring(g, G.PATH_X, springY, rnd);
    for (const [gx, gy] of [[G.PATH_X - 40, springY + 6], [G.PATH_X - 34, springY + 10], [G.PATH_X + 36, springY + 4],
      [G.PATH_X + 40, springY + 9], [G.PATH_X - 24, springY + 14], [G.PATH_X + 26, springY + 15], [G.PATH_X - 46, springY - 4]]) {
      glowShroom(g, gx, gy); fixtures.glow.push({ x: gx + 1, y: gy });
    }
    banana(g, G.PATH_X - 64, springY + 8, rnd, 0.9);
    banana(g, G.PATH_X + 66, springY + 10, rnd, 0.9);
    monstera(g, G.PATH_X - 86, springY + 14, rnd, 0.8);
    monstera(g, G.PATH_X + 88, springY + 12, rnd, 0.8);
    fern(g, G.PATH_X - 50, springY + 16, rnd, 1);
    fern(g, G.PATH_X + 52, springY + 18, rnd, 1);

    // jungle trees and palms down both sides and along the bottom
    const trees = [];
    for (let y = 104; y < H - 10; y += 20 + Math.floor(rnd() * 6)) {
      trees.push({ x: 2 + Math.floor(rnd() * 5), y, r: 12 + Math.floor(rnd() * 4) });
      trees.push({ x: CW - 2 - Math.floor(rnd() * 5), y: y + 10, r: 12 + Math.floor(rnd() * 4) });
    }
    for (let x = -4; x <= CW + 6; x += 20 + Math.floor(rnd() * 8)) {
      if (Math.abs(x - G.PATH_X) < 46) continue;
      trees.push({ x, y: H - 1 + Math.floor(rnd() * 5), r: 12 + Math.floor(rnd() * 5) });
    }
    const pals = [JUNGLE, TEAL, LIME];
    trees.forEach((t, k) => { t.pal = pals[Math.floor(PG.hash(k, 77) * 3)]; });
    const sorted = trees.sort((a, b) => a.y - b.y);
    for (const t of sorted) PG.drawTree(g, t.x, t.y, t.r, rnd, 'shadow');
    for (const t of sorted) {
      PG.drawTree(g, t.x, t.y, t.r, rnd, 'body', t.pal);
      // aerial roots and flowering lianas under the crown
      for (let k = 0; k < 2; k++) {
        const vx = Math.round(t.x + (rnd() - 0.5) * t.r * 1.2);
        if (vx > 22 && vx < CW - 22) continue;
        vineStatic(g, vx, Math.round(t.y + t.r * 0.5), 6 + Math.floor(rnd() * 8), rnd);
      }
    }
    for (let r = 0; r < rows; r++) {
      const y = G.bedTop(r) + 22;
      if (r % 2 === 0) palm(g, 6, y, 34, 0.25, rnd, true); else palm(g, CW - 8, y, 34, -0.25, rnd, true);
    }
    g.restore();

    // extra jungle filling the space on both sides of the core scene
    for (const [z0, z1] of [[0, OX], [OX + CW, W]]) {
      if (z1 - z0 < 6) continue;
      const items = [];
      for (let y = 30; y < H + 6; y += 20 + Math.floor(rnd() * 6)) {
        for (let x = z0 + 6 + Math.floor(rnd() * 8); x < z1 - 2; x += 22 + Math.floor(rnd() * 8)) {
          const k = rnd();
          items.push({ x: x + Math.floor((rnd() - 0.5) * 8), y: y + Math.floor((rnd() - 0.5) * 6), kind: k < 0.55 ? 'tree' : k < 0.68 ? 'palm' : k < 0.84 ? 'banana' : 'monstera', r: 11 + Math.floor(rnd() * 6), pal: [JUNGLE, TEAL, LIME][Math.floor(rnd() * 3)] });
        }
      }
      items.sort((a, b) => a.y - b.y);
      for (const it of items) if (it.kind === 'tree') PG.drawTree(g, it.x, it.y, it.r, rnd, 'shadow');
      for (const it of items) {
        if (it.kind === 'tree') {
          PG.drawTree(g, it.x, it.y, it.r, rnd, 'body', it.pal);
          if (rnd() < 0.5) vineStatic(g, Math.round(it.x + (rnd() - 0.5) * it.r), Math.round(it.y + it.r * 0.5), 6 + Math.floor(rnd() * 8), rnd);
          if (rnd() < 0.4) for (let q = 0; q < 3; q++) hibiscus(g, it.x - it.r + 3 + Math.floor(rnd() * (2 * it.r - 6)), it.y - it.r * 0.5 + Math.floor(rnd() * it.r), FLOWERS[Math.floor(rnd() * FLOWERS.length)]);
        } else if (it.kind === 'palm') palm(g, it.x, it.y + 14, 30 + Math.floor(rnd() * 20), (rnd() - 0.5) * 0.8, rnd);
        else if (it.kind === 'banana') banana(g, it.x, it.y + 8, rnd, 0.9 + rnd() * 0.3);
        else monstera(g, it.x, it.y + 8, rnd, 0.8 + rnd() * 0.3);
      }
    }

    // hanging vines that sway (drawn live)
    for (let x = 4; x < W; x += 9 + Math.floor(rnd() * 12)) {
      if (x > OX + FALL.x0 - 6 && x < OX + FALL.x1 + 6) continue;
      fixtures.vines.push({ x, y: 4 + Math.floor(rnd() * 10), len: 10 + Math.floor(rnd() * (x < OX + 100 || x > OX + 220 ? 26 : 12)), ph: rnd() * 6, flower: rnd() < 0.5 ? FLOWERS[Math.floor(rnd() * 3)] : null });
    }

    // who walks the grove: a gardener on her rounds, an explorer, a kid with a butterfly net, and a capybara
    const lane = rowsEnd + 10, gr = [{ x: G.PATH_X, y: 98, wait: 2, act: 'look' }];
    for (let r = 0; r < rows; r++) {
      const y = G.bedTop(r) + 25;
      gr.push({ x: G.PATH_X - 6, y, wait: 3, act: 'water', face: -1 });
      gr.push({ x: G.PATH_X + 6, y: y + 1, wait: 3, act: 'water', face: 1 });
    }
    gr.push({ x: G.PATH_X, y: springY - 14, wait: 3, act: 'rest' });
    fixtures.folk = [
      { kind: 'gardener', route: gr, speed: 12 },
      { kind: 'explorer', speed: 10, offset: 5, route: [
        { x: 36, y: lane }, { x: 96, y: lane + 2, wait: 3, act: 'look' }, { x: 120, y: springY + 18 }, { x: 200, y: springY + 18 },
        { x: 226, y: lane + 2, wait: 3, act: 'look' }, { x: 288, y: lane }, { x: 226, y: lane + 4 }, { x: 96, y: lane + 4 }] },
      { kind: 'kid', speed: 16, offset: 2, route: [
        { x: 108, y: 97 }, { x: 140, y: 98, wait: 2, act: 'swish' }, { x: 214, y: 98 }, { x: 240, y: 99, wait: 3, act: 'swish' },
        { x: 290, y: 98 }, { x: 214, y: 99 }, { x: 180, y: 98, wait: 2, act: 'look' }] },
      { kind: 'capybara', speed: 4, route: [
        { x: G.PATH_X - 44, y: springY + 22, wait: 5 }, { x: G.PATH_X + 40, y: springY + 23, wait: 6 }] },
    ];

    // soft green light over everything
    g.fillStyle = 'rgba(160,255,170,0.035)'; g.fillRect(0, 0, W, H);
    return { canvas: c, fixtures, ox: OX };
  }

  // Large dark leaves in the corners, in front of everything.
  function buildFront(W, H) {
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const rnd = PG.rng(99);
    leaf(g, -6, H - 4, -0.75, 30, 8, FG, { holes: true, droop: 0.25 });
    leaf(g, -4, H - 2, -0.25, 24, 6, FG, { slits: true, droop: 0.3 });
    leaf(g, W + 6, H - 6, Math.PI + 0.7, 30, 8, FG, { slits: true, droop: 0.25 });
    leaf(g, W + 4, H - 1, Math.PI + 0.2, 22, 6, FG, { holes: true, droop: 0.3 });
    for (let y = 130; y < H - 40; y += 70 + Math.floor(rnd() * 30)) {
      leaf(g, -3, y, -0.1 + rnd() * 0.2, 16, 4.5, FG, { holes: rnd() < 0.5, slits: rnd() < 0.5, droop: 0.4 });
      leaf(g, W + 3, y + 30, Math.PI + 0.1 - rnd() * 0.2, 16, 4.5, FG, { holes: rnd() < 0.5, slits: rnd() < 0.5, droop: 0.4 });
    }
    leaf(g, -4, -2, 0.55, 22, 6, FG, { slits: true, droop: 0.2 });
    leaf(g, W + 4, -3, Math.PI - 0.5, 24, 6, FG, { holes: true, droop: 0.2 });
    return c;
  }

  function buildRays(W, H) {
    const c = document.createElement('canvas');
    c.width = W + 80; c.height = H;
    const g = c.getContext('2d');
    const bands = [];
    for (let x = 30, k = 0; x < W; x += 50 + ((k * 37) % 40), k++) bands.push({ x, w: [18, 10, 26, 14, 9][k % 5] });
    for (const b of bands) {
      for (let y = 0; y < H; y++) {
        const x0 = Math.round(b.x - y * 0.4 + 60);
        const fade = Math.max(0, 1 - y / (H * 0.85));
        g.fillStyle = 'rgba(230,255,180,' + (0.1 * fade).toFixed(3) + ')';
        g.fillRect(x0, y, b.w, 1);
        g.fillStyle = 'rgba(230,255,180,' + (0.05 * fade).toFixed(3) + ')';
        if (y % 2 === 0) { g.fillRect(x0 - 2, y, 2, 1); g.fillRect(x0 + b.w, y, 2, 1); }
      }
    }
    return c;
  }

  // ---------- animated creatures ----------
  function macaw(g, x, y, dir, flap, blue) {
    const body = blue ? '#2a6ae0' : '#e0302a', wing = blue ? '#f7d046' : '#2a6ae0', wing2 = blue ? '#2a9a5a' : '#f7d046';
    g.fillStyle = body; g.fillRect(x - 2, y, 5, 2);
    px(g, x + 3 * dir, y - 1, body); px(g, x + 2 * dir, y - 1, body);
    px(g, x + 4 * dir, y - 1, '#f4f4f0'); px(g, x + 4 * dir, y, '#1b1b2a');
    // tail streaming behind
    for (let k = 1; k <= 5; k++) px(g, x - (2 + k) * dir, y + 1 + (k > 3 ? 1 : 0), k > 3 ? '#2a6ae0' : body);
    if (flap) { g.fillStyle = wing; g.fillRect(x - 1, y - 3, 3, 3); px(g, x, y - 4, wing2); }
    else { g.fillStyle = wing; g.fillRect(x - 1, y + 2, 3, 2); px(g, x, y + 4, wing2); }
  }

  function perchedParrot(g, x, y, t, blue) {
    const body = blue ? '#2a6ae0' : '#e0302a';
    g.fillStyle = body; g.fillRect(x, y - 5, 3, 5);
    g.fillStyle = blue ? '#f7d046' : '#2a6ae0'; g.fillRect(x + 1, y - 3, 2, 3);
    const turn = Math.floor(t * 0.7) % 4 === 0 ? -1 : 1;
    px(g, x + (turn > 0 ? 3 : -1), y - 5, '#f4f4f0');
    px(g, x + (turn > 0 ? 2 : 0), y - 5, '#1b1b2a');
    g.fillStyle = body; g.fillRect(x + 1, y, 1, 4); px(g, x + 1, y + 4, '#2a6ae0');
    px(g, x, y, '#5a3a1a'); px(g, x + 2, y, '#5a3a1a');
  }

  function toucan(g, x, y, t) {
    g.fillStyle = '#1b1b22'; g.fillRect(x, y - 6, 4, 6);
    g.fillStyle = '#f4f0d8'; g.fillRect(x + 2, y - 6, 2, 3);
    px(g, x + 2, y - 5, '#1b1b22');
    const bob = Math.floor(t * 0.9) % 5 === 0 ? 1 : 0;
    g.fillStyle = '#f08a2a'; g.fillRect(x + 4, y - 6 + bob, 4, 2);
    px(g, x + 7, y - 5 + bob, '#e0302a'); px(g, x + 4, y - 6 + bob, '#7ad04a');
    g.fillStyle = '#1b1b22'; g.fillRect(x - 1, y - 1, 2, 3);
    px(g, x + 1, y, '#e0302a');
  }

  function hummingbird(g, x, y, t, dir) {
    px(g, x, y, '#2fae6a'); px(g, x + dir, y, '#3fd08a'); px(g, x - dir, y + 1, '#1a6a4a');
    px(g, x + 2 * dir, y, '#1b1b22'); px(g, x + 3 * dir, y + 1, '#1b1b22');
    px(g, x + dir, y + 1, '#e0302a');
    if (Math.floor(t * 30) % 2) { g.fillStyle = 'rgba(230,250,255,0.75)'; g.fillRect(x - 1, y - 2, 3, 1); }
    else { g.fillStyle = 'rgba(230,250,255,0.5)'; g.fillRect(x - 1, y + 2, 3, 1); }
  }

  function morpho(g, x, y, open) {
    px(g, x, y, '#1b1b2a');
    if (open) {
      g.fillStyle = '#2a8af0'; g.fillRect(x - 2, y - 1, 2, 2); g.fillRect(x + 1, y - 1, 2, 2);
      px(g, x - 2, y - 1, '#8ad4ff'); px(g, x + 2, y - 1, '#8ad4ff');
      px(g, x - 1, y + 1, '#1a4aa0'); px(g, x + 1, y + 1, '#1a4aa0');
    } else { px(g, x, y - 1, '#2a8af0'); px(g, x, y - 2, '#1a4aa0'); }
  }

  function flame(ctx, x, y, t, big) {
    const f = Math.floor(t * 9 + x) % 3;
    ctx.fillStyle = '#e0302a'; ctx.fillRect(x - 1, y, 3, 2);
    ctx.fillStyle = '#f08a2a'; ctx.fillRect(x - (big ? 1 : 0), y - 1, big ? 3 : 1, 2);
    ctx.fillStyle = '#ffe066'; ctx.fillRect(x, y - 1 - f % 2, 1, 2);
    if (big) { ctx.fillStyle = '#f08a2a'; ctx.fillRect(x - 1 + f % 3, y - 3, 1, 2); }
  }

  // ---------- live view ----------
  PG.Grove = function (canvas, opts) {
    const ctx = canvas.getContext('2d');
    let entries = [], world = null, rays = null, front = null, hover = -1;
    const onHover = opts && opts.onHover;

    // Whole-number pixel scale (up to 3x), with the world as wide as the box so the jungle fills it.
    function size() {
      const avail = Math.max(200, canvas.parentElement.clientWidth - 12);
      const s = Math.min(3, Math.floor(avail / G.BASE));
      return s < 1 ? { s: avail / G.BASE, W: G.BASE } : { s, W: Math.floor(avail / s) };
    }

    function rebuild() {
      const rows = G.rows(entries.length);
      const W = size().W, H = G.height(rows);
      canvas.width = W; canvas.height = H;
      world = Object.assign({ rows, W, H }, buildStatic(W, H, rows, entries));
      rays = buildRays(W, H);
      front = buildFront(W, H);
      fit();
      if (opts && opts.onLayout) opts.onLayout(world);
    }

    function fit() {
      const s = size().s;
      canvas.style.width = Math.floor(canvas.width * s) + 'px';
      canvas.style.height = Math.floor(canvas.height * s) + 'px';
      world && (world.scale = s);
    }
    let resizeTimer = null;
    window.addEventListener('resize', () => {
      if (!world) return;
      fit();
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(() => { if (size().W !== world.W) rebuild(); else if (opts && opts.onLayout) opts.onLayout(world); }, 200);
    });

    function frame(ms) {
      const t = ms / 1000, hour = new Date().getHours();
      const night = hour >= 20 || hour < 6;
      const W = world.W, H = world.H, f = world.fixtures;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(world.canvas, 0, 0);
      const OX = world.ox;
      ctx.save();
      ctx.translate(OX, 0);

      // the waterfall pours
      for (let k = 0; k < 46; k++) {
        const x = FALL.x0 + 2 + ((k * 7) % (FALL.x1 - FALL.x0 - 3));
        const y = FALL.y0 + 3 + ((t * (38 + (k % 5) * 6) + k * 13) % (FALL.y1 - FALL.y0 - 4));
        ctx.fillStyle = k % 3 ? '#ffffff' : '#c8f2ff';
        ctx.fillRect(x, Math.round(y), 1, 3 + (k % 3));
      }
      for (let k = 0; k < 24; k++) {
        const p = (t * 1.1 + k / 24) % 1;
        const x = FALL.x0 - 3 + PG.hash(k, 1) * (FALL.x1 - FALL.x0 + 6) + (PG.hash(k, 2) - 0.5) * p * 10;
        const y = FALL.y1 - Math.sin(p * Math.PI) * (3 + PG.hash(k, 3) * 5);
        ctx.fillStyle = 'rgba(255,255,255,' + (0.9 * (1 - p)).toFixed(2) + ')';
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
      // ripples spreading over the lagoon
      for (let k = 0; k < 2; k++) {
        const p = (t * 0.35 + k * 0.5) % 1, rr = 14 + p * 32;
        ctx.fillStyle = 'rgba(220,255,250,' + (0.55 * (1 - p)).toFixed(2) + ')';
        for (let a = 0; a < Math.PI; a += 0.12) ctx.fillRect(Math.round(LAGOON.x + Math.cos(a) * rr), Math.round(FALL.y1 + 2 + Math.sin(a) * rr * 0.26), 1, 1);
      }
      for (let k = 0; k < 8; k++) {
        if (Math.floor(t * 1.5 + k * 1.3) % 3 === 0) continue;
        const sp = k < 5 ? LAGOON : f.spring;
        const x = sp.x - sp.rx * 0.6 + PG.hash(k, 11) * sp.rx * 1.2, y = sp.y - 2 + PG.hash(k, 12) * 6;
        ctx.fillStyle = '#e8fffb'; ctx.fillRect(Math.round(x), Math.round(y), 2, 1);
      }

      ctx.restore();
      // swaying vines
      for (const v of f.vines) {
        for (let i = 0; i < v.len; i++) {
          const sway = Math.sin(t * 0.9 + v.ph + i * 0.09) * Math.pow(i / v.len, 1.3) * 2.6;
          const x = Math.round(v.x + sway), y = v.y + i;
          ctx.fillStyle = '#24561c'; ctx.fillRect(x, y, 1, 1);
          if (i % 3 === 1) { ctx.fillStyle = i % 2 ? '#4f9a2a' : '#6cbf3a'; ctx.fillRect(x + (i % 6 < 3 ? 1 : -1), y, 1, 1); }
          if (i === v.len - 1 && v.flower) hibiscus(ctx, x, y + 1, v.flower);
        }
      }

      ctx.save();
      ctx.translate(OX, 0);
      // the harvested plants
      for (let i = 0; i < entries.length; i++) {
        const s = G.slot(i), e = entries[i];
        const sway = Math.floor(t * 0.9 + i * 0.37) % 2;
        PG.drawPlant(ctx, e.species % PG.SPECIES.length, 4, s.x, s.base, sway, i === hover ? 'gold' : 'dark');
      }
      for (let k = 0; k < Math.min(8, entries.length); k++) {
        const i = Math.floor(PG.hash(k, Math.floor(t * 0.7)) * entries.length);
        const s = G.slot(i), ph = (t * 0.7 * 3 + k) % 3;
        if (ph > 1) continue;
        const x = s.x + 3 + Math.floor(PG.hash(k, 3) * 10), y = s.base - 18 + Math.floor(PG.hash(k, 4) * 8);
        ctx.fillStyle = '#fff7b0'; ctx.fillRect(x, y, 1, 1);
        if (ph < 0.5) { ctx.fillRect(x - 1, y, 3, 1); ctx.fillRect(x, y - 1, 1, 3); }
      }

      // perched birds
      for (const p of f.perches) {
        if (p.kind === 'toucan') toucan(ctx, p.x, p.y, t);
        else perchedParrot(ctx, p.x, p.y, t + (p.kind === 'parrot2' ? 1.3 : 0), p.kind === 'parrot2');
      }

      PG.drawFolk(ctx, f.folk, t);
      // hummingbirds visiting the harvest
      if (!night && entries.length) {
        for (let k = 0; k < 2; k++) {
          const hop = Math.floor(t / 4 + k * 2.1);
          const s = G.slot(Math.floor(PG.hash(hop, k + 40) * entries.length));
          const dir = PG.hash(hop, k) > 0.5 ? 1 : -1;
          hummingbird(ctx, Math.round(s.x + 8 - dir * 8 + Math.sin(t * 5 + k) * 1.5), Math.round(s.base - 20 + Math.cos(t * 4 + k) * 2), t, dir);
        }
      }
      ctx.restore();

      if (!night) {
        // blue morphos
        for (let k = 0; k < Math.round(5 * W / G.BASE); k++) {
          const x = Math.round(((k * 67 + t * (6 + k * 2)) % (W - 30)) + 15);
          const y = Math.round(PG.hash(k, 21) * (H - 80) + 40 + Math.sin(t * 1.8 + k) * 7);
          morpho(ctx, x, y, Math.floor(t * 6 + k) % 2 === 0);
        }
        // macaws crossing the clearing
        for (let k = 0; k < 2; k++) {
          const span = W + 120, dir = k ? -1 : 1;
          const p = ((t * 24 + k * 230) % span) - 60;
          const x = dir > 0 ? p : W - p, y = 36 + k * 22 + Math.sin(t * 1.6 + k) * 5;
          macaw(ctx, Math.round(x), Math.round(y), dir, Math.floor(t * 6 + k) % 2 === 0, k === 1);
        }
        ctx.globalAlpha = 0.85 + 0.15 * Math.sin(t * 0.4);
        ctx.drawImage(rays, Math.round(-60 + Math.sin(t * 0.08) * 8), 0);
        ctx.globalAlpha = 1;
      }

      // mist drifting off the water
      ctx.save();
      ctx.translate(OX, 0);
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = 'rgba(235,252,255,' + (night ? 0.05 : 0.09) + ')';
        PG.blockEllipse(ctx, Math.round(LAGOON.x + Math.sin(t * 0.25 + k * 1.7) * 34), FALL.y1 - 2 + k * 4, 22 + k * 4, 2);
        PG.blockEllipse(ctx, Math.round(f.spring.x + Math.sin(t * 0.2 + k * 2.1) * 30), f.spring.y - 4 + k * 3, 18 + k * 4, 2);
      }
      ctx.restore();
      // drifting leaves and petals
      for (let k = 0; k < Math.round(16 * W / G.BASE); k++) {
        const x = Math.round((PG.hash(k, 31) * W + t * (5 + (k % 4) * 2) + Math.sin(t * 1.3 + k) * 5) % (W + 10)) - 5;
        const y = Math.round((PG.hash(k, 32) * H + t * (8 + (k % 5) * 2)) % (H + 10)) - 5;
        ctx.fillStyle = ['#7cc44a', '#e0b03a', '#f2689b', '#9bd650'][k % 4];
        ctx.fillRect(x, y, Math.floor(t * 2 + k) % 3 ? 2 : 1, 1);
      }

      ctx.drawImage(front, 0, 0);

      if (night) { ctx.fillStyle = 'rgba(4,16,34,0.55)'; ctx.fillRect(0, 0, W, H); }
      else if (hour >= 17) { ctx.fillStyle = 'rgba(255,120,60,0.12)'; ctx.fillRect(0, 0, W, H); }
      ctx.save();
      ctx.translate(OX, 0);
      if (night) {
        for (const g2 of f.glow) {
          const a = 0.18 + 0.08 * Math.sin(t * 1.5 + g2.x);
          ctx.fillStyle = 'rgba(60,255,230,' + a.toFixed(3) + ')'; PG.blockEllipse(ctx, g2.x, g2.y + 1, 6, 3);
          glowShroom(ctx, g2.x - 1, g2.y);
        }
        for (const sp of [LAGOON, f.spring]) {
          for (let k = 0; k < 14; k++) {
            if (Math.sin(t * 1.7 + k * 2.3) < 0.2) continue;
            const x = sp.x + (PG.hash(k, 50 + sp.x) - 0.5) * sp.rx * 1.6, y = sp.y + (PG.hash(k, 51) - 0.5) * sp.ry * 1.4;
            ctx.fillStyle = '#6afff0'; ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
          }
        }
        ctx.fillStyle = 'rgba(80,255,230,0.5)'; ctx.fillRect(48, 34, 1, 1); ctx.fillRect(67, 34, 1, 1);
        ctx.fillStyle = 'rgba(255,170,60,0.16)'; ctx.fillRect(53, 35, 10, 11);
      }
      // torches burn day and night
      for (const tc of f.torches) {
        if (night) {
          const a = 0.2 + 0.06 * Math.sin(t * 7 + tc.y);
          ctx.fillStyle = 'rgba(255,190,90,' + a.toFixed(3) + ')'; PG.blockEllipse(ctx, tc.x, tc.y + 2, tc.big ? 12 : 8, tc.big ? 7 : 5);
        }
        flame(ctx, tc.x, tc.y, t, tc.big);
      }
      ctx.restore();
      if (night) {
        for (let k = 0; k < Math.round(34 * W / G.BASE); k++) {
          if (Math.sin(t * 2 + k * 3) < 0.1) continue;
          const x = Math.round(PG.hash(k, 1) * W + Math.sin(t * 0.5 + k) * 8);
          const y = Math.round(PG.hash(k, 2) * H + Math.cos(t * 0.4 + k * 2) * 6);
          ctx.fillStyle = 'rgba(200,255,120,0.3)'; ctx.fillRect(x - 1, y - 1, 3, 3);
          ctx.fillStyle = '#d8ff8a'; ctx.fillRect(x, y, 1, 1);
        }
      }
      requestAnimationFrame(frame);
    }

    function pick(ev) {
      const r = canvas.getBoundingClientRect();
      const x = (ev.clientX - r.left - canvas.clientLeft) * canvas.width / canvas.clientWidth - (world ? world.ox : 0);
      const y = (ev.clientY - r.top - canvas.clientTop) * canvas.height / canvas.clientHeight;
      for (let i = 0; i < entries.length; i++) {
        const s = G.slot(i);
        if (x >= s.x - 2 && x < s.x + 18 && y >= s.base - 25 && y < s.base + 6) return i;
      }
      return -1;
    }
    canvas.addEventListener('mousemove', ev => {
      hover = pick(ev);
      canvas.style.cursor = hover >= 0 ? 'pointer' : 'default';
      if (onHover) onHover(hover >= 0 ? entries[hover] : null, ev);
    });
    canvas.addEventListener('mouseleave', () => { hover = -1; if (onHover) onHover(null); });
    canvas.addEventListener('click', ev => {
      hover = pick(ev);
      if (onHover) onHover(hover >= 0 ? entries[hover] : null, ev);
    });

    let started = false;
    return {
      setEntries(list) {
        entries = list;
        rebuild();
        if (!started) { started = true; requestAnimationFrame(frame); }
      },
      world: () => world,
    };
  };
})();
