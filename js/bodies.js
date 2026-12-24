// The Earth, its air and lights, Mars, the stars and the satellite.
import * as THREE from '../vendor/three.module.js';

export const R = 100; // Earth radius in scene units
export const direction = (lat, lon) => {
  const a = lat * Math.PI / 180, o = lon * Math.PI / 180;
  return new THREE.Vector3(Math.cos(a) * Math.cos(o), Math.sin(a), -Math.cos(a) * Math.sin(o));
};
export const DC = { lat: 38.8899, lon: -77.0365 };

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

const air = /* glsl */`
// Colour of the air above a point, given how high the sun stands there.
vec3 airColor(float sun, float height){
  float day = smoothstep(-.1, .22, sun);
  float dusk = smoothstep(-.3, -.04, sun) * (1. - smoothstep(-.02, .3, sun));
  vec3 c = vec3(.24, .5, 1.) * day * 1.15;
  c += mix(vec3(1., .42, .14), vec3(.16, .34, .85), smoothstep(0., .5, height)) * dusk * .75;
  return c + vec3(.05, .13, .24) * .55;
}
`;

// Longitude and latitude of a direction as map coordinates
const mapAt = /* glsl */`
vec2 mapAt(vec3 n){ return vec2(atan(-n.z, n.x) / 6.2831853 + .5, asin(clamp(n.y, -1., 1.)) / 3.14159265 + .5); }
`;

const clouds = /* glsl */`
uniform float time; uniform sampler2D cloudMap;
${mapAt}
float cloudCover(vec3 n){
  float t = time * .0016;
  return texture2D(cloudMap, mapAt(vec3(n.x * cos(t) - n.z * sin(t), n.y, n.x * sin(t) + n.z * cos(t)))).r;
}
`;

// Runs `float value(vec3 p)` once for every direction and keeps the answers in a map, instead of for every pixel of every frame.
async function paintMap(renderer, type, value) {
  const target = new THREE.WebGLRenderTarget(4096, 2048, { format: THREE.RedFormat, type, depthBuffer: false, wrapS: THREE.RepeatWrapping });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 at; void main(){ at = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: /* glsl */`
varying vec2 at;
${noise}${value}
void main(){
  float lon = at.x * 3.14159265, lat = at.y * 1.57079633;
  gl_FragColor = vec4(value(vec3(cos(lat) * cos(lon), sin(lat), -cos(lat) * sin(lon))));
}` }));
  quad.frustumCulled = false;
  const camera = new THREE.Camera();
  renderer.setRenderTarget(target);
  const compiled = renderer.compileAsync(quad, camera);
  renderer.setRenderTarget(null);
  await compiled;
  renderer.setRenderTarget(target);
  renderer.render(quad, camera);
  renderer.setRenderTarget(null);
  quad.geometry.dispose();
  quad.material.dispose();
  return target.texture;
}

export const paintClouds = (renderer) => paintMap(renderer, THREE.UnsignedByteType, /* glsl */`
float value(vec3 p){
  vec3 q = p * 5.; q.y *= 1.7;
  vec3 warp = vec3(fbm(q + 3.1, 3), fbm(q + 17.7, 3), fbm(q + 41.3, 3)) - .45;
  float broad = fbm(p * 3.2 + warp * 1.6 + 5., 3);
  float fine = fbm(p * 21. + warp * 7., 6);
  return smoothstep(.5, .86, broad * .75 + fine * .62);
}`);

// The height of the Martian ground
export const paintRelief = (renderer) => paintMap(renderer, THREE.HalfFloatType, /* glsl */`
float crater(vec3 n, vec3 c, float r){
  float d = distance(n, normalize(c)) / r;
  return smoothstep(1.35, 1., d) * smoothstep(.72, 1., d) * .55 - smoothstep(.95, .35, d) * .5;
}
float value(vec3 n){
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
}`);

const globe = /* glsl */`
varying vec3 vPosition;
void main(){ vPosition = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }
`;

