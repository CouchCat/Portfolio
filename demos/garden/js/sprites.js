// Pixel art for the garden. Every sprite is a 16x24 grid of palette letters.
// "." is transparent. Rows are listed top to bottom; the last row touches the soil.
window.PG = window.PG || {};

PG.PALETTE = {
  k: '#1b1b2a', // outline
  g: '#1f6b3a', // dark green
  G: '#3a9d4a', // green
  l: '#7ed36a', // light green
  b: '#6b4226', // brown
  B: '#8f5a32', // light brown
  y: '#f7d046', // yellow
  Y: '#e09b22', // gold
  o: '#f07c2a', // orange
  O: '#c25a14', // dark orange
  r: '#e0393e', // red
  R: '#9b1d2a', // dark red
  p: '#8a4fd0', // purple
  P: '#c39bf2', // lilac
  w: '#f4f4f0', // white
  c: '#7fd3f5', // light blue
  C: '#2e6fd0', // blue
  n: '#f29bc0', // pink
  N: '#c94f86', // dark pink
  t: '#2d8f6f', // cactus dark
  T: '#5cc49a', // cactus light
};

// Letters that count as leaves, stems, pots or soil. Everything else is "flower"
// and gets turned into a closed green bud while the plant is still budding.
PG.FOLIAGE = new Set(['g', 'G', 'l', 'b', 'B', 't', 'T', 'k']);

