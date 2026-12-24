// The mail bird, a carrier pigeon: it loops around the whole garden and drops one letter for each calendar event
// (tests, trips and other non-assignment events). A new letter falls every few minutes
// and stays on the ground, marked with "!", until you open it.
window.PG = window.PG || {};

(function () {
  const px = (g, x, y, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), 1, 1); };

  // Where the pigeon is at a moment in time (seconds): a big loop around the whole garden.
  PG.birdAt = function (sec, W, H) {
    const a = sec * 0.17;
    const rx = W / 2 - 20, ry = H / 2 - 20;
    return { x: Math.round(W / 2 + Math.cos(a) * rx), y: Math.round(H / 2 + Math.sin(a) * ry), dir: Math.sin(a) <= 0 ? 1 : -1 };
  };

  // A carrier pigeon, built on a small grid and outlined automatically, cached per frame.
  const PIGEON = { K: '#1b1b2a', B: '#8f99b0', L: '#c4cbdb', D: '#5c6580', T: '#3a4258', G: '#3fae8a', P: '#9a6ad0',
    H: '#a7b0c4', E: '#f08a2a', N: '#2a2a34', W: '#f4f4f8', F: '#e06a7a', R: '#d0383e', M: '#e8b84a', S: '#8a5a2c' };
  const cache = {};
  function pigeonSprite(flap, carrying) {
    const key = flap + '' + carrying;
    if (cache[key]) return cache[key];
    const Wd = 26, Ht = 17, grid = Array.from({ length: Ht }, () => new Array(Wd).fill(null));
    const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < Wd && y < Ht) grid[y][x] = c; };
    // tail fan with a dark band at the tip
    for (let y = 7; y <= 10; y++) for (let x = 1; x <= 6; x++) set(x, y, x <= 2 ? 'T' : (y === 7 ? 'L' : 'B'));
    // body
    for (let y = 5; y <= 11; y++) for (let x = 4; x <= 17; x++) {
      const dx = (x - 11) / 6.6, dy = (y - 8) / 2.9;
      if (dx * dx + dy * dy > 1) continue;
      set(x, y, dy > 0.45 ? 'L' : dy < -0.5 ? 'D' : 'B');
    }
    // iridescent neck
    for (let y = 4; y <= 8; y++) for (let x = 15; x <= 18; x++) set(x, y, (x + y) % 3 === 0 ? 'P' : 'G');
    // head, eye, white cere and dark beak
    for (let y = 2; y <= 7; y++) for (let x = 17; x <= 22; x++) {
      const dx = (x - 19.5) / 2.6, dy = (y - 4.5) / 2.4;
      if (dx * dx + dy * dy <= 1) set(x, y, 'H');
    }
    set(20, 4, 'E'); set(21, 4, 'N'); set(22, 4, 'W'); set(22, 5, 'W'); set(23, 5, 'N'); set(24, 5, 'N');
    if (flap) {
      // wing raised, with two dark bars and dark flight feathers at the tip
      for (let y = 0; y <= 6; y++) {
        const x0 = Math.round(7 - (6 - y) * 0.7), x1 = Math.round(14 - (6 - y) * 0.35);
        for (let x = x0; x <= x1; x++) set(x, y, y <= 1 ? 'D' : (y === 3 || y === 5) && x > x0 + 1 ? 'T' : 'L');
      }
    } else {
      // wing swept down
      for (let y = 8; y <= 15; y++) {
        const x0 = Math.round(7 + (y - 8) * 0.15), x1 = Math.round(14 - (y - 8) * 0.55);
        for (let x = x0; x <= x1; x++) set(x, y, y >= 14 ? 'D' : (y === 10 || y === 12) && x > x0 ? 'T' : 'L');
      }
    }
    // tucked pink feet and the red message tube with brass caps
    set(12, 12, 'F'); set(14, 12, 'F');
    set(12, 13, 'M'); set(13, 13, 'R'); set(14, 13, 'R'); set(15, 13, 'M');
    if (carrying) { set(9, 12, 'S'); set(10, 12, 'S'); set(9, 13, 'S'); set(10, 13, 'S'); }
    // outline every empty pixel that touches the bird
    const out = grid.map(r => r.slice());
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wd; x++) {
      if (grid[y][x]) continue;
      const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => grid[y + b] && grid[y + b][x + a]);
      if (n) out[y][x] = 'K';
    }
    const c = document.createElement('canvas');
    c.width = Wd; c.height = Ht;
    const g = c.getContext('2d');
    for (let y = 0; y < Ht; y++) for (let x = 0; x < Wd; x++) if (out[y][x]) { g.fillStyle = PIGEON[out[y][x]]; g.fillRect(x, y, 1, 1); }
    return (cache[key] = c);
  }

  PG.drawBird = function (g, x, y, dir, flap, carrying) {
    const img = pigeonSprite(flap ? 1 : 0, carrying ? 1 : 0);
    // its shadow on the ground below
    g.fillStyle = 'rgba(10,30,10,0.2)';
    PG.blockEllipse(g, x + 2, y + 18, 8, 2);
    g.save();
    if (dir < 0) { g.translate(x, 0); g.scale(-1, 1); g.translate(-x, 0); }
    g.drawImage(img, x - 13, y - 8);
    g.restore();
  };

  // An envelope lying on the grass, with the same "!" sign the due-soon beds use.
  PG.drawLetter = function (g, x, y, opts) {
    opts = opts || {};
    g.fillStyle = 'rgba(10,30,10,0.35)'; g.fillRect(x + 1, y + 5, 7, 1);
    g.fillStyle = '#6a4a26'; g.fillRect(x, y, 8, 5);
    g.fillStyle = opts.hover ? '#fff8d0' : '#f4eedc'; g.fillRect(x + 1, y + 1, 6, 3);
    px(g, x + 1, y + 1, '#c8b890'); px(g, x + 6, y + 1, '#c8b890');
    px(g, x + 2, y + 2, '#c8b890'); px(g, x + 5, y + 2, '#c8b890');
    g.fillStyle = '#e0393e'; g.fillRect(x + 3, y + 2, 2, 2);
    if (opts.sign) {
      // a bold "!" floating above the envelope
      const c = opts.sign, b = opts.bob || 0;
      g.fillStyle = '#1b1b2a'; g.fillRect(x + 2, y - 14 + b, 4, 7); g.fillRect(x + 2, y - 6 + b, 4, 4);
      g.fillStyle = c; g.fillRect(x + 3, y - 13 + b, 2, 5); g.fillRect(x + 3, y - 5 + b, 2, 2);
      g.fillStyle = '#ffffff'; g.fillRect(x + 3, y - 13 + b, 1, 1);
    }
  };

  // Spots in the meadow between the cottage and the well, filling a layer before stacking on top.
  const SPOTS = [102, 111, 120, 129, 153, 162, 171, 180, 189];
  PG.letterSpot = function (k) {
    const layer = Math.floor(k / SPOTS.length);
    return { x: SPOTS[k % SPOTS.length] + layer * 2, y: 47 - layer * 4 };
  };
})();