export function makeEarth(sun, shared, maps) {
  const uniforms = { ...shared, sun: { value: sun }, dayMap: { value: maps.day }, nightMap: { value: maps.night }, dc: { value: direction(DC.lat, DC.lon) } };
  const earth = new THREE.Mesh(new THREE.SphereGeometry(R, 384, 192), new THREE.ShaderMaterial({
    uniforms, vertexShader: globe, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    fragmentShader: /* glsl */`
uniform sampler2D dayMap, nightMap; uniform vec3 sun, dc; uniform float descent;
varying vec3 vPosition;
${noise}${air}${clouds}
void main(){
  vec3 n = normalize(vPosition), v = normalize(cameraPosition - vPosition);
  vec2 uv = mapAt(n); uv.y = 1. - uv.y; // the photos are stored top row first
  vec3 land = texture2D(dayMap, uv).rgb, dark = texture2D(nightMap, uv).rgb;
  float up = dot(n, sun);
  float day = smoothstep(-.09, .3, up), away = distance(n, dc);
  float cover = cloudCover(n) * (1. - .93 * smoothstep(.2, .05, away)) * (1. - descent);

  vec3 c = land * (day * 1.05 + vec3(.05, .075, .14) * (1. - day));
  c = mix(c, vec3(.92, .95, 1.) * (day * .95 + vec3(.05, .07, .11) * (1. - day)), cover * .86);
  float low = smoothstep(-.12, .02, up) * (1. - smoothstep(.04, .3, up));
  c *= mix(vec3(1.), vec3(1.3, .82, .6), low * .8);
  vec3 h = normalize(sun + v);
  float sea = step(land.r + land.g, land.b * 1.55) * (1. - cover);
  c += vec3(1., .8, .55) * pow(max(dot(n, h), 0.), 90.) * sea * day * .5;

  float glow = clamp((dark.r - .62 * dark.b - .02) * 1.9, 0., 1.);
  glow *= (.62 + .76 * noise(n * 900.)) * (1. - day) * (1. - cover * .8);
  glow *= mix(1., .5, smoothstep(.03, .3, away));
  c += mix(vec3(1., .5, .15), vec3(1., .8, .52), glow) * pow(glow, 1.25) * mix(1., .04, descent);

  float rim = pow(1. - max(dot(n, v), 0.), 3.4);
  c = mix(c, airColor(up, .35), clamp(rim * .9, 0., 1.) * (1. - descent * .85));
  gl_FragColor = vec4(c + grain(gl_FragCoord.xy) / 200., 1.);
}` }));

  const shell = new THREE.Mesh(new THREE.SphereGeometry(R * 1.05, 128, 96), new THREE.ShaderMaterial({
    uniforms, vertexShader: globe, side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    fragmentShader: /* glsl */`
uniform vec3 sun; uniform float descent; varying vec3 vPosition;
${noise}${air}
void main(){
  vec3 d = normalize(vPosition - cameraPosition);
  float along = -dot(cameraPosition, d);
  vec3 p = cameraPosition + d * max(along, 0.);
  float height = max(length(p) - ${R}., 0.);
  float dense = exp(-height / .5) * .95 + exp(-height / 1.5) * .16;
  vec3 c = airColor(dot(normalize(p), sun), height) * dense;
  c *= along > 0. ? 1. : exp(along * .05);
  gl_FragColor = vec4(c * mix(1., .55, descent) + grain(gl_FragCoord.xy) / 255., 1.);
}` }));
  return [earth, shell];
}