PG.SPECIES = [
  {
    id: 'sunflower', name: 'Sunflower',
    rows: [
      '................',
      '.....yyyyyy.....',
      '...yyYyyyyYyy...',
      '..yyYbbbbbbYyy..',
      '..yybbBbbBbbyy..',
      '.yyYbBbbbbBbYyy.',
      '.yyybbbbbbbbyyy.',
      '..yyYbBbbBbYyy..',
      '..yyybbbbbbyyy..',
      '...yyYyyyyYyy...',
      '.....yyyyyy.....',
      '.......gG.......',
      '.......gG.......',
      '...lG..gG.......',
      '..lGGg.gG..Gl...',
      '..GGGggG..gGGl..',
      '...gGg.gG.gGG...',
      '.......gG..gg...',
      '.......gG.......',
      '....l..gG.......',
      '...lGg.gG.......',
      '...GGGggG.......',
      '....gg.gG.......',
      '.......gG.......',
    ],
  },
  {
    id: 'tulip', name: 'Tulip',
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '.....r..r..r....',
      '.....rr.r.rr....',
      '.....rrrrrrr....',
      '.....rRrrrRr....',
      '.....rrRrRrr....',
      '.....rrrrrrr....',
      '......rrrrr.....',
      '.......rr.......',
      '.......gG.......',
      '.......gG.......',
      '..l....gG....l..',
      '..Gl...gG...lG..',
      '..GGl..gG..lGG..',
      '...GGl.gG.lGG...',
      '...gGGlgGlGGg...',
      '....gGGgGGGg....',
      '.....gGgGGg.....',
      '......ggGg......',
      '.......gG.......',
    ],
  },
  {
    id: 'cactus', name: 'Cactus',
    rows: [
      '................',
      '.......n........',
      '......nNn.......',
      '.......n........',
      '......tTTt......',
      '.....tTtTTt.....',
      '.....tTtTTt.....',
      '.tt..tTtTTt.....',
      'tTTt.tTtTTt..tt.',
      'tTtt.tTtTTt.tTTt',
      'tTtt.tTtTTt.tTtt',
      'tTTttTTtTTt.tTtt',
      '.tTTTTTtTTtttTtt',
      '..tttTTtTTTTTTt.',
      '.....tTtTTttttt.',
      '.....tTtTTt.....',
      '.....tTtTTt.....',
      '.....tTtTTt.....',
      '.....tTtTTt.....',
      '.....tTtTTt.....',
      '.....tTtTTt.....',
      '....bBBBBBBb....',
      '....bBBBBBBb....',
      '.....bbbbbb.....',
    ],
  },
  {
    id: 'rose', name: 'Rose',
    rows: [
      '................',
      '................',
      '................',
      '................',
      '......rrrr......',
      '.....rRrrRr.....',
      '....rrRRRrrr....',
      '....rRrrrRRr....',
      '....rrRrRrrr....',
      '.....rrRRrr.....',
      '......rrrr......',
      '......gGGg......',
      '.......gG.......',
      '..lG...gG.......',
      '.lGGg..gG.......',
      '.GGGGg.gG.......',
      '..gGGggG..Gl....',
      '....gg.gG.GGl...',
      '.......gGgGGGl..',
      '.......gGggGg...',
      '.......gG.......',
      '.....l.gG.......',
      '....lGggG.......',
      '.......gG.......',
    ],
  },
  {
    id: 'lavender', name: 'Lavender',
    rows: [
      '................',
      '................',
      '....P......P....',
      '...PpP....PpP...',
      '....p..P...p....',
      '...PpPPpP.PpP...',
      '....pPpPp..p....',
      '...PpP.p..PpP...',
      '....p.PpP..p....',
      '...Ppp.p.Ppp....',
      '....pG.pPGp.....',
      '....gG.pPg......',
      '.....G.G.G......',
      '.....GgGgG......',
      '.....gGgGg......',
      '......GgG.......',
      '......gGg.......',
      '.....lgGgl......',
      '....lG.G.Gl.....',
      '...lG..G..Gl....',
      '..lG...g...Gl...',
      '.......g........',
      '......gGg.......',
      '.....gGGGg......',
    ],
  },
  {
    id: 'fern', name: 'Fern',
    rows: [
      '................',
      '................',
      '.......l........',
      '......lGl.......',
      '.....l.G.l......',
      '....lG.G.Gl.....',
      '...l.G.G.G.l....',
      '..lG.GgGgG.Gl...',
      '.l.GGgGGGgGG.l..',
      'lG..gGGgGGg..Gl.',
      '.GG.gG.g.Gg.GG..',
      '..GGg..g..gGG...',
      'lG.gG..g..Gg.Gl.',
      '.GGg...g...gGG..',
      '..gGl..g..lGg...',
      '...gGG.g.GGg....',
      'lG..gGGgGGg..Gl.',
      '.GGG.ggGgg.GGG..',
      '...gGGgGgGGg....',
      '.....ggGgg......',
      '......gGg.......',
      '.....ggGgg......',
      '....g.g.g.g.....',
      '......ggg.......',
    ],
  },
  {
    id: 'daisy', name: 'Daisy',
    rows: [
      '................',
      '.......w........',
      '...w..www..w....',
      '..www.www.www...',
      '...wwwwwwwww....',
      '....wwyyywww....',
      '.wwwwyYYYyww....',
      'wwwwwyYoYywwww..',
      '.wwwwyYYYywww...',
      '....wwyyywww....',
      '...wwwwwwwwww...',
      '..www.www.www...',
      '...w..wGw..w....',
      '.......gG.......',
      '.......gG.......',
      '....l..gG..l....',
      '...lGl.gG.lGl...',
      '...GGGlgGlGGG...',
      '....gGGgGGGg....',
      '.......gG.......',
      '.......gG.......',
      '.......gG.......',
      '......ggGg......',
      '.......gG.......',
    ],
  },
  {
    id: 'bluebell', name: 'Bluebell',
    rows: [
      '................',
      '................',
      '.......gg.......',
      '......g..g......',
      '.....g....g.....',
      '....g......g....',
      '...cC......Cc...',
      '..cCCc....cCCc..',
      '..CCCC.g..CCCC..',
      '..C.C.gg..C.C...',
      '......gG.cC.....',
      '...cC.gG.CCc....',
      '..cCCcgG.CCC....',
      '..CCCCgG.C.C....',
      '..C.C.gG........',
      '.......gG.......',
      '...lG..gG..Gl...',
      '..lGGg.gG.gGGl..',
      '..GGGGggGgGGGG..',
      '...gGGGgGGGGg...',
      '.....ggGggg.....',
      '.......gG.......',
      '.......gG.......',
      '.......gG.......',
    ],
  },
  {
    id: 'flytrap', name: 'Flytrap',
    rows: [
      '................',
      '................',
      '..r.r.r.........',
      '.rRrRrRr........',
      '.GgGgGgG.....r.r',
      '.GlGGGgG...rRrRr',
      '..GGGGg....GgGgG',
      '...gGg.....GGGGG',
      '....gG..r..gGGg.',
      '....gG.rRr..gG..',
      '.....gGrrRr.gG..',
      '.....gGGgGG.Gg..',
      '......gGGgGgG...',
      '......gGgGgG....',
      '.......gGgG.....',
      '.......gG.......',
      '...lG..gG.......',
      '..lGGg.gG..Gl...',
      '..GGGGggG.gGGl..',
      '...gGGGgGgGGG...',
      '.....ggGgGgg....',
      '.......gG.......',
      '.......gG.......',
      '.......gG.......',
    ],
  },
  {
    id: 'pumpkin', name: 'Pumpkin',
    rows: [
      '................',
      '................',
      '................',
      '................',
      '................',
      '.......gb.......',
      '.......bb.......',
      '...lG..bG..Gl...',
      '..lGGg.b..gGGl..',
      '..GGgG.b.GgGG...',
      '....oooYooo.....',
      '...ooOoYoOoo....',
      '..oooOoYoOooo...',
      '..ooOooYooOoo...',
      '.ooOoooYoooOoo..',
      '.ooOoooYoooOoo..',
      '.ooOoooYoooOoo..',
      '..ooOooYooOoo...',
      '..oooOoYoOooo...',
      '...ooOoYoOoo....',
      '....oooooooo....',
      '...lG.......Gl..',
      '..lGGg.....gGGl.',
      '..GGGGg...gGGGG.',
    ],
  },
];

