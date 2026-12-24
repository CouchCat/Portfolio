// One continuous scene from orbit down to street level. Places are camera poses; flights run between them.
import * as THREE from '../vendor/three.module.js';
import { R, DC, direction, makeEarth, makeLights, makeStars, makeMars, makeSatellite, cityPoints, paintClouds, paintRelief } from './bodies.js';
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

export async function createScene(canvas, { onFrame }) {
  // Bitmaps are decoded off the main thread
  const loader = new THREE.ImageBitmapLoader();
  const [day, night] = await Promise.all(['day', 'night'].map(async (name) => new THREE.Texture(await loader.loadAsync(`assets/earth/${name}.jpg`))));
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setClearColor('#010204');
  for (const map of [day, night]) {
    map.anisotropy = 8;
    map.flipY = false;
    map.needsUpdate = true;
    await breathe();
    renderer.initTexture(map);
  }

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, .1, 6000);
  const here = compass(DC.lat, DC.lon);
  // Just after sunset in Washington, the last light in the west
  const sun = here.east.clone().multiplyScalar(-Math.cos(-21 * rad) * Math.cos(-6 * rad))
    .addScaledVector(here.north, Math.cos(-21 * rad) * Math.sin(-6 * rad)).addScaledVector(here.up, Math.sin(-21 * rad)).normalize();
  const shared = { time: { value: 0 }, descent: { value: 0 }, pixel: { value: renderer.getPixelRatio() }, focal: { value: 1 }, share: { value: 0 }, cloudMap: { value: await paintClouds(renderer) } };

  scene.add(...makeEarth(sun, shared, { day, night }));
  await breathe();
  const lights = makeLights(night.image, shared);
  await breathe();
  const stars = makeStars()(shared);
  const mars = makeMars(sun, await paintRelief(renderer));
  const craft = makeSatellite();
  scene.add(lights, stars, mars, craft);

  const city = new THREE.Group();
  const { geometry, carGeometry, moveCars, ground, groundTexture } = await buildCity();
  await breathe();
  renderer.initTexture(groundTexture);
  await breathe();
  const groundMaterial = new THREE.ShaderMaterial({
    uniforms: { ...shared, map: { value: groundTexture } }, transparent: true, depthWrite: false,
    vertexShader: 'varying vec2 at; void main(){ at = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D map; uniform float descent; varying vec2 at;
void main(){
  float lit = texture2D(map, at / 88. + .5).r;
  vec3 c = vec3(.012, .016, .024) + mix(vec3(1., .42, .12), vec3(1., .72, .42), lit) * lit * .72;
  gl_FragColor = vec4(c, descent * .96 * (1. - smoothstep(24., 43., length(at))));
}`,
  });
  const cars = cityPoints(carGeometry, shared);
  cars.frustumCulled = false;
  const streets = cityPoints(geometry, shared), groundMesh = new THREE.Mesh(ground, groundMaterial);
  groundMesh.renderOrder = 1; streets.renderOrder = cars.renderOrder = 2;
  city.add(groundMesh, streets, cars);
  city.matrixAutoUpdate = false;
  city.matrix.makeBasis(here.east, here.north, here.up).scale(new THREE.Vector3(KM, KM, KM)).setPosition(here.up.clone().multiplyScalar(R + .0006));
  scene.add(city);
  const onGround = (x, y) => new THREE.Vector3(x, y, -(x * x + y * y) / 12742).applyMatrix4(new THREE.Matrix4().copy(city.matrix));

  // Sunlight, light from the Earth below, and a small painted surrounding for the metal to reflect
  const sunlight = new THREE.DirectionalLight('#fff3e2', 3.6);
  sunlight.position.copy(here.east).multiplyScalar(-.8).addScaledVector(here.up, .42).addScaledVector(here.north, -.42);
  scene.add(sunlight, new THREE.HemisphereLight('#5a6270', '#4a6a94', .8));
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
  const maker = new THREE.PMREMGenerator(renderer);
  scene.environment = maker.fromScene(room, .04).texture;
  scene.environmentIntensity = .75;
  maker.dispose();
  await renderer.compileAsync(scene, camera);

  const anchors = { mars: mars.position, satellite: craft.position, area: onGround(0, 0), dc: onGround(1.2, -.1), arlington: onGround(-5, -.6), gym: onGround(-20, -4) };
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let poses, width, height, tall, tan, place = 'home', flight = null, queue = null, covered = false, running = false, last = 0, clock = 0;
  let instrument = -1;

  const ray = ([x, y]) => new THREE.Vector3(x * tan * camera.aspect, y * tan, -1).normalize();
  // A pose that puts `focus` at a spot on screen, a given distance away
  const pose = (focus, distance, spot, q) => ({ focus, q, position: focus.clone().addScaledVector(ray(spot).applyQuaternion(q), -distance) });

  function layout() {
    width = innerWidth; height = innerHeight;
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
    if (instant || still.matches) {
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
    if (instrument < 0) wanted.set(.34, -.52 + (still.matches ? 0 : Math.sin(clock * .13) * .24), .2);
    else wanted.copy(turns[instrument]);
    target.copy(poses.satellite.q).multiply(new THREE.Quaternion().setFromEuler(wanted));
    craft.quaternion.slerp(target, snap || still.matches ? 1 : 1 - Math.exp(-delta * 3.2));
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
    groundMesh.visible = shared.descent.value > 0;
    // Lamps past this share are drawn at no size by the shader; a little spare because the order is random
    geometry.setDrawRange(0, Math.ceil(geometry.attributes.position.count * Math.min(1, shared.share.value * 1.15 + .01)));
    // Close in, the flat faces of the globe would poke through the streets
    for (const { material } of [groundMesh, streets, cars]) material.depthTest = shared.descent.value === 0;
    craft.visible = camera.position.distanceTo(craft.position) < 60;
    renderer.render(scene, camera);
    onFrame(project, flight !== null);
  }

  function project(name, offset) {
    const p = (offset ?? anchors[name]).clone().project(camera);
    return { x: (p.x + 1) / 2 * width, y: (1 - p.y) / 2 * height, ahead: p.z < 1 };
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    if (document.hidden || (!flight && now - last < 32)) return; // idle at 30 fps
    const delta = Math.min(.1, (now - last) / 1000);
    last = now;
    if (!still.matches) clock += delta;
    if (flight) step(now);
    turnCraft(delta);
    if (shared.descent.value > 0) moveCars(clock);
    draw();
    if (covered && !flight) running = false;
  }
  function wake() {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  }

  addEventListener('resize', layout);
  layout();
  moveCars(0);
  turnCraft(0, true);
  draw();

  return {
    go,
    cover(on) { covered = on; if (!on) wake(); },
    // Turn the satellite to show one instrument, or -1 to let it drift
    show(index) { instrument = index; wake(); },
    instrumentAt: () => project(null, craft.localToWorld(craft.userData.instruments[Math.max(0, instrument)].clone())),
    // Which clickable body is under a point on screen
    hit(x, y, names) {
      return names.find((name) => {
        const p = project(name);
        const size = { satellite: 2.4 * craft.scale.x / 9, mars: mars.scale.x / 400 }[name];
        return p.ahead && Math.hypot(p.x - x, p.y - y) < Math.max(26, (size ?? 0) * shared.focal.value * (name === 'satellite' ? .8 : 1.05));
      });
    },
  };
}
