const Hall = (function () {
  const LW = 2, EDGE = -1.15, PODIUM = 0.36, MAT = 0.3;
  const CODES = EVENT_LIST.map(function (e) { return e[0]; });
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const css = function (n) { return getComputedStyle(document.documentElement).getPropertyValue(n).trim(); };
  const mix = function (a, b, t) { return a + (b - a) * t; };
  const V = function (x, y, z) { return new THREE.Vector3(x, y, z); };

  let renderer, scene, camera, box, canvas, onFrame = function () {};
  let W = 1, H = 1, st = null, builtKey = "", kBuilt = 1.5, rise = 1, running = false, lastTs = 0, lastDraw = 0;
  let timeG, arcsG, headLine, tileTex, C = {}, M = {}, lanes = {}, view = {};
  const now = { p: 0, n: 9, ph: null };
  const U = { uBg: { value: V(1, 1, 1) }, uWin: { value: { x: 0, y: -99 } }, uClip: { value: EDGE + 0.12 } };

  function fade(m) {
    m.onBeforeCompile = function (sh) {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = "varying vec3 vW;\n" + sh.vertexShader.replace("#include <project_vertex>", "#include <project_vertex>\nvW=(modelMatrix*vec4(transformed,1.)).xyz;");
      sh.fragmentShader = "varying vec3 vW;uniform vec3 uBg;uniform vec2 uWin;uniform float uClip;\n" + sh.fragmentShader
        .replace("#include <clipping_planes_fragment>", "#include <clipping_planes_fragment>\nif(vW.z>uClip)discard;")
        .replace("#include <dithering_fragment>", "#include <dithering_fragment>\nfloat o=max(smoothstep(0.,.12,vW.z-uWin.x),smoothstep(0.,.12,uWin.y-vW.z));gl_FragColor.rgb=mix(gl_FragColor.rgb,uBg,o*.8);");
    };
    return m;
  }
  const lit = function (color, extra) { return new THREE.MeshStandardMaterial(Object.assign({ color: color, roughness: 0.75 }, extra)); };

  // ---------- small modelling kit ----------
  function add(g, geo, mat, x, y, z) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
    g.add(m);
    return m;
  }
  const UP = V(0, 1, 0);
  function setRod(m, a, b) {
    const d = b.clone().sub(a);
    m.scale.y = d.length();
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(UP, d.normalize());
  }
  function rod(g, a, b, r, mat) {
    const m = add(g, new THREE.CylinderGeometry(r, r, 1, 12), mat, 0, 0, 0);
    setRod(m, a, b);
    return m;
  }
  const slab = function (g, w, h, d, mat, x, y, z, r) { return add(g, new THREE.RoundedBoxGeometry(w, h, d, 3, r == null ? 0.04 : r), mat, x, y, z); };

  const RIGS = {
    FX: function (g) {
      slab(g, 1.6, 0.1, 1.7, M.me2, 0, 0.05, 0);
      slab(g, 1.4, 0.04, 1.5, M.pad, 0, 0.1, 0, 0.02);
    },
    PH: function (g) {
      const b = add(g, new THREE.CapsuleGeometry(0.2, 1.05, 8, 20), M.pad, 0, 0.82, 0); b.rotation.z = Math.PI / 2;
      [-0.22, 0.22].forEach(function (x) {
        const t = add(g, new THREE.TorusGeometry(0.11, 0.032, 10, 20, Math.PI), M.wood, x, 1.02, 0); t.rotation.y = Math.PI / 2;
      });
      [-0.42, 0.42].forEach(function (x) { rod(g, V(x, 0.7, 0), V(x * 1.25, 0, 0.3), 0.045, M.rig); rod(g, V(x, 0.7, 0), V(x * 1.25, 0, -0.3), 0.045, M.rig); });
    },
    SR: function (g, L) {
      [-0.85, 0.85].forEach(function (x) { rod(g, V(x, 0, 0), V(x * 0.92, 2.5, 0), 0.045, M.rig); });
      rod(g, V(-0.8, 2.5, 0), V(0.8, 2.5, 0), 0.05, M.rig);
      slab(g, 1.5, 0.1, 1.2, M.pad, 0, 0.05, 0);
      L.rings = [-1, 1].map(function (k) {
        return { k: k, cord: rod(g, V(k * 0.27, 2.5, 0), V(k * 0.27, 1.6, 0), 0.014, M.rig), ring: add(g, new THREE.TorusGeometry(0.1, 0.026, 10, 24), M.wood, k * 0.27, 1.5, 0) };
      });
    },
    VT: function (g) {
      const t = slab(g, 0.95, 0.2, 0.75, M.wood, 0.25, 0.92, 0, 0.09); t.rotation.z = 0.07;
      slab(g, 0.34, 0.8, 0.4, M.rig, 0.3, 0.42, 0, 0.05);
      const b = slab(g, 0.5, 0.06, 0.55, M.pad, -0.62, 0.13, 0, 0.02); b.rotation.z = 0.2;
    },
    PB: function (g) {
      [-0.24, 0.24].forEach(function (z) {
        rod(g, V(-0.88, 1.15, z), V(0.88, 1.15, z), 0.042, M.wood);
        [-0.58, 0.58].forEach(function (x) { rod(g, V(x, 0.05, z), V(x, 1.13, z), 0.045, M.rig); });
      });
      slab(g, 1.6, 0.1, 0.9, M.pad, 0, 0.05, 0);
    },
    HB: function (g) {
      [-0.85, 0.85].forEach(function (x) {
        rod(g, V(x, 0, 0), V(x, 2.05, 0), 0.045, M.rig);
        rod(g, V(x, 1.9, 0), V(x, 0, 0.85), 0.012, M.rig); rod(g, V(x, 1.9, 0), V(x, 0, -0.85), 0.012, M.rig);
      });
      rod(g, V(-0.85, 2.05, 0), V(0.85, 2.05, 0), 0.034, M.wood);
      slab(g, 1.5, 0.1, 1.7, M.pad, 0, 0.05, 0);
    },
    TR: function (g) {
      slab(g, 1.8, 0.09, 0.85, M.pad, 0, 0.42, 0);
      slab(g, 1.72, 0.03, 0.3, M.wood, 0, 0.47, 0, 0.01);
      for (let i = 0; i < 6; i++) {
        const x = -0.75 + i * 0.3;
        [-0.36, 0.36].forEach(function (z) { rod(g, V(x - 0.07, 0, z), V(x + 0.07, 0.4, z), 0.025, M.rig); rod(g, V(x + 0.07, 0, z), V(x - 0.07, 0.4, z), 0.025, M.rig); });
      }
    },
  };

  // ---------- gymnast: an orange figure on the apparatus your group is using ----------
  function gymnast() {
    const wrap = new THREE.Group(), fig = new THREE.Group();
    wrap.add(fig);
    add(fig, new THREE.CapsuleGeometry(0.085, 0.24, 6, 14), M.me, 0, 0.18, 0);
    add(fig, new THREE.SphereGeometry(0.095, 18, 14), M.me, 0, 0.52, 0);
    const limb = function (y, z, len, r) {
      const p = new THREE.Group(); p.position.set(0, y, z); fig.add(p);
      add(p, new THREE.CapsuleGeometry(r, len - r, 4, 10), M.me, 0, len / 2, 0);
      return p;
    };
    const arms = [limb(0.34, 0.1, 0.38, 0.038), limb(0.34, -0.1, 0.38, 0.038)];
    const legs = [limb(0.03, 0.05, 0.48, 0.05), limb(0.03, -0.05, 0.48, 0.05)];
    return {
      wrap: wrap,
      pose: function (sx, sy, rot, armA, hip, armB) {
        fig.rotation.z = rot;
        fig.position.set(sx + Math.sin(rot) * 0.34, sy - Math.cos(rot) * 0.34, 0);
        arms[0].rotation.z = armA - rot; arms[1].rotation.z = (armB == null ? armA : armB) - rot;
        legs[0].rotation.z = legs[1].rotation.z = Math.PI + hip;
      },
    };
  }
  const PI = Math.PI;
  const salto = function (A, u, x0, x1, base, top) {
    const h = 4 * u * (1 - u), tuck = Math.sin(PI * u);
    A.pose(mix(x0, x1, u), base + 0.85 + h * top, -2 * PI * u * Math.sign(x1 - x0), PI * (1 - tuck * 0.35) - 2 * PI * u * Math.sign(x1 - x0), tuck * 1.9 * Math.sign(x1 - x0));
  };
  const MOVES = {
    FX: function (A, t) {
      const c = t % 5.2, back = c > 2.6, u = Math.min(1, Math.max(0, ((c % 2.6) - 0.9) / 1.1));
      salto(A, u, back ? 0.55 : -0.55, back ? -0.55 : 0.55, 0.12, 0.75);
    },
    PH: function (A, t) { A.wrap.rotation.y = t * 5; A.pose(-0.12, 1.5, 1.05, PI, 0.15); },
    SR: function (A, t, L) {
      const u = 0.5 - 0.5 * Math.cos(t * 1.1), a = mix(0.12, PI / 2, u), y = mix(1.2, 1.55, u);
      A.pose(0, y, 0, a, 0, -a);
      L.rings.forEach(function (r) {
        const p = V(r.k * Math.sin(a) * 0.4, y + Math.cos(a) * 0.4, 0);
        r.ring.position.copy(p); setRod(r.cord, V(r.k * 0.27, 2.5, 0), p.clone().add(V(0, 0.1, 0)));
      });
    },
    VT: function (A, t) {
      const c = t % 3.4;
      if (c < 0.9) A.pose(-0.72, 1.02 + 0.03 * Math.sin(c * 14), -0.1, PI - 0.4, 0);
      else if (c < 2.3) {
        const u = (c - 0.9) / 1.4, r = -2 * PI * u;
        A.pose(mix(-0.72, 0.8, u), 1.02 + Math.sin(PI * u) * 1.15, r, r, -0.25 * Math.sin(PI * u));
      } else A.pose(0.8, 0.87, 0, 0.35, 0, -0.35);
    },
    PB: function (A, t) { const a = 1.25 * Math.sin(t * 2.6); A.pose(-0.1 * Math.sin(a), 1.54, a, PI, -0.2 * Math.cos(t * 2.6)); },
    HB: function (A, t) {
      const a = t * 3, r = a + 0.55 * Math.sin(a);
      A.wrap.rotation.y = PI / 2;
      A.pose(Math.sin(r) * 0.4, 2.05 - Math.cos(r) * 0.4, r, r, 0.18 * Math.sin(a));
    },
    TR: function (A, t) {
      const c = t % 4.2, i = Math.floor(c / 1.4), u = (c % 1.4) / 1.4, h = 4 * u * (1 - u);
      if (i < 2) A.pose(-0.6 + i * 0.05, 1.35 + h * 0.5, 0, mix(PI - 0.3, 0.2, h), 0);
      else salto(A, u, -0.5, 0.6, 0.5, 0.95);
    },
  };

  // ---------- mats ----------
  function wrapText(x, text, w) {
    const out = []; let line = "";
    text.split(" ").forEach(function (word) {
      const t = line ? line + " " + word : word;
      if (line && x.measureText(t).width > w) { out.push(line); line = word; } else line = t;
    });
    out.push(line);
    return out;
  }
  function matFace(wU, lU, name, time, color, ink, fontU, seam) {
    const R = Math.min(150, 2000 / lU), c = document.createElement("canvas"), x = c.getContext("2d");
    c.width = Math.max(2, Math.round(wU * R)); c.height = Math.max(2, Math.round(lU * R));
    x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    x.strokeStyle = ink; x.globalAlpha = 0.18; x.lineWidth = 0.02 * R;
    for (let y = seam; y < lU - 0.1; y += seam) { x.beginPath(); x.moveTo(0, c.height - y * R); x.lineTo(c.width, c.height - y * R); x.stroke(); }
    x.globalAlpha = 1; x.fillStyle = ink;
    const turn = wU < 0.95 && lU > wU, w = turn ? c.height : c.width, h = turn ? c.width : c.height;
    if (turn) { x.translate(0, c.height); x.rotate(-PI / 2); }
    const f = fontU * R * (wU < 0.7 ? 0.85 : 1), pad = 0.09 * R, rows = Math.max(1, Math.floor((h - pad * 1.2) / (f * 1.12)));
    const font = function (wt) { return wt + " " + f + "px 'Instrument Sans'"; };
    x.fontStretch = "condensed"; x.font = font(700);
    let lines = wrapText(x, name, w - pad * 2);
    if (lines.length > rows) { lines = lines.slice(0, rows); lines[rows - 1] += "…"; }
    const all = lines.map(function (l) { return [l, 700]; });
    if (time && all.length < rows) all.push([time, 500]);
    const y0 = turn ? pad * 0.6 + f * 0.86 : h - pad - (all.length - 1) * f * 1.12 - f * 0.12;
    all.forEach(function (l, i) { x.font = font(l[1]); x.fillText(l[0], pad, y0 + i * f * 1.12, w - pad * 2); });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    return tex;
  }

  function columns(list) {
    let group = [], end = -1;
    const close = function () { const n = Math.max.apply(null, group.map(function (b) { return b.col + 1; })); group.forEach(function (b) { b.cols = n; }); };
    list.sort(function (a, b) { return a.s - b.s || b.mine - a.mine; }).forEach(function (b) {
      if (b.s >= end && group.length) { close(); group = []; }
      b.col = 0;
      while (group.some(function (o) { return o.col === b.col && o.e > b.s; })) b.col++;
      group.push(b); end = Math.max(end, b.e);
    });
    if (group.length) close();
    return list;
  }

  function clear(g) {
    g.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.userData.own) { o.material.map.dispose(); o.material.dispose(); } });
    g.clear();
  }

  function theme() {
    C = {};
    ["bg", "tile", "busy", "busy-ink", "mine", "mine-ink", "rig", "wood", "pad", "sel", "ink", "body"].forEach(function (n) { C[n] = css("--" + n); });
    const b = new THREE.Color(C.bg).convertLinearToSRGB();
    U.uBg.value.set(b.r, b.g, b.b);
    M = { rig: lit(C.rig), wood: lit(C.wood, { roughness: 0.5 }), pad: lit(C.pad), me: lit(C.body, { roughness: 0.5 }), me2: lit(C.busy) };
    M.arc = fade(lit(C.mine, { emissive: C.mine, emissiveIntensity: 0.35 }));
  }

  function build() {
    const dark = css("--dark") === "1";
    if (scene) scene.traverse(function (o) { if (o.geometry) o.geometry.dispose(); if (o.userData.own) { o.material.map.dispose(); o.material.dispose(); } });
    scene = new THREE.Scene();
    theme();
    scene.add(new THREE.HemisphereLight(0xffffff, dark ? 0x3a4aa8 : 0xc9d6ff, dark ? 1.7 : 2.2));
    const sun = new THREE.DirectionalLight(0xffffff, dark ? 1.9 : 1.7);
    sun.position.set(-9, 17, 3); sun.target.position.set(0, 0, -11);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 24, bottom: -20, near: 1, far: 50 });
    scene.add(sun, sun.target);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 120), new THREE.ShadowMaterial({ opacity: dark ? 0.4 : 0.16 }));
    ground.rotation.x = -PI / 2; ground.position.set(0, -0.05, -58.8); ground.receiveShadow = true;
    scene.add(ground);

    const t = document.createElement("canvas"); t.width = t.height = 256;
    const x = t.getContext("2d");
    x.fillStyle = "#fff"; x.fillRect(0, 0, 256, 256);
    x.fillStyle = dark ? "rgba(0,4,40,.55)" : "rgba(20,40,120,.2)"; x.fillRect(0, 252, 256, 4); x.fillRect(0, 0, 256, 2);
    tileTex = new THREE.CanvasTexture(t);
    tileTex.colorSpace = THREE.SRGBColorSpace; tileTex.wrapS = tileTex.wrapT = THREE.RepeatWrapping; tileTex.anisotropy = 8;

    timeG = new THREE.Group(); arcsG = new THREE.Group(); timeG.add(arcsG);
    scene.add(timeG);
    const old = lanes; lanes = {};
    CODES.forEach(function (code) {
      const L = lanes[code] = { x: old[code] ? old[code].x : 0, v: old[code] ? old[code].v : 1, g: new THREE.Group(), strip: new THREE.Group(), mats: new THREE.Group(), rig: new THREE.Group(), who: null };
      L.podium = slab(L.g, 1.92, PODIUM, 2.3, lit(C.tile), 0, PODIUM / 2, 0, 0.05);
      L.rig.position.y = PODIUM;
      const kind = code.slice(0, 2);
      RIGS[kind](L.rig, L);
      L.move = MOVES[kind];
      L.g.add(L.rig);
      scene.add(L.g);
      L.strip.add(L.mats);
      timeG.add(L.strip);
    });
    headLine = new THREE.Mesh(new THREE.BoxGeometry(1, 0.03, 0.07), new THREE.MeshBasicMaterial({ color: C.ink }));
    headLine.position.y = 0.5;
    scene.add(headLine);
  }

  function buildDay() {
    const r = st.range, k = kBuilt / 15, len = (r.e - r.s) * k, v = st.view === "plan" ? view.plan : view.hall;
    const fontU = Math.min(0.4, (st.view === "plan" ? 11.5 : 13.5) / v.s);
    CODES.forEach(function (code) {
      const L = lanes[code];
      clear(L.mats);
      if (L.floor) { L.floor.geometry.dispose(); L.strip.remove(L.floor); }
      const geo = new THREE.PlaneGeometry(1.92, len), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (r.e - r.s) / 15);
      L.floor = L.floor || new THREE.Mesh(geo, fade(lit(C.tile, { map: tileTex })));
      L.floor.geometry = geo; L.floor.material.map = tileTex; L.floor.receiveShadow = true;
      L.floor.rotation.x = -PI / 2; L.floor.position.z = -len / 2;
      L.strip.add(L.floor);
      columns(st.blocks.filter(function (b) { return b.events.indexOf(code) >= 0; }).map(function (b) { return Object.assign({}, b); })).forEach(function (b) {
        const w = 1.92 / b.cols - 0.04, l = (b.e - b.s) * k - 0.06, kind = b.mine ? "mine" : "busy";
        const m = new THREE.Group();
        m.position.set(-0.96 + 1.92 * (b.col + 0.5) / b.cols, 0, -(b.s - r.s) * k - l / 2 - 0.03);
        M[kind + "Side"] = M[kind + "Side"] || fade(lit(C[kind]));
        slab(m, w, MAT, l, M[kind + "Side"], 0, MAT / 2, 0, 0.045);
        const face = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.09, l - 0.09),
          fade(lit("#fff", { map: matFace(w - 0.09, l - 0.09, b.mine ? b.label : b.group, rng(b.s, b.e).replace(/ [AP]M/g, ""), C[kind], C[kind + "-ink"], fontU, 15 * k) })));
        face.userData.own = true; face.receiveShadow = true;
        face.rotation.x = -PI / 2; face.position.y = MAT + 0.003;
        m.add(face);
        m.userData.at = (b.s - r.s) / (r.e - r.s); m.userData.end = b.e;
        L.mats.add(m);
      });
    });
  }

  function buildArcs() {
    clear(arcsG);
    const k = kBuilt / 15, mine = st.mine;
    for (let i = 1; i < mine.length; i++) {
      const a = mine[i - 1], b = mine[i];
      if (a.e !== b.s || !a.events.length || !b.events.length) continue;
      const pairs = a.events.length === b.events.length ? a.events.map(function (c, j) { return [c, b.events[j]]; }) :
        [].concat.apply([], a.events.map(function (c) { return b.events.map(function (d) { return [c, d]; }); }));
      pairs.forEach(function (p) {
        const A = lanes[p[0]], B = lanes[p[1]];
        if (p[0] === p[1] || A.v < 0.5 || B.v < 0.5) return;
        const z = -(b.s - st.range.s) * k, d = Math.abs(A.x - B.x), top = 0.7 + d * 0.13;
        const curve = new THREE.QuadraticBezierCurve3(V(A.x, MAT, z + 0.22), V((A.x + B.x) / 2, top * 2, z), V(B.x, MAT, z - 0.22));
        const m = new THREE.Mesh(new THREE.TubeGeometry(curve, 28, 0.055, 8), M.arc);
        m.castShadow = true; m.userData.min = b.s; arcsG.add(m);
        [curve.v0, curve.v2].forEach(function (q) { const e = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 20), M.arc); e.position.copy(q).setY(MAT + 0.02); e.userData.min = b.s; arcsG.add(e); });
      });
    }
  }

  // ---------- camera: a level "hall" lens that swings up into a flat plan ----------
  function measure() {
    W = box.clientWidth || 1; H = box.clientHeight || 1;
    const wide = matchMedia("(min-width: 1200px) and (min-height: 780px)").matches, n = now.n, units = Math.max(n, 4) * LW;
    const base = wide ? H - parseFloat(css("--dock")) : H - 88;
    const top = wide ? 92 : 14, d = 14;
    const L = wide ? 28 : 2, room = W - L - (wide ? 384 : 2), s = Math.min(room * d / (d + 1.9) / units, wide ? 100 : 40), y0 = base - 1.2 * s;
    const sFar = s * d / (d + 27), up = Math.max(4, (y0 - top) / (s - sFar));
    view.hall = { s: s, d: d, ax: L + room / 2, ay: y0, xc: (wide ? -room * 0.05 : 0) / s, yc: -up, k: 1.5 };
    const side = wide ? 384 : 0, left = wide ? 372 : 38, ps = Math.min((W - left - side - (wide ? 0 : 4)) / units, 70);
    const pTop = wide ? 86 : 10, py = base - 1.2 * ps, q = st ? (st.range.e - st.range.s) / 15 : 18;
    view.plan = { s: ps, d: 40, ax: left + (W - left - side - (wide ? 0 : 4)) / 2, ay: py, xc: 0, yc: 0, k: Math.max(0.3, Math.min(2.2, (py - 1.15 * ps - pTop) / ps / q)) };
  }
  let cam = null;
  function aim() {
    const p = now.p, a = view.hall, b = view.plan, v = {};
    Object.keys(a).forEach(function (key) { v[key] = mix(a[key], b[key], p); });
    const th = p * PI / 2, sn = Math.sin(th), cs = Math.cos(th), f = v.s * v.d;
    const px = v.ax - v.s * v.xc, py = v.ay + v.s * v.yc, near = 0.5, u = near / f;
    camera.rotation.x = -th;
    camera.position.set(-v.xc, -cs * v.yc + sn * v.d, sn * v.yc + cs * v.d);
    camera.updateMatrixWorld();
    camera.projectionMatrix.makePerspective(-px * u, (W - px) * u, py * u, -(H - py) * u, near, 160);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    cam = { f: f, px: px, py: py, sn: sn, cs: cs, k: v.k };
  }
  const zOf = function (t) { return EDGE - (t - origin()) * cam.k / 15; };
  const origin = function () { return mix(now.ph, st.range.s, now.p); };
  const q = new THREE.Vector3();
  function screen(x, y, z) { q.set(x, y, z).project(camera); return [(q.x + 1) / 2 * W, (1 - q.y) / 2 * H]; }

  function pick(x, y) {
    if (!cam || !st) return null;
    const dx = (x - cam.px) / cam.f, dy = -(y - cam.py) / cam.f;
    const dirY = cam.cs * dy - cam.sn, dirZ = -cam.sn * dy - cam.cs;
    if (dirY >= -0.01) return null;
    const t = (0.25 - camera.position.y) / dirY, wx = camera.position.x + dx * t, wz = camera.position.z + dirZ * t;
    const code = CODES.find(function (c) { return lanes[c].v > 0.5 && Math.abs(lanes[c].x - wx) < LW / 2; });
    if (!code || wz > 1.4) return null;
    const min = origin() - (wz - EDGE) / cam.k * 15;
    return { code: code, min: wz > EDGE ? st.ph : min, podium: wz > EDGE, side: (wx - lanes[code].x) / 1.92 + 0.5 };
  }

  // ---------- loop: draws only while something moves ----------
  function step(ts) {
    const dt = Math.min(0.05, (ts - lastTs) / 1000 || 0.016); lastTs = ts;
    const ease = function (v, to, rate) { if (calm.matches || Math.abs(to - v) < 0.0008 * Math.max(1, Math.abs(to))) return to; moving = true; return v + (to - v) * (1 - Math.exp(-dt * rate)); };
    let moving = false, lanesMoved = false;
    const shown = CODES.filter(function (c) { return !st.shown.size || st.shown.has(c); });
    now.p = ease(now.p, st.view === "plan" ? 1 : 0, 5);
    now.n = ease(now.n, shown.length, 6);
    now.ph = now.ph == null ? st.ph : ease(now.ph, st.ph, 9);
    if (Math.abs(now.ph - st.ph) < 0.02) now.ph = st.ph;
    CODES.forEach(function (c) {
      const L = lanes[c], i = shown.indexOf(c), nv = ease(L.v, i < 0 ? 0 : 1, 9), nx = i < 0 ? L.x : ease(L.x, (i - (shown.length - 1) / 2) * LW, 7);
      if (nv !== L.v || nx !== L.x) lanesMoved = true;
      L.v = nv; L.x = nx;
    });
    if (rise < 1) { rise = calm.matches ? 1 : Math.min(1, rise + dt / 1.1); moving = moving || rise < 1; }
    const athletes = !calm.matches && now.p < 0.5 && CODES.some(function (c) { return lanes[c].who && lanes[c].v > 0.5; });
    if (moving || lanesMoved || !athletes || ts - lastDraw > 30) { draw(ts, lanesMoved); lastDraw = ts; }
    if ((moving || athletes) && !document.hidden) requestAnimationFrame(step); else running = false;
  }
  function kick() { if (!running && st && renderer) { running = true; lastTs = performance.now(); requestAnimationFrame(step); } }

  function draw(ts, lanesMoved) {
    measure(); aim();
    if (lanesMoved || !arcsG.children.length) buildArcs();
    timeG.scale.z = cam.k / kBuilt;
    timeG.position.z = zOf(st.range.s);
    U.uWin.value.x = zOf(st.win.s); U.uWin.value.y = zOf(st.win.e);
    CODES.forEach(function (c) {
      const L = lanes[c], on = L.v > 0.01;
      L.g.visible = L.strip.visible = on;
      if (!on) return;
      L.g.position.x = L.strip.position.x = L.x;
      L.g.scale.setScalar(L.v); L.strip.scale.x = L.v;
      L.podium.material.color.set(C[st.status[c].kind === "free" ? "tile" : st.status[c].kind]);
      L.floor.material.color.set(st.sel === c ? C.sel : C.tile);
      L.mats.children.forEach(function (m) {
        const u = Math.max(0, Math.min(1, rise * 2 - m.userData.at)), o = 1 - Math.pow(1 - u, 3);
        m.scale.y = Math.max(0.001, o); m.visible = zOf(m.userData.end) < EDGE;
      });
      const mine = st.status[c].kind === "mine" && now.p < 0.5;
      if (mine && !L.who) { L.who = gymnast(); L.rig.add(L.who.wrap); }
      if (!mine && L.who) {
        L.rig.remove(L.who.wrap); L.who = null;
        if (L.rings) L.rings.forEach(function (r) { r.ring.position.set(r.k * 0.27, 1.5, 0); setRod(r.cord, V(r.k * 0.27, 2.5, 0), V(r.k * 0.27, 1.6, 0)); });
      }
      if (L.who) L.move(L.who, calm.matches ? 1.35 : ts / 1000 + L.x * 0.4, L);
    });
    arcsG.children.forEach(function (m) { m.visible = zOf(m.userData.min) < EDGE - 0.1; });
    arcsG.scale.y = 1 - now.p * 0.85; arcsG.position.y = now.p * 0.3;
    headLine.visible = now.p > 0.4;
    headLine.scale.x = now.n * LW; headLine.position.z = zOf(now.ph);
    renderer.render(scene, camera);

    const spots = {}, half = now.n * LW / 2;
    CODES.forEach(function (c) { const L = lanes[c]; spots[c] = { x: screen(L.x, 0, 1.2)[0], y: screen(L.x, 0, 1.2)[1], w: LW * mix(view.hall.s, view.plan.s, now.p), on: L.v }; });
    const hours = [];
    for (let t = Math.ceil(st.range.s / 60) * 60; t <= st.range.e; t += 60) {
      const z = zOf(t);
      if (z > EDGE - 1.2 * (1 - now.p)) continue;
      const p = screen(-half - 0.1, 0, z);
      hours.push({ t: t, x: p[0], y: p[1], dim: t < st.win.s || t > st.win.e });
    }
    onFrame(spots, hours, W);
  }

  return {
    init: function (el, cv, cb) {
      box = el; canvas = cv; onFrame = cb;
      renderer = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
      renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
      camera = new THREE.PerspectiveCamera();
      camera.matrixAutoUpdate = true;
      const fit = function () {
        renderer.setPixelRatio(Math.min(2, devicePixelRatio));
        renderer.setSize(box.clientWidth, box.clientHeight, false);
        if (st) Hall.update(st);
      };
      new ResizeObserver(fit).observe(el);
      document.addEventListener("visibilitychange", kick);
      calm.addEventListener("change", kick);
      fit();
    },
    update: function (next) {
      if (!renderer) return;
      const first = !st;
      st = next;
      if (first) { now.p = st.view === "plan" ? 1 : 0; now.n = st.shown.size || 9; now.ph = st.ph; }
      const th = document.documentElement.dataset.theme + css("--bg");
      if (!scene || build.th !== th) { build(); build.th = th; builtKey = ""; }
      const keep = now.n; now.n = st.shown.size || 9; measure(); now.n = keep;
      const k = view[st.view === "plan" ? "plan" : "hall"].k;
      const day = st.dayKey + "|" + st.range.s + "-" + st.range.e, key = [day, st.view, W, H, st.shown.size].join("|");
      if (key !== builtKey) {
        if (build.day !== day) { rise = 0; now.ph = st.ph; }
        build.day = day; builtKey = key; kBuilt = k;
        buildDay(); clear(arcsG);
      }
      kick();
    },
    pick: pick,
  };
})();
