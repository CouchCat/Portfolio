// A small drawing of a flapping wing. The tip lags the root, more when the wing is soft. Not a simulation.
export function startWing(canvas, slider, active) {
  const g = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const W = canvas.width, H = canvas.height, n = 40;
  let last = 0;

  const height = (s, phase, soft) => {
    const root = Math.sin(phase) * .36 * s;
    const lag = s * s * (.25 + 1.75 * soft);
    return root * (1 - soft * .3) + Math.sin(phase - lag) * .34 * s * s * (.25 + soft) - Math.sin(phase) * .1 * s * s;
  };
  function draw(time) {
    const soft = 1 - slider.value / 100;
    const phase = still.matches ? 1.1 : time * .0042;
    g.clearRect(0, 0, W, H);
    // Two edges of the wing, drawn as a thin sheet seen slightly from above
    const edge = (depth, shift, p) => Array.from({ length: n + 1 }, (_, i) => {
      const s = i / n;
      const chord = depth * Math.sqrt(1 - (s * .93) ** 2.6);
      return [70 + s * 500 + chord * .34, H / 2 + 6 - height(s, p - shift * soft * s, soft) * 330 - chord * .5];
    });
    const path = (points, move = true) => points.forEach(([x, y], i) => (i || !move ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.lineJoin = g.lineCap = 'round';
    for (const back of [.9, .6, .3]) {
      if (still.matches) break;
      g.strokeStyle = `rgba(233,230,223,${.26 - back * .22})`;
      g.lineWidth = 1.5;
      g.beginPath(); path(edge(0, 0, phase - back)); g.stroke();
    }
    const front = edge(0, 0, phase), rear = edge(96, .5, phase);
    g.beginPath(); path(front); path([...rear].reverse(), false); g.closePath();
    g.fillStyle = 'rgba(122,158,206,.16)'; g.fill();
    g.strokeStyle = 'rgba(233,230,223,.42)'; g.lineWidth = 1.5;
    for (let i = 5; i < n; i += 5) { g.beginPath(); g.moveTo(...front[i]); g.lineTo(...rear[i]); g.stroke(); }
    g.strokeStyle = '#e9e6df'; g.lineWidth = 2;
    g.beginPath(); path(rear); g.stroke();
    g.lineWidth = 4.5; g.beginPath(); path(front); g.stroke();
    g.lineWidth = 2; g.beginPath(); g.moveTo(...front[0]); g.lineTo(...rear[0]); g.stroke();
    g.fillStyle = '#ffb45e'; g.beginPath(); g.arc(...front[0], 7, 0, 7); g.fill();
  }
  const loop = (now) => {
    if (!still.matches) requestAnimationFrame(loop);
    if (now - last < 32 || !active()) return;
    last = now;
    draw(now);
  };
  slider.addEventListener('input', () => { if (still.matches) draw(0); });
  still.addEventListener('change', () => { draw(0); if (!still.matches) requestAnimationFrame(loop); });
  draw(0);
  requestAnimationFrame(loop);
}
