// One continuous scene from orbit down to street level. Places are camera poses; flights run between them.
// Runs in a worker (scene-worker.js), so nothing here can touch the page.
import * as THREE from '../vendor/three.module.js';
import { R, DC, direction, makeEarth, makeLights, makeStars, makeMars, makeSatellite, cityPoints } from './bodies.js';
import { buildCity, breathe } from './city.js';

const KM = 1 / 63.71;
const rad = Math.PI / 180;
const Y = new THREE.Vector3(0, 1, 0);

// Local east, north and up at a point on the globe
function compass(lat, lon) {
  const up = direction(lat, lon);
  const east = new THREE.Vector3().crossVectors(Y, up).normalize();
  return { up, east, north: new THREE.Vector3().crossVectors(up, east) };
}
// Camera turned to a heading (clockwise from north) and pitched down, in degrees
function facing({ up, east, north }, heading, pitch) {
  const level = north.clone().multiplyScalar(Math.cos(heading * rad)).addScaledVector(east, Math.sin(heading * rad));
  const forward = level.multiplyScalar(Math.cos(pitch * rad)).addScaledVector(up, -Math.sin(pitch * rad));
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(new THREE.Vector3(), forward, up));
}

// A reflection map made ahead by tools/bake.js: 128 pixel cube faces and their blurred copies, half floats
async function loadReflections() {
  const data = new Uint16Array(await (await fetch(asset('reflections.bin'))).arrayBuffer());
  let at = 0;
  const levels = [128, 64, 32, 16, 8, 4].map((size) => Array.from({ length: 6 }, () => {
    return new THREE.DataTexture(data.subarray(at, at += size * size * 4), size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  }));
  const map = new THREE.CubeTexture(levels[0], THREE.CubeReflectionMapping, undefined, undefined, THREE.LinearFilter, THREE.LinearMipmapLinearFilter, THREE.RGBAFormat, THREE.HalfFloatType);
  map.mipmaps = levels.slice(1).map((image) => ({ image }));
  map.generateMipmaps = false;
  map.flipY = false;
  map.isPMREMTexture = map.isRenderTargetTexture = true;
  map.needsUpdate = true;
  return map;
}

const asset = (name) => new URL(`../assets/${name}`, import.meta.url).href;

export async function createScene(canvas, { view, onFrame, gl }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: true, ...gl });
  renderer.setPixelRatio(Math.min(view.ratio, 1.5));
  renderer.setClearColor('#010204');
  const loader = new THREE.ImageBitmapLoader();
  const picture = async (name) => {
    const map = new THREE.Texture(await loader.loadAsync(asset(name)));
    map.anisotropy = 8;
    map.flipY = false;
    map.needsUpdate = true;
    return map;
  };
  const [day, night, clouds, ground, reflections] = await Promise.all([...['earth/day.jpg', 'earth/night.jpg', 'earth/clouds.webp', 'mars.webp'].map(picture), loadReflections()]);
  for (const map of [clouds, ground]) {
    map.wrapS = THREE.RepeatWrapping;
    map.generateMipmaps = false;
    map.minFilter = THREE.LinearFilter;
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 6000);
  const here = compass(DC.lat, DC.lon);
  // Just after sunset in Washington, the last light in the west
  const sun = here.east.clone().multiplyScalar(-Math.cos(-21 * rad) * Math.cos(-6 * rad))
    .addScaledVector(here.north, Math.cos(-21 * rad) * Math.sin(-6 * rad)).addScaledVector(here.up, Math.sin(-21 * rad)).normalize();
  const shared = { time: { value: 0 }, descent: { value: 0 }, pixel: { value: renderer.getPixelRatio() }, focal: { value: 1 }, share: { value: 0 }, cloudMap: { value: clouds } };

  scene.add(...makeEarth(sun, shared, { day, night }));
  const lights = makeLights(night.image, shared);
  const stars = makeStars()(shared);
  const mars = makeMars(sun, ground);
  const craft = makeSatellite();
  scene.add(lights, stars, mars, craft);

  const city = new THREE.Group();
  city.matrixAutoUpdate = false;
  city.matrix.makeBasis(here.east, here.north, here.up).scale(new THREE.Vector3(KM, KM, KM)).setPosition(here.up.clone().multiplyScalar(R + .0006));
  scene.add(city);
  let groundMesh, streets, moveCars;
  // Built after the first picture is up. From orbit it is barely a glow.
  async function addCity() {
    const { geometry, carGeometry, moveCars: move, ground, groundTexture } = await buildCity();
    groundMesh = new THREE.Mesh(ground, new THREE.ShaderMaterial({
      uniforms: { ...shared, map: { value: groundTexture } }, transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 at; void main(){ at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D map; uniform float descent; varying vec2 at;
void main(){
  float lit = texture2D(map, at / 88. + .5).r;
  vec3 c = vec3(.012, .016, .024) + mix(vec3(1., .42, .12), vec3(1., .72, .42), lit) * lit * .72;
  gl_FragColor = vec4(c, descent * .96 * (1. - smoothstep(24., 43., length(at))));
}`,
    }));
    streets = cityPoints(geometry, shared);
    const cars = cityPoints(carGeometry, shared);
    cars.frustumCulled = false;
    groundMesh.renderOrder = 1; streets.renderOrder = cars.renderOrder = 2;
    const parts = new THREE.Group().add(groundMesh, streets, cars);
    await breathe();
    renderer.initTexture(groundTexture);
    await renderer.compileAsync(parts, camera, scene);
    move(clock);
    moveCars = move;
    city.add(groundMesh, streets, cars);
    wake();
  }
  const onGround = (x, y) => new THREE.Vector3(x, y, -(x * x + y * y) / 12742).applyMatrix4(new THREE.Matrix4().copy(city.matrix));

  // Sunlight, light from the Earth below, and a small painted surrounding for the metal to reflect
  const sunlight = new THREE.DirectionalLight('#fff3e2', 3.6);
  sunlight.position.copy(here.east).multiplyScalar(-.8).addScaledVector(here.up, .42).addScaledVector(here.north, -.42);
  scene.add(sunlight, new THREE.HemisphereLight('#5a6270', '#4a6a94', .8));
  scene.environment = reflections;
  scene.environmentIntensity = .75;

  const anchors = { mars: mars.position, satellite: craft.position, area: onGround(0, 0), dc: onGround(1.2, -.1), arlington: onGround(-5, -.6), gym: onGround(-20, -4) };
  let poses, { width, height, calm } = view, tall, tan, place = 'home', flight = null, queue = null, covered = false, running = true, last = 0, clock = 0;
  let instrument = -1;

  const ray = ([x, y]) => new THREE.Vector3(x * tan * camera.aspect, y * tan, -1).normalize();
  // A pose that puts `focus` at a spot on screen, a given distance away
  const pose = (focus, distance, spot, q) => ({ focus, q, position: focus.clone().addScaledVector(ray(spot).applyQuaternion(q), -distance) });

  function layout() {
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    tall = camera.aspect < .9;
    camera.fov = tall ? 44 : 34;
    camera.updateProjectionMatrix();
    tan = Math.tan(camera.fov * rad / 2);
    shared.focal.value = height / 2 / tan;
    const short = camera.aspect < 1.45 && !tall;

    // Home: over the Bahamas looking north, the horizon a third of the way up
    const altitude = 21, south = tall ? 19.5 : 18.2;
    const dip = Math.acos(R / (R + altitude)) / rad;
    const base = compass(DC.lat - south, DC.lon + 1);
    const eye = base.up.clone().multiplyScalar(R + altitude);
    const heading = tall ? -5 : -8.5;
    const q = facing(base, heading, dip - Math.atan((tall ? .4 : .33) * tan) / rad);
    const spot = (x, y, distance) => eye.clone().addScaledVector(ray([x, y]).applyQuaternion(q), distance);
    poses = { home: { focus: anchors.area, q, position: eye } };

    // In a low window or on a phone held sideways the text reaches down to the satellite, so it moves to the right
    const low = height < 640 && !tall;
    craft.position.copy(tall ? spot(-.42, -.06, 9) : low ? spot(.68, -.3, 9) : spot(-.5, -.2, 9));
    craft.scale.setScalar(tall ? .27 : .3);
    mars.position.copy(tall ? spot(.52, .12, 400) : spot(.6, .47, 400));
    mars.scale.setScalar(400 * tan * (tall ? .085 : .145));
    mars.quaternion.copy(q).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(.16, -.25, -.36)));

    const side = tall ? [0, .5] : [short ? .5 : .46, 0];
    const span = 5.4 * craft.scale.x;
    poses.satellite = pose(craft.position, span / (2 * tan * camera.aspect * (tall ? .7 : .31)), tall ? [0, .56] : [.45, .06], q.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.02, .32, 0))));
    poses.mars = pose(mars.position, mars.scale.x / (tan * (tall ? .32 : .62)), side, q);
    poses.contact = pose(new THREE.Vector3(), R / (tan * (tall ? .34 : short ? .56 : .66)), tall ? [0, .5] : [short ? .55 : .45, -.02], facing(compass(24, -84), -8, 88));
    poses.city = pose(onGround(-6, 0), (tall ? 52 : 40) * KM, tall ? [0, .05] : [.02, -.06], facing(here, 10, tall ? 50 : 44));
    poses.dc = pose(onGround(1.1, -.02), (tall ? 6.4 : 6) * KM, tall ? [0, .55] : [.52, -.02], facing(here, 58, 30));
    poses.builds = pose(onGround(-3.4, .5), 9 * KM, tall ? [0, .3] : [-.1, 0], facing(here, 82, 34));
    poses.gym = pose(onGround(-20, -4), 11 * KM, tall ? [0, .5] : [-.2, -.1], facing(here, 40, 40));
    if (queue) { place = queue; queue = null; }
    flight = null;
    camera.position.copy(poses[place].position);
    camera.quaternion.copy(poses[place].q);
    wake();
  }

  const depth = { home: 0, satellite: 1, mars: 1, city: 1, contact: 1, dc: 2, builds: 2, gym: 2 };
  const branch = (name) => (depth[name] === 2 ? 'city' : name);

  function begin(to, seconds) {
    const going = depth[to] < depth[place];
    const focus = (going ? flight?.focus ?? poses[place].focus : poses[to].focus).clone();
    const view = (position, q) => {
      const d = focus.clone().sub(position), length = d.length();
      return { q: q.clone(), log: Math.log(length), ray: d.divideScalar(length).applyQuaternion(q.clone().invert()) };
    };
    const ratio = Math.abs(view(camera.position, camera.quaternion).log - view(poses[to].position, poses[to].q).log);
    seconds ??= Math.min(2.2, 1.4 + ratio * .17) * (going ? .78 : 1);
    flight = { focus, from: view(camera.position, camera.quaternion), to: view(poses[to].position, poses[to].q), start: null, seconds, moving: !!flight };
    place = to;
    wake();
    return seconds;
  }

  function go(to, instant) {
    queue = null;
    if (instant || calm) {
      place = to;
      land();
      return 0;
    }
    if (to === place && !flight) return 0;
    if (place !== 'home' && to !== 'home' && branch(to) !== branch(place)) {
      queue = to;
      return begin('home', .95) + 1.9;
    }
    return begin(to);
  }

  function land() {
    flight = null;
    camera.position.copy(poses[place].position);
    camera.quaternion.copy(poses[place].q);
    wake();
  }

  function step(now) {
    flight.start ??= now;
    const t = Math.min(1, (now - flight.start) / 1000 / flight.seconds);
    // A flight that starts while already moving skips the slow start
    const e = flight.moving ? 1 - (1 - t) ** 3 : t * t * t * (t * (t * 6 - 15) + 10);
    const { from, to, focus } = flight;
    camera.quaternion.slerpQuaternions(from.q, to.q, e);
    const d = from.ray.clone().lerp(to.ray, e).normalize().applyQuaternion(camera.quaternion);
    camera.position.copy(focus).addScaledVector(d, -Math.exp(from.log + (to.log - from.log) * e));
    if (t === 1) {
      flight = null;
      if (queue) { const next = queue; queue = null; begin(next); }
    }
  }

  const turns = [new THREE.Euler(-.42, -.45, .06), new THREE.Euler(.3, -.5, .04), new THREE.Euler(.12, -.8, .05)];
  const target = new THREE.Quaternion(), wanted = new THREE.Euler();
  function turnCraft(delta, snap) {
    if (instrument < 0) wanted.set(.34, -.52 + (calm ? 0 : Math.sin(clock * .13) * .24), .2);
    else wanted.copy(turns[instrument]);
    target.copy(poses.satellite.q).multiply(new THREE.Quaternion().setFromEuler(wanted));
    craft.quaternion.slerp(target, snap || calm ? 1 : 1 - Math.exp(-delta * 3.2));
  }

  function draw() {
    const altitude = Math.max(camera.position.length() - R, .001);
    const reach = camera.position.distanceTo(anchors.area);
    const low = Math.min(1, Math.max(0, Math.log(11 / reach) / Math.log(11 / 1.3)));
    shared.descent.value = low * low * (3 - 2 * low);
    shared.share.value = Math.min(1, Math.max(.007, 1.35 * reach ** -1.5));
    shared.time.value = clock;
    camera.near = Math.min(.5, altitude * .05, camera.position.distanceTo(craft.position) * .2);
    camera.updateProjectionMatrix();
    stars.position.copy(camera.position);
    city.visible = reach < 90;
    if (groundMesh) groundMesh.visible = shared.descent.value > 0;
    // Lamps past this share are drawn at no size by the shader; a little spare because the order is random
    if (streets) streets.geometry.setDrawRange(0, Math.ceil(streets.geometry.attributes.position.count * Math.min(1, shared.share.value * 1.15 + .01)));
    // Close in, the flat faces of the globe would poke through the streets
    for (const { material } of city.children) material.depthTest = shared.descent.value === 0;
    craft.visible = camera.position.distanceTo(craft.position) < 60;
    renderer.render(scene, camera);
    onFrame({
      points: Object.fromEntries(Object.keys(anchors).map((name) => [name, project(anchors[name])])),
      ring: project(craft.localToWorld(craft.userData.instruments[Math.max(0, instrument)].clone())),
      radius: { satellite: 2.4 * craft.scale.x / 9 * shared.focal.value * .8, mars: mars.scale.x / 400 * shared.focal.value * 1.05 },
      flying: flight !== null,
    });
  }

  function project(point) {
    const p = point.clone().project(camera);
    return { x: (p.x + 1) / 2 * width, y: (1 - p.y) / 2 * height, ahead: p.z < 1 };
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (!flight && now - last < 32) return; // idle at 30 fps
    const delta = Math.min(.1, (now - last) / 1000);
    last = now;
    if (!calm) clock += delta;
    if (flight) step(now);
    turnCraft(delta);
    if (shared.descent.value > 0) moveCars?.(clock);
    draw();
    if (covered && !flight) running = false;
  }
  function wake() {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  layout();
  turnCraft(0, true);
  await renderer.compileAsync(scene, camera);
  draw();
  running = false;
  wake();

  return {
    go,
    addCity,
    resize(next) { ({ width, height, calm } = next); layout(); },
    cover(on) { covered = on; if (!on) wake(); },
    // Turn the satellite to show one instrument, or -1 to let it drift
    show(index) { instrument = index; wake(); },
    parts: { renderer, scene, camera, craft, mars, sun, draw }, // for tools/bake.js
  };
}
