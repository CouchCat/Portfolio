// Drawn landscapes, so the demo's daily background needs no photo service.
// [sky top, sky bottom, far ridge, near ridge, sun]
const SCENES = {
  dawn: ["#33466e", "#e9b18f", "#a58a9b", "#1c2338", "#ffe3bd"],
  noon: ["#3d7cae", "#c9dfe6", "#8fb0c0", "#17303a", "#fdfbee"],
  forest: ["#5d8584", "#d6dfc8", "#8ba89a", "#142a24", "#f6f3d8"],
  dusk: ["#222b52", "#d98d72", "#77607f", "#14172b", "#ffcf9a"],
  snow: ["#5a7391", "#e6ebef", "#b3c1cf", "#2c3d50", "#ffffff"],
  night: ["#0c1430", "#41598a", "#34487a", "#080d1e", "#e8edf8"],
};
export const SCENE_IDS = Object.keys(SCENES);

const mix = (a, b, t) => "#" + [1, 3, 5].map(i => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
const cache = {};

export function sceneUrl(id) {
  if (cache[id]) return cache[id];
  const [top, low, far, near, sun] = SCENES[id];
  let s = SCENE_IDS.indexOf(id) * 7919 + 101;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  // Midpoint displacement: each pass halves the step, so ridges get large shapes and small detail.
  const ridge = (y, amp) => {
    let p = [y + (rnd() - 0.5) * amp, y + (rnd() - 0.5) * amp];
    for (let a = amp; p.length < 129; a *= 0.52) p = p.flatMap((v, i) => (i ? [(p[i - 1] + v) / 2 + (rnd() - 0.5) * a, v] : [v]));
    return `M0 900L${p.map((v, i) => `${i * 12.5} ${v.toFixed(1)}`).join("L")}L1600 900Z`;
  };
  const N = 6;
  let ridges = "", fades = "";
  for (let i = 0; i < N; i++) {
    const c = mix(far, near, (i / (N - 1)) ** 0.9);
    fades += `<linearGradient id="r${i}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}"/><stop offset="1" stop-color="${mix(c, low, 0.42 * (1 - i / N))}"/></linearGradient>`;
    ridges += `<path fill="url(#r${i})" d="${ridge(430 + i * 82, 230 - i * 22)}"/>`;
  }
  const x = Math.round(420 + rnd() * 760);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900" viewBox="0 0 1600 900"><defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset=".62" stop-color="${low}"/></linearGradient>${fades}</defs><rect width="1600" height="900" fill="url(#s)"/><circle cx="${x}" cy="300" r="34" fill="${sun}"/>${ridges}</svg>`;
  return (cache[id] = "data:image/svg+xml," + encodeURIComponent(svg));
}
