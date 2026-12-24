// Makes the picture files the scene loads. Run it only after changing how something looks:
// start serve.mjs and open http://127.0.0.1:4322/tools/bake.html, then move the downloads to the paths in their names.
import * as THREE from '../vendor/three.module.js';
import { createScene } from '../js/scene.js';

const noise = /* glsl */`
// Whole-number hash: the usual fract() version tears along cell edges on some GPUs
float hash(vec3 p){ uvec3 q = uvec3(ivec3(p)) * uvec3(1597334673u, 3812015801u, 2798796415u); return float((q.x ^ q.y ^ q.z) * 1597334673u) / 4294967295.; }
float noise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * f * (f * (f * 6. - 15.) + 10.);
  return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
float fbm(vec3 p, int octaves){
  float a = .5, s = 0.;
  for (int i = 0; i < octaves; i++) { s += a * noise(p); p = p.yzx * 2.03 + 11.7; a *= .5; }
  return s;
}
float grain(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453) - .5; }
`;

const clouds = /* glsl */`
float cover(vec3 p){
  vec3 q = p * 5.; q.y *= 1.7;
  vec3 warp = vec3(fbm(q + 3.1, 3), fbm(q + 17.7, 3), fbm(q + 41.3, 3)) - .45;
  float broad = fbm(p * 3.2 + warp * 1.6 + 5., 3);
  float fine = fbm(p * 21. + warp * 7., 6);
  return smoothstep(.5, .86, broad * .75 + fine * .62);
}
vec3 value(vec3 n){ return vec3(cover(n)); }`;

const ground = /* glsl */`
uniform mat3 turn; uniform vec3 sun;
float crater(vec3 n, vec3 c, float r){
  float d = distance(n, normalize(c)) / r;
  return smoothstep(1.35, 1., d) * smoothstep(.72, 1., d) * .55 - smoothstep(.95, .35, d) * .5;
}
float relief(vec3 n){
  float h = fbm(n * 7. + fbm(n * 3., 3) * 1.4, 7) * 1.5;
  h += crater(n, vec3(.35, -.32, .88), .15) + crater(n, vec3(-.28, .3, .9), .085) + crater(n, vec3(.62, .22, .74), .07);
  h += crater(n, vec3(-.55, -.42, .72), .11) + crater(n, vec3(.05, -.62, .78), .06) + crater(n, vec3(.1, .52, .85), .05);
  vec3 cell = floor(n * 11.), f = fract(n * 11.);
  vec3 o = vec3(hash(cell), hash(cell + 7.), hash(cell + 13.)) * .5 + .25;
  float d = distance(f, o) / (.1 + .16 * hash(cell + 29.));
  h += (smoothstep(1.35, 1., d) * smoothstep(.7, 1., d) * .3 - smoothstep(.95, .3, d) * .25) * step(.55, hash(cell + 3.));
  float canyon = abs(n.y + .1 + .05 * sin(n.x * 7.) + (fbm(n * 9., 4) - .5) * .12);
  h -= smoothstep(.035, 0., canyon) * smoothstep(.62, .3, abs(n.x + .08)) * step(0., n.z) * .95;
  return h;
}
vec3 value(vec3 n){
  vec3 w = normalize(turn * n);
  float h = relief(n), e = .006;
  vec3 slope = vec3(relief(n + vec3(e,0,0)), relief(n + vec3(0,e,0)), relief(n + vec3(0,0,e))) - h;
  vec3 bent = normalize(w - (slope - n * dot(slope, n)) / e * .036);
  float broad = fbm(n * 1.9 + fbm(n * 4., 4) * .9 + 2.3, 5);
  float fine = fbm(n * 26., 4);
  vec3 c = mix(vec3(.46, .125, .075), vec3(.15, .05, .045), smoothstep(.44, .62, broad + (fine - .5) * .22));
  c = mix(c, vec3(.56, .2, .125), smoothstep(.5, .3, broad) * .55) * (.72 + .5 * fine);
  float ice = smoothstep(.865, .9, n.y + (fbm(n * 12., 4) - .5) * .11);
  c = mix(c, vec3(.86, .82, .78), ice);
  float light = max(dot(bent, sun), 0.) * smoothstep(-.12, .22, dot(w, sun));
  c = c * (light * 1.4 + .022);
  return c;
}`;

const save = (canvas, quality) => canvas.convertToBlob({ type: 'image/webp', quality });

