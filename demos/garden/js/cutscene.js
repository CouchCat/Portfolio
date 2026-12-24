// The overdue cutscene. It cannot be skipped: the "I saw it" button only unlocks at the end.
window.PG = window.PG || {};

(function () {
  const VW = 128, VH = 96; // virtual pixels
  let audio = null;

  function ac() {
    if (!audio) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (Ctx) audio = new Ctx();
    }
    if (audio && audio.state === 'suspended') audio.resume();
    return audio;
  }

  function beep(freq, dur, type) {
    const a = ac(); if (!a) return;
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'square';
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.08, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
    o.connect(g).connect(a.destination);
    o.start(); o.stop(a.currentTime + dur);
  }

  function boom() {
    const a = ac(); if (!a) return;
    const len = a.sampleRate * 1.6;
    const buf = a.createBuffer(1, len, a.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.2);
    const src = a.createBufferSource(); src.buffer = buf;
    const f = a.createBiquadFilter(); f.type = 'lowpass';
    f.frequency.setValueAtTime(2400, a.currentTime);
    f.frequency.exponentialRampToValueAtTime(80, a.currentTime + 1.5);
    const g = a.createGain(); g.gain.value = 0.5;
    src.connect(f).connect(g).connect(a.destination);
    src.start();
    beep(55, 0.9, 'sawtooth');
  }

  // Close-up of one raised bed, in the same style as the garden.
  const BX = 15, BY = 22; // bed position in half-scale pixels (the scene is drawn at 2x)
  let bgCache = null;
  function sceneBg() {
    if (bgCache) return bgCache;
    const c = document.createElement('canvas');
    c.width = VW; c.height = VH;
    PG.paintScenery(c.getContext('2d'), VW, VH, {
      seed: 42,
      dirt: [{ x0: 16, x1: 111, y0: 36, y1: 95, round: 6 }],
      trees: [{ x: 3, y: 6, r: 15 }, { x: 125, y: 4, r: 16 }, { x: -1, y: 92, r: 14 }, { x: 129, y: 95, r: 15 }],
      bushes: 3,
      blocked: [{ x0: 26, x1: 102, y0: 0, y1: 96 }],
      density: 1.3,
    });
    return (bgCache = c);
  }

  function vignette(ctx, a) {
    if (a <= 0) return;
    for (let k = 0; k < 6; k++) {
      ctx.fillStyle = 'rgba(0,0,0,' + (a * (1 - k / 6)).toFixed(3) + ')';
      ctx.fillRect(k * 3, k * 3, VW - k * 6, 3);
      ctx.fillRect(k * 3, VH - k * 3 - 3, VW - k * 6, 3);
      ctx.fillRect(k * 3, k * 3 + 3, 3, VH - k * 6 - 6);
      ctx.fillRect(VW - k * 3 - 3, k * 3 + 3, 3, VH - k * 6 - 6);
    }
  }

  function makeOverlay() {
    const wrap = document.createElement('div');
    wrap.className = 'cutscene';
    wrap.innerHTML = `
      <div class="cs-gate">
        <div class="cs-warn blink">!! WARNING !!</div>
        <div class="cs-gate-text"><span class="cs-gate-title"></span> just went overdue.<br>Its bed is about to blow.</div>
        <button class="pixel-btn danger cs-start">WATCH IT HAPPEN</button>
      </div>
      <div class="cs-stage hidden">
        <canvas width="${VW}" height="${VH}"></canvas>
        <div class="cs-banner"></div>
        <div class="cs-count"></div>
        <div class="cs-caption hidden">
          <div class="cs-title"></div>
          <div class="cs-sub"></div>
          <button class="pixel-btn cs-ok" disabled>I SAW IT</button>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    return wrap;
  }

  PG.playCutscene = function (plant) {
    return new Promise(resolve => {
      const wrap = makeOverlay();
      const gate = wrap.querySelector('.cs-gate');
      const stage = wrap.querySelector('.cs-stage');
      const canvas = wrap.querySelector('canvas');
      const ctx = canvas.getContext('2d');
      const banner = wrap.querySelector('.cs-banner');
      const count = wrap.querySelector('.cs-count');
      const caption = wrap.querySelector('.cs-caption');
      const ok = wrap.querySelector('.cs-ok');
      wrap.querySelector('.cs-gate-title').textContent = '"' + plant.title + '"';

      wrap.querySelector('.cs-start').addEventListener('click', () => {
        ac();
        gate.classList.add('hidden');
        stage.classList.remove('hidden');
        run();
      });

      ok.addEventListener('click', () => { wrap.remove(); resolve(); });

      function run() {
        const rows = PG.spriteFor(plant.species, 4);
        const pixels = PG.spritePixels(rows);
        const S = 2; // plant drawn at 2x inside the scene
        const px0 = (BX + 9) * S, base = (BY + 8) * S;
        const bg = sceneBg();
        let particles = null, smoke = [];
        let lastBeep = -1, boomed = false;
        const t0 = performance.now();
        banner.textContent = 'OVERDUE!';

        function spawn() {
          particles = pixels.map(p => ({
            x: px0 + p.x * S, y: base + p.y * S, c: p.color, s: S,
            vx: (p.x - 8) * 6 + (Math.random() - 0.5) * 90,
            vy: -60 - Math.random() * 110 + p.y * 2,
          }));
          const fire = ['#fff6a0', '#f7d046', '#f07c2a', '#e0393e', '#9b1d2a'];
          for (let i = 0; i < 160; i++) {
            const a = Math.random() * Math.PI * 2, v = 30 + Math.random() * 140;
            particles.push({ x: VW / 2, y: base - 12, c: fire[i % 5], s: 1 + (i % 2), vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.6 + Math.random() });
          }
          // splinters from the bed and clods of soil
          const chips = ['#a8723a', '#7d4c25', '#d29a5a', '#5a3820', '#432814'];
          for (let i = 0; i < 60; i++) {
            particles.push({
              x: BX * S + Math.random() * 68, y: BY * S + 4 + Math.random() * 24, c: chips[i % 5], s: 2,
              vx: (Math.random() - 0.5) * 160, vy: -50 - Math.random() * 120,
            });
          }
        }

        function frame(now) {
          const t = (now - t0) / 1000;
          let shake = 0;
          if (t < 1.5) shake = t > 0.6 ? 1 : 0;
          else if (t < 4.5) shake = 1 + Math.floor((t - 1.5) * 1.2);
          else shake = Math.max(0, 6 - (t - 4.5) * 4);
          const sx = Math.round((Math.random() - 0.5) * 2 * shake);
          const sy = Math.round((Math.random() - 0.5) * 2 * shake);

          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.fillStyle = '#000'; ctx.fillRect(0, 0, VW, VH);
          ctx.setTransform(1, 0, 0, 1, sx, sy);
          ctx.drawImage(bg, 0, 0);

          if (t < 4.5) {
            // Phase 1 and 2: trembling plant, countdown, red flashes
            const flashRate = t < 1.5 ? 0 : 2 + (t - 1.5) * 4;
            const red = flashRate && Math.floor(t * flashRate) % 2 === 0;
            const wob = t > 0.6 ? Math.round(Math.sin(t * 40) * Math.min(1, t / 2.5)) : 0;
            ctx.save();
            ctx.scale(S, S);
            PG.drawBed(ctx, BX, BY);
            PG.drawBedPlant(ctx, BX + wob, BY, plant.species, 4, { tint: red ? () => '#ff3b3b' : null });
            ctx.restore();
            vignette(ctx, Math.min(0.55, Math.max(0, t - 0.4) * 0.14));
            if (t >= 1.5) {
              const n = 3 - Math.floor(t - 1.5);
              count.textContent = n > 0 ? n : '';
              if (n !== lastBeep && n > 0) { beep(n === 1 ? 880 : 660, 0.18); lastBeep = n; }
              const beat = (t - 1.5) % 1;
              ctx.fillStyle = 'rgba(224,57,62,' + (0.32 * (1 - beat)).toFixed(3) + ')';
              ctx.fillRect(-8, -8, VW + 16, VH + 16);
            } else {
              banner.classList.toggle('on', Math.floor(t * 4) % 2 === 0);
            }
          } else {
            count.textContent = '';
            if (!boomed) { boomed = true; boom(); spawn(); banner.classList.add('on'); banner.textContent = 'KA-BOOM'; }
            const dt = 1 / 60;
            // Charred bed and stump
            ctx.save(); ctx.scale(S, S);
            PG.drawBed(ctx, BX, BY, { charred: true, t });
            PG.drawSprite(ctx, PG.STUMP, BX + 9, BY + 10);
            ctx.restore();
            // Shockwave ring
            const r = (t - 4.5) * 90;
            if (r < 140) {
              ctx.fillStyle = 'rgba(255,240,180,' + Math.max(0, 0.7 - r / 140) + ')';
              for (let a = 0; a < Math.PI * 2; a += 0.05) {
                ctx.fillRect(Math.round(VW / 2 + Math.cos(a) * r), Math.round(base - 10 + Math.sin(a) * r * 0.6), 2, 2);
              }
            }
            // Debris
            for (const p of particles) {
              if (p.life !== undefined) { p.life -= dt; if (p.life <= 0) continue; }
              p.vy += 220 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
              if (p.floor === undefined) p.floor = 70 + Math.random() * (VH - 72);
              if (p.y > p.floor && p.vy > 0) { p.y = p.floor; p.vy *= -0.25; p.vx *= 0.5; }
              ctx.fillStyle = p.c;
              ctx.fillRect(Math.round(p.x), Math.round(p.y), p.s, p.s);
            }
            // Smoke
            if (Math.random() < 0.25) smoke.push({ x: VW / 2 + (Math.random() - 0.5) * 16, y: base - 4, r: 1, a: 0.6 });
            for (const s of smoke) {
              s.y -= 14 * dt; s.r = Math.min(5, s.r + 3 * dt); s.a -= 0.3 * dt;
              if (s.a <= 0) continue;
              ctx.fillStyle = 'rgba(70,70,80,' + s.a + ')';
              ctx.fillRect(Math.round(s.x - s.r), Math.round(s.y - s.r), Math.round(s.r * 2), Math.round(s.r * 2));
            }
            smoke = smoke.filter(s => s.a > 0);
            // White flash right at the blast
            if (t < 4.75) { ctx.fillStyle = 'rgba(255,255,255,' + (1 - (t - 4.5) / 0.25) + ')'; ctx.fillRect(-4, -4, VW + 8, VH + 8); }
            if (t > 6.5 && caption.classList.contains('hidden')) {
              caption.classList.remove('hidden');
              wrap.querySelector('.cs-title').textContent = plant.title;
              wrap.querySelector('.cs-sub').textContent = 'was due ' + PG.fmtDue(plant.due, plant.allDay) + '. It exploded.';
            }
            if (t > 8 && ok.disabled) ok.disabled = false;
          }
          if (document.body.contains(wrap)) requestAnimationFrame(frame);
        }
        requestAnimationFrame(frame);
      }
    });
  };
})();
