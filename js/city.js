// Washington as points of light. Units are km from the Ellipse, x east, y north, z up.
// Stylised: the rivers, the Beltway and the main avenues are roughly placed, the small streets are generated.
import * as THREE from '../vendor/three.module.js';

const EARTH_KM = 6371;

// Building the scene takes a while. Calling this between steps lets the scene keep moving.
let resumed = 0;
export async function breathe() {
  if (performance.now() - resumed < 12) return;
  await (globalThis.scheduler?.yield ? scheduler.yield() : new Promise((done) => setTimeout(done)));
  resumed = performance.now();
}

// The same numbers every time, so the still picture of the home view matches the live scene
export function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// x, y, width
const potomac = [[-32, 17, .4], [-18.5, 11.7, .4], [-10.7, 8.3, .4], [-7.7, 5.6, .35], [-6.4, 3.9, .3], [-4.6, 1.7, .4], [-2.9, 1.3, .45],
  [-2.1, .35, .55], [-1.4, -.65, .65], [-.3, -1.9, .8], [.8, -3.5, 1.3], [.55, -5.5, 1.5], [.2, -9.4, 1.4], [.4, -12.2, 1.9], [-.3, -17.7, 2], [-6.3, -25.5, 2.8], [-14, -34, 3.2]];
const anacostia = [[.9, -3.4, .9], [2.7, -2.4, .5], [3.6, -1.9, .5], [5.3, -1.3, .45], [6.4, .3, .4], [7, 2.4, .25], [8.4, 4.5, .12]];
const tidalBasin = [[-.32, -.62, .5], [-.05, -.75, .5]];
const waters = [potomac, anacostia, tidalBasin];

const beltway = [[-.3, -10.8], [-5.5, -11.1], [-11.5, -10.5], [-15.7, -4.4], [-16.3, 3.3], [-12.4, 8.7], [-9.8, 12.2], [-5.5, 13.7], [-.3, 12.8],
  [4.9, 14.1], [8.3, 13.3], [13.1, 10.6], [15.3, 5.6], [16.6, 0], [14.4, -5.5], [9.2, -8.3], [4, -10]];
const highways = [
  [[-2.6, .5], [-7, -.4], [-11, .2], [-16, -.5], [-28, -2.5], [-42, -5]],
  [[2.6, -.9], [.9, -1.1], [-1, -2.3], [-3, -4.2], [-6.5, -6.5], [-10.3, -10.3], [-14, -16], [-20, -30]],
  [[-14, 3], [-20, 4.6], [-32, 7]], [[6, 3.5], [11, 9], [16, 19], [20, 30]], [[9, 12.8], [14, 24], [17, 34]],
  [[-7, 13], [-12, 19], [-19, 30]], [[10, 4], [18, 4.2], [34, 6]], [[14.6, -5], [22, -9], [32, -13]], [[3.2, -1.2], [4, -5], [6.4, -9.4], [8, -20]],
];
const avenues = [
  [[.35, .72], [2.1, .22]], [[2.7, -.12], [7.2, -2.2], [12, -4.2]], [[-.35, 1], [-2.3, 1.75]],
  [[7.4, -.9], [2.6, .95], [-.6, 2.2], [-3.6, 5.6], [-7, 8.6]], [[.3, 1.1], [2.4, 2.1], [6, 3.3], [10, 4]], [[-.4, 1.85], [3, 3.3], [7, 6.5], [11, 9]],
  [[-.1, 1.2], [-.6, 2.2], [-2, 4.6], [-2.4, 8], [-3.3, 12.5]], [[.3, 1.3], [1.2, 2.9], [1.3, 8], [.8, 13], [-1, 20]], [[2.6, .3], [6, 2], [9, 3]],
  [[0, 1.1], [0, 11.5]], [[-2.4, 1.6], [-3.2, 4.5], [-5, 8.5], [-6.6, 13], [-10, 20]], [[2.2, .3], [1.2, 2.6]], [[2.3, -.2], [1.6, -1.2]],
  [[2.35, .3], [2.35, 6.5]], [[2.35, -.2], [2.35, -2.2]], [[-1.1, .35], [2.3, .35]], [[-1.1, -.33], [2.3, -.33]],
  [[-1.25, -.1], [-2.2, -.75]], [[-2.9, 1.75], [-2.95, .8]],
  [[-2.2, -.2], [-7, -1.8], [-14, -2], [-25, -2.8]], [[-2, -1.9], [-6, -3.5], [-11, -6], [-17, -9]], [[-1.4, -9], [-7, -5], [-12, -1], [-17, 3.5], [-28, 10]],
  [[-1.1, -3], [-1.4, -9.5], [-4, -16], [-9, -26]], [[-3, .9], [-6.6, -.7], [-11, -.2]], [[-2.4, .3], [-1.7, -.9], [-.7, -2.3], [-.4, -5], [-.9, -9]],
  [[-3.2, 1.1], [-6.8, 3.4], [-11, 7.6], [-15, 9]], [[8, -4], [12, 0], [13, 6], [9, 11]], [[-11, 12], [-3, 11], [4, 10], [11, 7]], [[-16, -6], [-19, 0], [-20, 7]],
];

