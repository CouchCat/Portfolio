const EMAIL = 'email@example.com'; // placeholder until Michael supplies one

import { startWing } from './wing.js';

const $ = (id) => document.getElementById(id);
const sections = [...document.querySelectorAll('[data-place]')];
const wide = matchMedia('(min-width: 900px)');
const still = matchMedia('(prefers-reduced-motion: reduce)');
// Without this script the list links open the demos directly
const builds = Object.fromEntries([...document.querySelectorAll('#builds li a')].map((a) => {
  const slug = a.getAttribute('href').split('/')[1];
  return [slug, a];
}));
const space = $('space'), up = $('up'), ring = $('ring'), demo = $('demo'), demoFrame = $('demo-frame'), gymFrame = $('gym-frame');

const list = document.querySelector('#builds .list'), close = document.querySelector('.close');

let scene = null, current = null, opened = null, instrument = -1, showing = 0;
const inScene = () => root.classList.contains('scene');
$('email').href = `mailto:${EMAIL}`;

function parse() {
  const [place, slug] = location.hash.slice(1).split('/');
  if (place === 'builds' && slug && !builds[slug]) return { place: 'home' };
  if (!sections.some((s) => s.dataset.place === place) || (slug && place !== 'builds')) return { place: 'home' };
  return { place, slug };
}

const setFrame = (frame, src) => {
  // replace() keeps demo loads out of the Back history
  if ((frame.dataset.src ?? '') === src) return;
  frame.dataset.src = src;
  if (frame.contentWindow) frame.contentWindow.location.replace(new URL(src || 'about:blank', location.href));
};

function openDemo(slug) {
  demo.hidden = !slug;
  document.body.classList.toggle('demo-open', !!slug);
  for (const [name, link] of Object.entries(builds)) {
    if (name === slug) link.setAttribute('aria-current', 'true');
    else link.removeAttribute('aria-current');
  }
  if (slug) {
    $('demo-name').textContent = builds[slug].textContent;
    $('demo-full').href = `demos/${slug}/index.html`;
    demoFrame.title = `${builds[slug].textContent} demo`;
  }
  setFrame(demoFrame, slug ? `demos/${slug}/index.html` : '');
  // On narrow screens the demo covers the list
  const covers = !!slug && !wide.matches && inScene();
  list.inert = covers;
  const before = opened;
  opened = covers ? slug : null;
  if (current !== 'builds' || opened === before) return;
  if (opened) close.focus({ preventScroll: true });
  else if (before && !slug) builds[before].focus();
}

function reveal(section, focus) {
  for (const s of sections) {
    s.classList.toggle('on', s === section);
    s.inert = s !== section;
  }
  if (focus) (opened ? close : section.querySelector('h2') ?? section.querySelector('a')).focus({ preventScroll: true });
}

function route(first) {
  const { place, slug } = parse();
  const section = $(place);
  const moved = place !== current;
  if (moved) opened = null;
  current = place;
  document.title = place === 'home' ? 'Michael Rendak' : `${slug ? builds[slug].textContent : section.querySelector('h2').textContent}, Michael Rendak`;
  document.body.dataset.place = place;
  openDemo(place === 'builds' ? slug ?? (wide.matches && inScene() ? 'zetamac' : null) : null);
  setFrame(gymFrame, place === 'gym' || !inScene() ? 'demos/gym/index.html' : '');
  if (place !== 'satellite' && instrument >= 0) pick(-1);
  if (!inScene()) return;

  up.hidden = place === 'home';
  if (place !== 'home') {
    up.hash = section.dataset.up;
    up.querySelector('span').textContent = section.dataset.upName;
  }
  if (!moved) return;
  clearTimeout(showing);
  for (const box of section.querySelectorAll('.text, .split, .list')) box.scrollTop = 0;
  if (first) {
    scene?.go(place, true);
    scene?.cover(place === 'builds');
    return reveal(section, false);
  }
  for (const s of sections) { s.classList.remove('on'); s.inert = true; }
  scene?.cover(place === 'builds');
  if (scene && still.matches) {
    space.style.opacity = 0;
    showing = setTimeout(() => { scene.go(place, true); space.style.opacity = 1; reveal(section, true); }, 100);
    return;
  }
  const seconds = scene?.go(place) ?? 0;
  showing = setTimeout(() => reveal(section, true), seconds * 620);
}

function pick(index) {
  instrument = index;
  for (const b of document.querySelectorAll('[data-instrument]')) b.setAttribute('aria-pressed', String(+b.dataset.instrument === index));
  scene?.show(index);
  if (index < 0) ring.hidden = true;
}
for (const b of document.querySelectorAll('[data-instrument]')) b.addEventListener('click', () => pick(+b.dataset.instrument === instrument ? -1 : +b.dataset.instrument));

// Keep the place links on their objects
const spots = [...document.querySelectorAll('.spot')];
function follow(project, flying) {
  document.body.classList.toggle('flying', !!flying);
  for (const spot of spots) {
    if (spot.closest('section').dataset.place !== current) continue;
    const p = project(spot.dataset.spot);
    const half = spot.offsetWidth / 2 + 12;
    const x = Math.min(innerWidth - half, Math.max(half, p.x));
    spot.style.transform = `translate(${x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
    spot.style.setProperty('--lead', `${(p.x - x).toFixed(1)}px`); // the line stays on the place when the label can't
  }
  ring.hidden = !(current === 'satellite' && instrument >= 0 && !flying);
  if (!ring.hidden) {
    const p = scene.instrumentAt();
    ring.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
  }
}

// The objects themselves are links too
const under = (event) => {
  const here = spots.filter((s) => s.closest('section').dataset.place === current);
  const name = scene?.hit(event.clientX, event.clientY, here.map((s) => s.dataset.spot));
  return here.find((s) => s.dataset.spot === name);
};
space.addEventListener('click', (event) => under(event)?.click());
space.addEventListener('pointermove', (event) => {
  const spot = under(event);
  space.style.cursor = spot ? 'pointer' : '';
  for (const s of spots) s.classList.toggle('near', s === spot);
});

function goUp() {
  const { place, slug } = parse();
  if (place !== 'home') location.hash = slug && !wide.matches ? 'builds' : $(place).dataset.up;
}
addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !event.defaultPrevented && inScene()) goUp();
});
// Escape inside a demo closes the demo's own panels first
for (const frame of [demoFrame, gymFrame]) frame.addEventListener('load', () => {
  const page = frame.contentDocument;
  const open = () => page.querySelectorAll('dialog[open], .open, [aria-expanded=true]').length;
  frame.contentWindow.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !inScene()) return;
    const before = open(), dialog = page.querySelector('dialog[open]');
    setTimeout(() => { if (!event.defaultPrevented && !dialog && open() >= before) goUp(); });
  }, true);
});
addEventListener('hashchange', () => route());
wide.addEventListener('change', () => route());

startWing($('wing'), $('stiffness'), () => !inScene() || current === 'dc');
route(true);
for (const slug in builds) builds[slug].href = `#builds/${slug}`;
root.dataset.live = '1';

if (inScene()) {
  try {
    const { createScene } = await import('./scene.js');
    scene = await createScene(space, { onFrame: follow });
    scene.go(current, true);
    scene.cover(current === 'builds');
    scene.show(instrument);
    space.classList.add('ready');
    root.dataset.ready = '1';
  } catch (error) {
    // No 3D: fall back to the plain page with everything on it
    console.warn('3D scene unavailable', error);
    root.classList.remove('scene');
    up.hidden = true;
    route();
    plainPage();
  }
}