PG.SPROUT = [
  '................',
  '..lG........Gl..',
  '.lGGG......GGGl.',
  '.GGGGg....gGGGG.',
  '..gGGGg..gGGGg..',
  '....gGGggGGg....',
  '......gGGg......',
  '.......gG.......',
  '.......gG.......',
];

PG.SEED = [
  '.......l........',
  '......lG........',
  '.......g........',
];

PG.STUMP = [
  '..k.....k....k..',
  '.......k........',
  '...k........k...',
  '......kRk.......',
  '.....kbRbk......',
  '.....kbbbk..k...',
  '..k.kbbRbbk.....',
];

PG.W = 16;
PG.H = 24;

// Stage 0 seed, 1 sprout, 2 young, 3 budding, 4 bloom.
PG.STAGE_NAMES = ['Seed', 'Sprout', 'Young plant', 'Budding', 'In bloom'];

PG.spriteFor = function (speciesIndex, stage) {
  const sp = PG.SPECIES[speciesIndex % PG.SPECIES.length];
  const rows = sp.rows.map(r => (r + '................').slice(0, 16));
  if (stage <= 0) return PG.SEED;
  if (stage === 1) return PG.SPROUT;
  if (stage === 2) {
    return rows.slice(Math.round(PG.H * 0.55)).map(budify);
  }
  if (stage === 3) {
    return rows.slice(Math.round(PG.H * 0.25)).map(budify);
  }
  return rows;
};

function budify(row) {
  let out = '';
  for (const ch of row) out += (ch === '.' || PG.FOLIAGE.has(ch)) ? ch : 'l';
  return out;
}

// Draw a sprite so its bottom row sits on baseY. (x, baseY) in pixel units.
PG.drawSprite = function (ctx, rows, x, baseY, opts) {
  opts = opts || {};
  const top = baseY - rows.length;
  for (let j = 0; j < rows.length; j++) {
    const row = rows[j];
    // Gentle sway: the upper rows shift by one pixel.
    const shift = opts.sway && j < rows.length * 0.5 ? opts.sway : 0;
    for (let i = 0; i < row.length; i++) {
      const ch = row[i];
      if (ch === '.') continue;
      let col = PG.PALETTE[ch];
      if (opts.tint) col = opts.tint(ch, col);
      ctx.fillStyle = col;
      ctx.fillRect(x + i + shift, top + j, 1, 1);
    }
  }
};

// Every pixel of a sprite as {x, y, color}. The cutscene uses it for debris.
PG.spritePixels = function (rows) {
  const out = [];
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) {
      if (row[i] !== '.') out.push({ x: i, y: j - rows.length, color: PG.PALETTE[row[i]] });
    }
  });
  return out;
};

// Small icon of the bloom sprite on its own canvas (used in lists and the log page).
// Small icon of a plant on its own canvas (used in lists and the log page). Outlined like the garden.
PG.iconCanvas = function (speciesIndex, scale, stage) {
  scale = scale || 2;
  const img = PG.plantImg(speciesIndex, stage == null ? 4 : stage, 0, 'dark');
  const c = document.createElement('canvas');
  c.width = img.width * scale;
  c.height = img.height * scale;
  c.className = 'pixel-icon';
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c;
};

// ---------- bed companions ----------
// Small crops that fill the rest of a raised bed. They grow with the main plant.
PG.ACCENT = {
  sunflower: '#f7d046', tulip: '#e0393e', cactus: '#5cc49a', rose: '#e0393e', lavender: '#8a4fd0',
  fern: '#7ed36a', daisy: '#f4f4f0', bluebell: '#2e6fd0', flytrap: '#9b1d2a', pumpkin: '#f07c2a',
};