const curve = (points, closed) => new THREE.CatmullRomCurve3(points.map(([x, y]) => new THREE.Vector3(x, y, 0)), closed, 'centripetal');

function nearWater(x, y, margin) {
  for (const line of waters) {
    for (let i = 1; i < line.length; i++) {
      const [ax, ay, aw] = line[i - 1], [bx, by, bw] = line[i];
      const dx = bx - ax, dy = by - ay;
      const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
      if (Math.hypot(x - ax - t * dx, y - ay - t * dy) < (aw + (bw - aw) * t) / 2 + margin) return true;
    }
  }
  return false;
}

function dark(x, y) {
  if (x > -1.35 && x < 2.25 && y > -.27 && y < .27) return true; // the Mall
  if (Math.hypot(x / .22, (y - .55) / .24) < 1) return true; // the Ellipse and South Lawn
  if (Math.hypot((x + 2.95) / .65, (y + 1.15) / .8) < 1) return true; // the cemetery
  if (y > 1.8 && y < 11 && Math.abs(x + 1.45 - .35 * Math.sin(y * .9)) < .28) return true; // Rock Creek
  if (Math.hypot((x + .35) / .45, (y + 4.2) / 1.25) < 1) return true; // the airfield
  if (Math.hypot((x - 5.4) / .5, (y - 2.6) / .6) < 1) return true;
  return nearWater(x, y, .05);
}

