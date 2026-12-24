// Demo stand-in for chrome.storage, filled with made-up games. Nothing is saved.
(() => {
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const int = (a, b) => a + Math.floor(rnd() * (b - a + 1));
  const settings = { add: true, sub: true, mul: true, div: true, duration: 120, add_left_min: 2, add_left_max: 100, add_right_min: 2, add_right_max: 100, mul_left_min: 2, mul_left_max: 12, mul_right_min: 2, mul_right_max: 100 };

  function problem(pace) {
    const op = '+-*/'[int(0, 3)];
    let a, b, answer, ms;
    if (op === '+' || op === '-') {
      a = int(2, 100); b = int(2, 100);
      const carry = (a % 10) + (b % 10) >= 10;
      ms = 1250 + (a + b) * 4 + (carry ? 380 : 0);
      answer = a + b;
      if (op === '-') { [a, answer] = [answer, a]; ms += 260; }
    } else {
      a = int(2, 12); b = int(2, 100);
      const easy = a === 10 || a === 11 || b % 10 === 0;
      ms = 900 + a * 95 + b * 14 + (a === 7 || a === 8 || a === 12 ? 700 : 0) - (easy ? 700 : 0);
      answer = a * b;
      if (op === '/') { [a, b, answer] = [answer, a, b]; ms += 150; }
    }
    ms = Math.max(620, Math.round(ms * pace * (0.72 + rnd() * 0.62) + (rnd() < 0.05 ? 1800 : 0)));
    const digits = String(answer), entry = [...digits].map((_, i) => digits.slice(0, i + 1));
    if (rnd() < 0.09) entry.splice(entry.length - 1, 0, digits.slice(0, -1) + ((+digits.at(-1) + 1) % 10));
    return { problem: `${a} ${op} ${b}`, answer, timeMs: ms, entry };
  }

  const store = {}, DAY = 86400000, N = 60;
  for (let i = 0; i < N; i++) {
    const day = new Date(Date.now() - Math.round((N - 1 - i) * 1.4 + 1) * DAY);
    day.setHours(int(16, 21), int(0, 59), int(0, 59), 0);
    const pace = 1.34 - 0.42 * (i / N) + (rnd() - 0.5) * 0.16, problems = [];
    for (let t = 0; ;) {
      const p = problem(pace);
      if ((t += p.timeMs) > 120000) break;
      problems.push(p);
    }
    const startedAt = day.getTime() + i;
    store['game:' + startedAt] = { id: 'sample-' + i, startedAt, endedAt: startedAt + 120000, score: problems.length, url: 'https://arithmetic.zetamac.com/', settings, problems };
  }

  const listeners = [];
  window.chrome = { ...window.chrome, storage: {
    local: {
      get: async (keys) => (keys == null ? { ...store } : Object.fromEntries([keys].flat().filter((k) => k in store).map((k) => [k, store[k]]))),
      set: async (items) => {
        Object.assign(store, items);
        listeners.forEach((f) => f(Object.fromEntries(Object.keys(items).map((k) => [k, { newValue: items[k] }])), 'local'));
      },
    },
    onChanged: { addListener: (f) => listeners.push(f) },
  } };
})();