// Real city lights: points scattered by the brightness of the night map, sharper than the map can be.
export function makeLights(image, shared) {
  const west = -104, east = -60, south = 17, north = 53, scale = 4096 / 360;
  const w = Math.round((east - west) * scale), h = Math.round((north - south) * scale);
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.drawImage(image, (west + 180) * scale, (90 - north) * scale, w, h, 0, 0, w, h);
  const data = g.getImageData(0, 0, w, h).data;
  const position = [], light = [];
  const dc = direction(DC.lat, DC.lon);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const l = (data[i] - .62 * data[i + 2]) / 255 - .03;
      if (l < .02) continue;
      const lat = north - (y + .5) / scale, lon = west + (x + .5) / scale;
      const near = Math.max(0, 1 - direction(lat, lon).distanceTo(dc) / .06);
      const n = l * (2.6 + near * 10) + Math.random();
      for (let k = 1; k < n; k++) {
        const p = direction(lat + (Math.random() - .5) * 1.7 / scale, lon + (Math.random() - .5) * 1.7 / scale).multiplyScalar(R + .012);
        position.push(p.x, p.y, p.z);
        light.push((.25 + l * 1.1) * (.35 + Math.random() ** 3 * 1.5), Math.random());
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('light', new THREE.Float32BufferAttribute(light, 2));
  return new THREE.Points(geometry, new THREE.ShaderMaterial({
    uniforms: { ...shared, dc: { value: dc } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */`
attribute vec2 light; uniform float pixel, descent; uniform vec3 dc; varying vec4 vColor;
${noise}${clouds}
void main(){
  vec3 n = normalize(position), v = normalize(cameraPosition - position);
  float away = distance(n, dc), cover = cloudCover(n) * (1. - .93 * smoothstep(.2, .05, away)) * (1. - descent);
  vec4 view = modelViewMatrix * vec4(position, 1.);
  float strength = light.x * (1. - cover * .85) * smoothstep(.02, .3, dot(n, v));
  strength *= mix(1.5, .6, smoothstep(.02, .3, away)) * (1. - descent * (1. - .75 * smoothstep(.006, .012, away)));
  strength *= min(1., 60. / -view.z);
  vColor = vec4(mix(vec3(1., .56, .2), vec3(1., .86, .66), light.y * light.y), min(strength, 1.));
  gl_PointSize = pixel * clamp(1.1 + strength * 1.5, 1.2, 3.);
  gl_Position = projectionMatrix * view;
}`,
    fragmentShader: `varying vec4 vColor; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vColor.rgb * vColor.a * smoothstep(1., .15, d), 1.); }`,
  }));
}

export const cityPoints = (geometry, shared) => new THREE.Points(geometry, new THREE.ShaderMaterial({
  uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  vertexShader: /* glsl */`
attribute vec3 color; attribute vec2 light; uniform float pixel, focal, share; varying vec3 vColor;
void main(){
  vec4 view = modelViewMatrix * vec4(position, 1.);
  float size = focal * .0007 * light.x / -view.z;          // the lamp's glow at its true size on screen
  float shown = smoothstep(0., .15, share * 1.15 - light.y); // from far away only a share of the lamps is drawn
  float edge = 1. - smoothstep(28., 43., length(position.xy));
  vColor = color * shown * edge * clamp(.8 + size * .15, 0., 1.) * min(1., .55 + light.x * .4);
  gl_PointSize = shown <= 0. ? 0. : pixel * clamp(size, 2.1, 5.5);
  gl_Position = projectionMatrix * view;
}`,
  fragmentShader: `varying vec3 vColor; void main(){ float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vColor * (smoothstep(1., .0, d) * .55 + smoothstep(.55, .1, d) * .6), 1.); }`,
}));

export function makeStars() {
  const position = [], color = [], size = [];
  for (let i = 0; i < 15000; i++) {
    const z = Math.random() * 2 - 1, a = Math.random() * 6.283, r = Math.sqrt(1 - z * z);
    position.push(r * Math.cos(a) * 2500, z * 2500, r * Math.sin(a) * 2500);
    const b = Math.min(1, .17 + .05 / (Math.random() + .02)), t = Math.random();
    const c = t < .16 ? [1, .82, .64] : t < .36 ? [.72, .82, 1] : [1, .98, .95];
    color.push(...c.map((x) => x * b));
    size.push(1.25 + b * 1.6);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  geometry.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
  return (shared) => {
    const stars = new THREE.Points(geometry, new THREE.ShaderMaterial({
      uniforms: shared, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: `attribute vec3 color; attribute float size; uniform float pixel, descent; varying vec3 vColor;
void main(){ vColor = color * (1. - descent * .7); gl_PointSize = size * pixel; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`,
      fragmentShader: `varying vec3 vColor; void main(){ gl_FragColor = vec4(vColor * smoothstep(1., .1, length(gl_PointCoord - .5) * 2.), 1.); }`,
    }));
    stars.frustumCulled = false;
    return stars;
  };
}

export const makeMars = (sun, relief) => new THREE.Mesh(new THREE.SphereGeometry(1, 128, 96), new THREE.ShaderMaterial({
  uniforms: { sun: { value: sun }, reliefMap: { value: relief } },
  vertexShader: `varying vec3 vPosition, vNormalW, vWorld; void main(){ vPosition = position; vNormalW = mat3(modelMatrix) * position; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
  fragmentShader: /* glsl */`
uniform vec3 sun; uniform sampler2D reliefMap; varying vec3 vPosition, vNormalW, vWorld;
${noise}${mapAt}
float relief(vec3 n){ return texture2D(reliefMap, mapAt(normalize(n))).r; }
void main(){
  vec3 n = normalize(vPosition), w = normalize(vNormalW), v = normalize(cameraPosition - vWorld);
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
  float rim = pow(1. - max(dot(w, v), 0.), 4.);
  c += vec3(.5, .17, .11) * rim * .35 * smoothstep(-.1, .5, dot(w, sun));
  gl_FragColor = vec4(c + grain(gl_FragCoord.xy) / 255., 1.);
}` }));

function drawn(w, h, paint, color = true) {
  const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
  paint(canvas.getContext('2d'), w, h);
  const texture = new THREE.CanvasTexture(canvas);
  if (color) texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

// About 5 units across the panels. Instruments sit on +Z, the reflector hangs below.
export function makeSatellite() {
  const craft = new THREE.Group();
  const add = (geometry, material, x = 0, y = 0, z = 0, parent = craft) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };
  const cells = drawn(1024, 512, (g, w, h) => {
    g.fillStyle = '#0b1c46';
    g.fillRect(0, 0, w, h);
    const nx = 14, ny = 6, cw = w / nx, ch = h / ny;
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      g.fillStyle = `hsl(${219 + Math.random() * 8} ${62 + Math.random() * 10}% ${22 + Math.random() * 6}%)`;
      g.beginPath();
      g.roundRect(i * cw + 2, j * ch + 2, cw - 4, ch - 4, 9);
      g.fill();
      g.fillStyle = 'rgba(190,205,230,.32)';
      for (let k = 1; k < 4; k++) g.fillRect(i * cw + 2, j * ch + k * ch / 4, cw - 4, 1.2);
    }
    g.fillStyle = 'rgba(205,214,228,.75)';
    for (let i = 0; i <= nx; i++) g.fillRect(i * cw - 1, 0, 2, h);
  });
  const foil = drawn(512, 512, (g, w, h) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 700; i++) {
      const x = Math.random() * w, y = Math.random() * h, s = 14 + Math.random() * 46, l = 80 + Math.random() * 110 | 0;
      g.fillStyle = `rgba(${l},${l},${l},.45)`;
      g.beginPath();
      for (let k = 0; k < 4; k++) g.lineTo(x + (Math.random() - .5) * s * 2, y + (Math.random() - .5) * s * 2);
      g.fill();
    }
  }, false);
  const metal = (color, roughness, metalness, extra) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const blanket = metal('#b9bcc0', .5, .4, { bumpMap: foil, bumpScale: 2.2 });
  const plate = metal('#c9ccd0', .5, .35), frame = metal('#8d9299', .4, .8), black = metal('#0d0f12', .55, .3);
  const panel = metal('#d6dae2', .55, .2, { map: cells, side: THREE.FrontSide });
  const backing = metal('#5c6066', .6, .5);

  add(new THREE.BoxGeometry(1, 1.25, 1), blanket);
  for (const y of [-.63, .63]) add(new THREE.BoxGeometry(1.05, .05, 1.05), plate, 0, y);
  for (const x of [-.51, .51]) for (const z of [-.51, .51]) add(new THREE.BoxGeometry(.045, 1.25, .045), frame, x, 0, z);
  add(new THREE.BoxGeometry(.5, .4, .02), plate, -.2, .3, -.51);

  for (const side of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.x = side * .52;
    wing.rotation.x = -.32;
    craft.add(wing);
    const boom = add(new THREE.CylinderGeometry(.028, .028, .36, 12), frame, side * .17, 0, 0, wing);
    boom.rotation.z = Math.PI / 2;
    for (let i = 0; i < 2; i++) {
      const x = side * (.86 + i * 1.06);
      add(new THREE.BoxGeometry(1.03, .94, .025), backing, x, 0, 0, wing);
      add(new THREE.PlaneGeometry(1, .91), panel, x, 0, .0135, wing);
      for (const y of [-.47, .47]) add(new THREE.BoxGeometry(1.05, .025, .045), frame, x, y, 0, wing);
    }
  }

  const dish = (radius, depth, material) => new THREE.Mesh(new THREE.LatheGeometry(Array.from({ length: 20 }, (_, i) => new THREE.Vector2(i / 19 * radius, (i / 19) ** 2 * depth)), 56), material);
  const white = metal('#d9dadb', .55, .1, { side: THREE.DoubleSide });
  const antenna = dish(.36, .12, white);
  antenna.position.set(-.12, .82, -.05);
  antenna.rotation.set(-.5, 0, .55);
  craft.add(antenna);
  add(new THREE.CylinderGeometry(.03, .05, .2, 14), frame, -.05, .73, -.02);
  add(new THREE.CylinderGeometry(.012, .012, .26, 8), frame, 0, .13, 0, antenna);
  add(new THREE.CylinderGeometry(.045, .03, .05, 16), black, 0, .26, 0, antenna);

  // Microwave radiometer: a mesh reflector on an arm, facing its feed horn
  const reflector = dish(.62, .17, metal('#b9a878', .38, .75, { side: THREE.DoubleSide }));
  reflector.position.set(.1, -1.22, .52);
  reflector.rotation.set(-.55, 0, 0);
  craft.add(reflector);
  const ring = add(new THREE.TorusGeometry(.62, .018, 10, 72), frame, 0, .17, 0, reflector);
  ring.rotation.x = Math.PI / 2;
  const arm = add(new THREE.CylinderGeometry(.03, .03, .78, 12), frame, .1, -.9, .22);
  arm.rotation.x = -.62;
  const horn = add(new THREE.CylinderGeometry(.12, .05, .2, 24, 1, true), metal('#d0b98a', .3, .85, { side: THREE.DoubleSide }), .1, -.62, .6);
  horn.rotation.x = Math.PI - .3;

  // Spectrometer: a box with a narrow entrance slit and cooling fins
  add(new THREE.BoxGeometry(.42, .3, .3), plate, .22, .32, .62);
  add(new THREE.BoxGeometry(.26, .07, .012), black, .22, .34, .775);
  add(new THREE.BoxGeometry(.32, .13, .03), frame, .22, .34, .768);
  for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(.012, .28, .26), frame, .45 + i * .025, .32, .62);

  // High-resolution camera: a telescope barrel with a glass front
  const barrel = add(new THREE.CylinderGeometry(.2, .2, .56, 48, 1, true), metal('#e2e3e4', .5, .15, { side: THREE.DoubleSide }), -.2, -.18, .76);
  barrel.rotation.x = Math.PI / 2;
  add(new THREE.TorusGeometry(.2, .022, 12, 56), black, -.2, -.18, 1.04);
  const inside = add(new THREE.CylinderGeometry(.185, .185, .5, 48, 1, true), new THREE.MeshStandardMaterial({ color: '#08090b', side: THREE.BackSide, roughness: .8 }), -.2, -.18, .77);
  inside.rotation.x = Math.PI / 2;
  add(new THREE.CircleGeometry(.18, 48), new THREE.MeshPhysicalMaterial({ color: '#0a1530', roughness: .04, metalness: .3, clearcoat: 1 }), -.2, -.18, .97);
  add(new THREE.CircleGeometry(.06, 32), black, -.2, -.18, .975);

  for (const [x, y] of [[.42, -.52], [-.42, .52]]) add(new THREE.CylinderGeometry(.035, .02, .06, 14), black, x, y, .53).rotation.x = Math.PI / 2;
  craft.userData.instruments = [new THREE.Vector3(.1, -1.1, .6), new THREE.Vector3(.22, .34, .78), new THREE.Vector3(-.2, -.18, 1.04)];
  return craft;
}