export async function buildCity() {
  const rand = random(38);
  const position = [], color = [], light = [];
  const lamp = (x, y, z, size, white) => {
    position.push(x, y, z - (x * x + y * y) / (2 * EARTH_KM));
    const v = rand();
    if (white) color.push(1, .9 + .06 * v, .76 + .2 * v);
    else color.push(1, .58 + .16 * v, .2 + .2 * v);
    light.push(size * (.55 + rand() * .75), rand());
  };
  const line = (points, step, size, white, closed) => {
    const path = curve(points, closed), length = path.getLength(), n = Math.round(length / step);
    path.arcLengthDivisions = 400;
    for (const { x, y } of path.getSpacedPoints(n)) lamp(x + (rand() - .5) * .03, y + (rand() - .5) * .03, 0, size, rand() < white);
  };
  // Streets of one district, clipped by `inside`. bend > 0 makes them wander like suburban roads.
  const grid = (cx, cy, radius, angle, sx, sy, step, bend, gaps, size, white, inside) => {
    const c = Math.cos(angle), s = Math.sin(angle);
    const block = Math.round(sx / step) || 1;
    const place = (u, v) => {
      const w = bend * Math.sin(v * 2.1 + cx), q = bend * Math.sin(u * 2.4 + cy);
      const x = cx + (u + w) * c - (v + q) * s, y = cy + (u + w) * s + (v + q) * c;
      if (rand() > .08 && inside(x, y) && !dark(x, y)) lamp(x + (rand() - .5) * .012, y + (rand() - .5) * .012, 0, size, rand() < white);
    };
    // Suburban streets have dead ends, so whole blocks of them go missing
    const street = (put) => {
      for (let t = -radius, k = 0, lit = true; t < radius; t += step, k++) {
        if (k % block === 0) lit = rand() > gaps;
        if (lit) put(t);
      }
    };
    for (let u = -radius; u < radius; u += sx) street((v) => place(u, v));
    for (let v = -radius; v < radius; v += sy) street((u) => place(u, v));
  };

  const old = (x, y) => x > -2.2 && x < 6.6 && y > -2.8 && y < 2.75 - Math.max(0, x - 3) * .15 && !(x < -.4 && y < -.2);
  grid(2.2, 0, 4.6, 0, .155, .175, .052, 0, 0, .8, .3, old);

  // Everything else belongs to its nearest district, each with its own street angle.
  const cells = [];
  for (let gx = -40; gx <= 40; gx += 2.6) {
    for (let gy = -36; gy <= 36; gy += 2.6) {
      const x = gx + (rand() - .5) * 2, y = gy + (rand() - .5) * 2;
      cells.push([x, y, Math.hypot(x, y)]);
    }
  }
  for (const cell of cells) {
    const [cx, cy, r] = cell;
    if (r > 40 || (r > 20 && rand() < (r - 20) / 26) || (r > 7 && rand() < .12)) continue;
    await breathe();
    // No street of this district reaches further than 3.7 km, so only cells within twice that can own a point on it
    const rivals = cells.filter((o) => o !== cell && Math.hypot(cx - o[0], cy - o[1]) < 7.5);
    const mine = (x, y) => {
      if (old(x, y)) return false;
      const d = (x - cx) ** 2 + (y - cy) ** 2;
      return !rivals.some((o) => (x - o[0]) ** 2 + (y - o[1]) ** 2 < d);
    };
    const close = r < 9, middle = r < 17;
    const gap = (close ? .26 : middle ? .42 : .7) * (.8 + rand() * .6);
    grid(cx, cy, 2.3, close && cx > 0 ? (rand() - .5) * .15 : rand() * 1.57, gap, gap * 1.25, close ? .078 : middle ? .11 : .17, close ? .03 : .2, close ? .1 : middle ? .34 : .46, (close ? .5 : .36) + rand() * .4, .12, mine);
  }

  await breathe();
  for (const road of highways) line(road, .055, 1.15, .1);
  line(beltway, .042, 1.35, .12, true);
  for (const road of avenues) line(road, .05, 1.1, .2);

  // Lit windows: downtown, Rosslyn, Ballston, Crystal City, Tysons, Bethesda, Silver Spring, old Alexandria
  for (const [x, y, spread, height, count] of [[.2, 1.7, .9, .04, 2600], [-2.95, .55, .22, .11, 420], [-6.4, -.8, .35, .08, 420], [-1.35, -3.6, .3, .07, 360],
    [-16.8, 3.2, .8, .1, 520], [-5.4, 10.4, .4, .08, 260], [.7, 11.6, .4, .07, 240], [-1.2, -9.4, .5, .02, 300]]) {
    for (let i = 0; i < count; i++) {
      const a = rand() * 6.283, q = spread * Math.sqrt(-Math.log(1 - rand() * .97)) * .7;
      const px = x + Math.cos(a) * q, py = y + Math.sin(a) * q;
      if (!dark(px, py)) lamp(px, py, rand() * height, .5, rand() < .55);
    }
  }

  // The Mall: Capitol dome, Washington Monument, Lincoln and Jefferson memorials, paths along the grass
  const round = (x, y, z, radius, n) => { for (let i = 0; i < n; i++) lamp(x + Math.cos(i / n * 6.283) * radius, y + Math.sin(i / n * 6.283) * radius, z, .26, true); };
  for (let i = 0; i < 7; i++) round(2.42, 0, .034 + i * .008, .032 * Math.sqrt(1 - (i / 7) ** 2), 22 - i * 2);
  for (const z of [.004, .013, .022]) for (let y = -.11; y <= .11; y += .009) for (const x of [2.39, 2.45]) lamp(x, y, z, .24, true);
  for (let i = 0; i < 60; i++) lamp(.09, -.02, i / 60 * .169, .3, true);
  round(.09, -.02, 0, .07, 24);
  for (const z of [.003, .012, .021]) for (let i = 0; i <= 11; i++) for (const side of [-1, 1]) { lamp(-1.19 + side * .018, -.02 + (i / 11 - .5) * .058, z, .24, true); }
  for (let i = 0; i < 5; i++) round(.03, -.98, .003 + i * .008, i < 3 ? .026 : .02 - (i - 3) * .008, 18);
  for (let x = -1; x < 2.2; x += .075) for (const y of [-.12, .1]) lamp(x, y, 0, .3, true);
  // Runway edges
  for (let t = 0; t < 1; t += .025) for (const side of [-.03, .03]) lamp(-.45 + t * .25 + side, -3.4 - t * 1.7, 0, .45, true);

  // Sorted by when they appear on the way down, so the scene can draw only the first part of the list
  const order = Array.from({ length: light.length / 2 }, (_, i) => i).sort((a, b) => light[a * 2 + 1] - light[b * 2 + 1]);
  const sorted = (from, size) => new THREE.Float32BufferAttribute(order.flatMap((i) => from.slice(i * size, i * size + size)), size);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', sorted(position, 3));
  await breathe();
  geometry.setAttribute('color', sorted(color, 3));
  geometry.setAttribute('light', sorted(light, 2));

  // Cars: white one way, red the other
  const roads = [curve(beltway, true), ...[...highways.slice(0, 4), ...avenues.slice(0, 7), ...avenues.slice(19, 23)].map((road) => curve(road))];
  const cars = Array.from({ length: 420 }, (_, i) => {
    const road = roads[i % 5 < 2 ? 0 : Math.floor(rand() * roads.length)];
    return { road, at: rand(), way: i % 2 ? 1 : -1, speed: (.022 + rand() * .012) / road.getLength() };
  });
  const carGeometry = new THREE.BufferGeometry();
  carGeometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(cars.length * 3), 3));
  carGeometry.setAttribute('color', new THREE.Float32BufferAttribute(cars.flatMap((car) => (car.way > 0 ? [1, .95, .85] : [1, .16, .08])), 3));
  carGeometry.setAttribute('light', new THREE.Float32BufferAttribute(cars.flatMap(() => [1.25, 0]), 2));
  const point = new THREE.Vector3();
  const moveCars = (time) => {
    const p = carGeometry.attributes.position;
    cars.forEach((car, i) => {
      car.road.getPointAt((((car.at + car.way * car.speed * time) % 1) + 1) % 1, point);
      p.setXYZ(i, point.x + car.way * .012, point.y, .004 - (point.x ** 2 + point.y ** 2) / (2 * EARTH_KM));
    });
    p.needsUpdate = true;
  };

  const rings = new THREE.RingGeometry(0, 44, 96, 40);
  for (let i = 0; i < rings.attributes.position.count; i++) {
    const x = rings.attributes.position.getX(i), y = rings.attributes.position.getY(i);
    rings.attributes.position.setZ(i, -(x * x + y * y) / (2 * EARTH_KM) - .02);
  }

  return { geometry, carGeometry, moveCars, ground: rings, groundTexture: await paintGround(position, light) };
}