// Runs `vec3 value(vec3 n)` for every direction and draws it as a longitude and latitude map
async function map(value, uniforms = {}, quality = .9) {
  const canvas = new OffscreenCanvas(4096, 2048);
  const renderer = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true });
  renderer.setSize(4096, 2048, false);
  renderer.render(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms, depthTest: false,
    vertexShader: 'varying vec2 at; void main(){ at = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `varying vec2 at;
${noise}${value}
void main(){
  float lon = at.x * 3.14159265, lat = at.y * 1.57079633;
  gl_FragColor = vec4(value(vec3(cos(lat) * cos(lon), sin(lat), -cos(lat) * sin(lon))), 1.);
}`,
  })), new THREE.Camera());
  const blob = await save(canvas, quality);
  renderer.dispose();
  return blob;
}

// What the satellite's metal reflects, blurred for each roughness by three.js, then halved in size
function reflections(renderer) {
  const room = new THREE.Scene();
  const wall = (color, x, y, z, s) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(s, 24, 16), new THREE.MeshBasicMaterial({ color }));
    m.position.set(x, y, z);
    room.add(m);
  };
  room.background = new THREE.Color('#05070a');
  wall(new THREE.Color(6, 5.4, 4.6), -7, 3, 4, 2);
  wall(new THREE.Color(.16, .28, .46), 0, -11, 0, 8);
  wall(new THREE.Color(.5, .55, .62), 6, 5, 6, 2);
  const target = new THREE.PMREMGenerator(renderer).fromScene(room, .04);
  const gl = renderer.getContext(), texture = renderer.properties.get(target.texture).__webglTexture;
  const frame = gl.createFramebuffer(), out = [];
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  for (let level = 0; level < 6; level++) {
    const size = 256 >> level, half = size / 2, from = new Float32Array(size * size * 4);
    for (let face = 0; face < 6; face++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + face, texture, level);
      gl.readPixels(0, 0, size, size, gl.RGBA, gl.FLOAT, from);
      for (let y = 0; y < half; y++) for (let x = 0; x < half; x++) for (let c = 0; c < 4; c++) {
        const i = (y * 2 * size + x * 2) * 4 + c;
        out.push(THREE.DataUtils.toHalfFloat((from[i] + from[i + 4] + from[i + size * 4] + from[i + size * 4 + 4]) / 4));
      }
    }
  }
  renderer.resetState();
  return new Blob([new Uint16Array(out)]);
}

// Still pictures of the home view: the sky and Earth, and the satellite and Mars on their own.
// css/site.css puts them where the scene will.
async function still(name, width, height, ratio, files, report) {
  const canvas = new OffscreenCanvas(1, 1);
  let last;
  const { parts, addCity } = await createScene(canvas, { view: { width, height, ratio, calm: true }, onFrame: (frame) => { last = frame; }, gl: { alpha: true, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: false } });
  await addCity();
  const { scene, craft, mars, draw, renderer } = parts;
  const shown = (keep) => { for (const thing of scene.children) thing.visible = thing.isLight || keep(thing); };
  const shoot = (thing) => {
    // draw() sets these two itself
    const things = [craft, mars], scales = things.map((t) => t.scale.x);
    for (const t of things) if (thing ? t !== thing : true) t.scale.setScalar(1e-6);
    draw();
    things.forEach((t, i) => t.scale.setScalar(scales[i]));
  };
  shown(() => true);
  shoot(null);
  files[`assets/home${name}.webp`] = await save(canvas, .86);
  renderer.setClearColor(0, 0);
  for (const [thing, key, share] of [[craft, 'satellite', .36], [mars, 'mars', .2]]) {
    shown((t) => t === thing || t === craft || t === mars);
    shoot(thing);
    const box = Math.round(height * ratio * share), cut = new OffscreenCanvas(box, box), p = last.points[key];
    cut.getContext('2d').drawImage(canvas, Math.round(p.x * ratio - box / 2), Math.round(p.y * ratio - box / 2), box, box, 0, 0, box, box);
    files[`assets/${key}${name}.webp`] = await save(cut, .92);
  }
  report.push([name || 'wide', width, height, last.points]);
}

export async function maps() {
  const renderer = new THREE.WebGLRenderer({ canvas: new OffscreenCanvas(1, 1) });
  return { files: { 'assets/earth/clouds.webp': await map(clouds), 'assets/reflections.bin': reflections(renderer) } };
}

// Lit the way the home view turns it. The scene has to start for that, so any mars.webp must exist.
export async function mars() {
  const { parts } = await createScene(new OffscreenCanvas(1, 1), { view: { width: 1600, height: 800, ratio: 1, calm: true }, onFrame() {} });
  const turn = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(parts.mars.quaternion));
  return { files: { 'assets/mars.webp': await map(ground, { turn: { value: turn }, sun: { value: parts.sun } }, .92) } };
}

export async function stills() {
  const files = {}, report = [];
  await still('', 1920, 800, 1.5, files, report);
  await still('-low', 1200, 600, 1.5, files, report);
  await still('-tall', 720, 800, 1.75, files, report);
  return { files, report };
}