PG.TUFT = {
  1: ['l', 'G'],
  2: ['.l.', 'lGl', '.g.'],
  3: ['.l.l.', 'lGlGl', 'gGGGg', '..g..'],
};

PG.MINI = {
  sunflower: ['.yyy.', 'yybyy', '.yyy.', '..G..', '.lGl.'],
  tulip: ['.r.r.', '.rrr.', '..G..', '.lGl.'],
  cactus: ['..n..', '.tTt.', '.tTt.', '.tTt.'],
  rose: ['.rR..', '.Rrr.', '..G..', '.lGl.'],
  lavender: ['.P.P.', '.p.p.', '.G.G.', 'lG.Gl'],
  fern: ['l...l', '.lGl.', 'lGGGl', '.gGg.'],
  daisy: ['.w.w.', 'wwyww', '.w.w.', '..G..', '.lGl.'],
  bluebell: ['..g..', '.C.C.', 'cC.Cc', '.lGl.'],
  flytrap: ['r.r..', 'GGg..', '.gG.l', '.lGG.'],
  pumpkin: ['..g..', '.oOo.', 'oOoOo', '.oOo.'],
};

// ---------- cached, outlined sprite images ----------
// Drawing plants pixel by pixel every frame is slow, so each look is painted once
// onto a small canvas and reused. Plants get a dark outline, the classic 16-bit look.
PG.PALETTE.K = '#14281a'; // outline
PG.PALETTE.Z = '#ffe066'; // gold outline for a hovered plant

(function () {
  const rowsCache = {};
  const base = PG.spriteFor;
  PG.spriteFor = function (speciesIndex, stage) {
    const key = speciesIndex + ':' + stage;
    return rowsCache[key] || (rowsCache[key] = base(speciesIndex, stage));
  };

  // Shift the top half one pixel right: the second frame of a gentle sway.
  PG.swayRows = function (rows) {
    const half = rows.length * 0.5;
    return rows.map((r, j) => (j < half ? '.' + r.slice(0, -1) : r));
  };

  // Add a one-pixel outline on the sides and top (not below: the plant stands in soil).
  PG.outlineRows = function (rows, ch) {
    const h = rows.length, w = rows[0].length;
    const solid = (i, j) => j >= 0 && j < h && i >= 0 && i < w && rows[j][i] !== '.';
    const out = [];
    for (let j = -1; j < h; j++) {
      let line = '';
      for (let i = -1; i <= w; i++) {
        if (solid(i, j)) { line += rows[j][i]; continue; }
        line += (solid(i - 1, j) || solid(i + 1, j) || solid(i, j - 1) || solid(i, j + 1)) ? ch : '.';
      }
      out.push(line);
    }
    return out;
  };

  const imgCache = {};
  // look: 'dark' outline, 'gold' outline (hover) or 'none'
  PG.plantImg = function (species, stage, sway, look) {
    const key = species + ':' + stage + ':' + (sway ? 1 : 0) + ':' + look;
    let img = imgCache[key];
    if (img) return img;
    let rows = PG.spriteFor(species, stage);
    if (sway) rows = PG.swayRows(rows);
    if (look !== 'none') rows = PG.outlineRows(rows, look === 'gold' ? 'Z' : 'K');
    else rows = rows.map(r => '.' + r + '.');
    img = document.createElement('canvas');
    img.width = rows[0].length;
    img.height = rows.length;
    PG.drawSprite(img.getContext('2d'), rows, 0, rows.length);
    return (imgCache[key] = img);
  };

  // Draw a plant whose stem sits at (x, baseY), like PG.drawSprite does.
  PG.drawPlant = function (g, species, stage, x, baseY, sway, look) {
    const img = PG.plantImg(species, stage, sway, look || 'dark');
    g.drawImage(img, x - 1, baseY - img.height);
  };

  const miniCache = {};
  PG.drawMiniImg = function (g, key, rows, x, baseY) {
    let img = miniCache[key];
    if (!img) {
      img = document.createElement('canvas');
      img.width = rows[0].length; img.height = rows.length;
      PG.drawSprite(img.getContext('2d'), rows, 0, rows.length);
      miniCache[key] = img;
    }
    g.drawImage(img, x, baseY - img.height);
  };
})();
