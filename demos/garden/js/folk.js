// Little people (and friends) who stroll around the gardens.
// A walker follows a looped route of waypoints, pausing at some of them to water, look or rest.
window.PG = window.PG || {};

(function () {
  const LOOKS = {
    gardener: { skin: '#f0c090', shirt: '#c0392b', shirt2: '#e05a48', pants: '#3a6ea8', pants2: '#2a4e80', shoes: '#4a2c18', hat: 'straw', prop: 'can' },
    explorer: { skin: '#c68a5a', shirt: '#c8b078', shirt2: '#e0cc98', pants: '#7a5a3a', pants2: '#5a3f26', shoes: '#3a2414', hat: 'pith', prop: 'pack' },
    kid: { skin: '#8a5a3a', shirt: '#f7d046', shirt2: '#ffe680', pants: '#3a6ea8', pants2: '#2a4e80', shoes: '#e0302a', hat: 'cap', prop: 'net', short: true },
    friend: { skin: '#f0c090', shirt: '#7a4ac0', shirt2: '#9a6ae0', pants: '#2a2a3a', pants2: '#1a1a26', shoes: '#1a1a26', hat: 'hair', hair: '#e0a030', prop: 'basket' },
  };

  // Draws a person standing with feet at (x, y). dir 1 faces right, -1 faces left.
  function person(g, kind, x, y, dir, step, action, t) {
    const L = LOOKS[kind];
    const R = (dx, dy, w, h, c) => { g.fillStyle = c; g.fillRect(dir > 0 ? x + dx : x - dx - w + 1, y + dy, w, h); };
    const sh = L.short ? 1 : 0;
    g.fillStyle = 'rgba(10,20,8,0.35)'; g.fillRect(x - 3, y, 7, 1); g.fillRect(x - 2, y + 1, 5, 1);
    // legs and shoes
    const legA = step === 1 ? [-2, 1] : step === 2 ? [-1, 0] : [-1, 1];
    const legH = 3;
    if (L.short) { R(legA[0], -legH, 1, legH, L.skin); R(legA[1], -legH, 1, legH, L.skin); R(-1, -legH - 1, 3, 1, L.pants); }
    else { R(legA[0], -legH - 1, 1, legH + 1, L.pants); R(legA[1], -legH - 1, 1, legH + 1, L.pants2); }
    R(legA[0], -1, 2, 1, L.shoes); R(legA[1], -1, 2, 1, L.shoes);
    // body
    const top = -9 + sh;
    if (L.prop === 'pack') { R(-3, top + 1, 2, 4, '#8a5a2c'); R(-3, top + 1, 2, 1, '#b07a42'); }
    R(-1, top, 3, 5 - sh, L.shirt); R(-1, top, 1, 5 - sh, L.shirt2);
    if (kind === 'gardener') { R(-1, top + 2, 3, 3, L.pants); R(-1, top, 1, 2, L.pants); R(1, top, 1, 2, L.pants); }
    // arms swing while walking
    const swing = action === 'walk' ? (step === 1 ? -1 : step === 2 ? 1 : 0) : 0;
    R(-2, top + 1 + Math.max(0, swing), 1, 3, L.shirt);
    R(-2, top + 4 + Math.max(0, swing), 1, 1, L.skin);
    const reach = action === 'water' || action === 'swish';
    if (reach) { R(2, top + 1, 2, 1, L.shirt); R(4, top + 1, 1, 1, L.skin); }
    else { R(2, top + 1 + Math.max(0, -swing), 1, 3, L.shirt); R(2, top + 4 + Math.max(0, -swing), 1, 1, L.skin); }
    // head
    const hy = top - 4;
    R(-1, hy, 3, 4, L.skin);
    R(1, hy + 1, 1, 1, '#1b1b22');
    R(-1, hy, 1, 2, '#3a2414');
    if (L.hat === 'straw') { R(-3, hy - 1, 7, 1, '#d8b058'); R(-1, hy - 3, 3, 2, '#f0d880'); R(-1, hy - 2, 3, 1, '#c0392b'); }
    else if (L.hat === 'pith') { R(-2, hy - 1, 5, 1, '#c8b890'); R(-1, hy - 3, 3, 2, '#e8dcb8'); R(0, hy - 3, 1, 1, '#fff6dc'); }
    else if (L.hat === 'cap') { R(-1, hy - 1, 3, 1, '#e0302a'); R(2, hy, 2, 1, '#e0302a'); R(-1, hy - 2, 2, 1, '#e0302a'); }
    else { R(-2, hy - 1, 4, 2, L.hair); R(-2, hy + 1, 1, 3, L.hair); }
    // props
    const hx = reach ? 4 : 2, hand = reach ? top + 1 : top + 4 + Math.max(0, -swing);
    if (L.prop === 'can') {
      R(hx, hand + 1, 3, 2, '#6a9ab8'); R(hx, hand + 1, 3, 1, '#9ac4dc');
      R(hx + 3, hand + (reach ? 2 : 1), 1, 1, '#6a9ab8');
      if (action === 'water') {
        for (let k = 0; k < 3; k++) {
          const p = (t * 3 + k / 3) % 1;
          R(hx + 4, hand + 3 + Math.round(p * 6), 1, 1, '#8fd0ee');
        }
      }
    } else if (L.prop === 'net') {
      const tip = action === 'swish' ? Math.round(Math.sin(t * 8) * 2) : 0;
      R(hx, hand - 6, 1, 6, '#c99a5b');
      R(hx - 1 + tip, hand - 9, 3, 3, '#f4f4f0'); R(hx + tip, hand - 8, 1, 1, 'rgba(0,0,0,0)');
    } else if (L.prop === 'basket') {
      R(hx - 1, hand, 3, 2, '#b07a42'); R(hx - 1, hand - 1, 1, 1, '#e0393e'); R(hx + 1, hand - 1, 1, 1, '#f7d046');
    }
  }

  function capybara(g, x, y, dir, step) {
    const R = (dx, dy, w, h, c) => { g.fillStyle = c; g.fillRect(dir > 0 ? x + dx : x - dx - w + 1, y + dy, w, h); };
    g.fillStyle = 'rgba(10,20,8,0.35)'; g.fillRect(x - 5, y, 10, 1);
    R(-4, -1, 1, 1, '#5a3a1a'); R(3, -1, 1, 1, '#5a3a1a');
    if (step) { R(-3, -1, 1, 1, '#5a3a1a'); R(2, -1, 1, 1, '#5a3a1a'); }
    R(-5, -5, 9, 4, '#9a6a3a'); R(-4, -6, 7, 1, '#8a5a2c'); R(-5, -5, 9, 1, '#b07a4a');
    R(3, -6, 3, 4, '#9a6a3a'); R(5, -5, 1, 2, '#5a3a1a'); R(4, -5, 1, 1, '#1b1b22'); R(3, -7, 1, 1, '#7a4a24');
  }

  function cat(g, x, y, dir, step) {
    const R = (dx, dy, w, h, c) => { g.fillStyle = c; g.fillRect(dir > 0 ? x + dx : x - dx - w + 1, y + dy, w, h); };
    g.fillStyle = 'rgba(10,20,8,0.35)'; g.fillRect(x - 3, y, 7, 1);
    R(-3, -3, 6, 2, '#f08a2a'); R(-3, -3, 6, 1, '#ffb060');
    R(-3 + (step ? 1 : 0), -1, 1, 1, '#c06a1a'); R(2 - (step ? 1 : 0), -1, 1, 1, '#c06a1a');
    R(3, -5, 3, 3, '#f08a2a'); R(3, -6, 1, 1, '#f08a2a'); R(5, -6, 1, 1, '#f08a2a'); R(5, -4, 1, 1, '#1b1b22');
    R(-5, -6, 1, 3, '#f08a2a'); R(-4, -4, 1, 1, '#f08a2a');
  }

  // Where a walker is at time t. Waypoints: {x, y, wait (seconds), act ('water'|'look'|'swish'|'rest'), face}
  function where(w, t) {
    if (!w.legs) {
      w.legs = []; let T = 0;
      for (let i = 0; i < w.route.length; i++) {
        const a = w.route[i], b = w.route[(i + 1) % w.route.length];
        const dur = Math.hypot(b.x - a.x, b.y - a.y) / w.speed;
        w.legs.push({ a, b, t0: T, dur }); T += dur + (b.wait || 0);
      }
      w.cycle = T;
    }
    const tt = ((t + (w.offset || 0)) % w.cycle + w.cycle) % w.cycle;
    for (const l of w.legs) {
      if (tt < l.t0 + l.dur) {
        const p = (tt - l.t0) / l.dur;
        const dx = l.b.x - l.a.x;
        return { x: Math.round(l.a.x + dx * p), y: Math.round(l.a.y + (l.b.y - l.a.y) * p), dir: dx !== 0 ? Math.sign(dx) : (w.lastDir || 1), action: 'walk' };
      }
      if (tt < l.t0 + l.dur + (l.b.wait || 0)) {
        const dir = l.b.face || (l.b.x - l.a.x !== 0 ? Math.sign(l.b.x - l.a.x) : 1);
        return { x: l.b.x, y: l.b.y, dir, action: l.b.act || 'rest' };
      }
    }
    return { x: w.route[0].x, y: w.route[0].y, dir: 1, action: 'rest' };
  }

  PG.drawFolk = function (g, walkers, t) {
    const now = walkers.map(w => Object.assign({ w }, where(w, t))).sort((a, b) => a.y - b.y);
    for (const s of now) {
      const step = s.action === 'walk' ? 1 + (Math.floor(t * (s.w.kind === 'capybara' ? 3 : 6) + s.w.speed) % 2) : 0;
      let dir = s.dir;
      if (s.action === 'look') dir = Math.floor(t * 0.8) % 2 ? 1 : -1;
      const bob = s.action === 'walk' && step === 1 ? -1 : 0;
      if (s.w.kind === 'capybara') capybara(g, s.x, s.y, dir, step === 1);
      else if (s.w.kind === 'cat') cat(g, s.x, s.y, dir, step === 1);
      else person(g, s.w.kind, s.x, s.y + bob, dir, step, s.action, t);
    }
  };

  // Routes for the main farm: a gardener tends the beds, a friend wanders with a basket, a cat follows.
  PG.gardenFolk = function (rows) {
    const L = PG.LAYOUT, R = r => PG.rowTop(r), H = L.HOUSE_X, WX = L.WELL_X;
    const lane = r => R(r) + 51, bridgeY = r => R(r) + 37;
    const g = [
      { x: H, y: 48, wait: 3, act: 'rest' },
      { x: H, y: lane(0) },
      { x: 44, y: lane(0), wait: 3, act: 'water', face: 1 },
      { x: 126, y: lane(0) }, { x: 128, y: bridgeY(0) }, { x: 158, y: bridgeY(0) }, { x: 160, y: lane(0) },
      { x: 170, y: lane(0), wait: 3, act: 'water', face: 1 },
      { x: WX, y: lane(0) }, { x: WX, y: 40, wait: 3, act: 'rest' },
      { x: WX, y: lane(0) }, { x: 236, y: lane(0), wait: 3, act: 'water', face: 1 },
      { x: 160, y: lane(0) }, { x: 158, y: bridgeY(0) }, { x: 128, y: bridgeY(0) }, { x: 126, y: lane(0) },
      { x: 92, y: lane(0), wait: 2, act: 'water', face: 1 }, { x: H, y: lane(0) },
    ];
    const r1 = Math.min(1, rows - 1);
    const f = [
      { x: 40, y: lane(r1) }, { x: H, y: lane(r1), wait: 2, act: 'look' }, { x: 126, y: lane(r1) },
      { x: 128, y: bridgeY(r1) }, { x: 158, y: bridgeY(r1) }, { x: 160, y: lane(r1) },
      { x: 246, y: lane(r1), wait: 3, act: 'look' }, { x: 160, y: lane(r1) }, { x: 158, y: bridgeY(r1) },
      { x: 128, y: bridgeY(r1) }, { x: 126, y: lane(r1) }, { x: 40, y: lane(r1), wait: 2, act: 'rest' },
    ];
    const c = [
      { x: H + 14, y: 50, wait: 6, act: 'rest' }, { x: H + 30, y: 52 }, { x: H + 30, y: 62, wait: 4, act: 'rest' }, { x: H + 8, y: 60 },
    ];
    return [
      { kind: 'gardener', route: g, speed: 14 },
      { kind: 'friend', route: f, speed: 11, offset: 9 },
      { kind: 'cat', route: c, speed: 9 },
    ];
  };
})();