// Soft light spilling onto the ground (brightness only), with the rivers left dark.
async function paintGround(position, light) {
  const span = 88, size = 2048;
  const at = (x, y) => [(x / span + .5) * size, (.5 - y / span) * size];
  const paper = () => {
    const canvas = new OffscreenCanvas(size, size);
    const g = canvas.getContext('2d');
    g.fillStyle = '#000';
    g.fillRect(0, 0, size, size);
    return [canvas, g];
  };
  const [dots, d] = paper(), [canvas, g] = paper();
  d.globalCompositeOperation = 'lighter';
  d.fillStyle = '#fff';
  for (let i = 0, n = 0; i < position.length; i += 3, n += 2) {
    const [x, y] = at(position[i], position[i + 1]);
    d.globalAlpha = .16 * light[n];
    d.fillRect(x - 1.5, y - 1.5, 3, 3);
    if (n % 4000 === 0) await breathe();
  }
  g.globalCompositeOperation = 'lighter';
  for (const [blur, alpha] of [[2, .3], [9, .45], [34, .4]]) {
    g.filter = `blur(${blur}px)`;
    g.globalAlpha = alpha;
    g.drawImage(dots, 0, 0);
  }
  g.globalAlpha = 1;
  g.globalCompositeOperation = 'source-over';
  g.filter = 'blur(1.5px)';
  g.lineCap = 'round';
  for (const water of waters) {
    for (let i = 1; i < water.length; i++) {
      const [ax, ay, aw] = water[i - 1], [bx, by, bw] = water[i];
      for (let t = 0; t < 1; t += .1) {
        g.lineWidth = Math.max(3, (aw + (bw - aw) * t) / span * size);
        g.beginPath();
        g.moveTo(...at(ax + (bx - ax) * t, ay + (by - ay) * t));
        g.lineTo(...at(ax + (bx - ax) * (t + .1), ay + (by - ay) * (t + .1)));
        g.stroke();
      }
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  return texture;
}
