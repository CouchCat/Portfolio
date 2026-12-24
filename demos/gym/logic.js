const EVENT_LIST = [
  ["FX1", "Floor 1"], ["FX2", "Floor 2"], ["PH", "Pommel horse"], ["SR", "Still rings"],
  ["VT1", "Vault 1"], ["VT2", "Vault 2"], ["PB", "Parallel bars"], ["HB", "High bar"],
  ["TR", "Track & rod"],
];
const DAY_KEYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function toMin(s) {
  const p = String(s).split(":");
  return parseInt(p[0], 10) * 60 + parseInt(p[1], 10);
}
function fmt(m) {
  const h24 = Math.floor(m / 60), mm = m % 60;
  const h = h24 % 12 || 12;
  return h + ":" + String(mm).padStart(2, "0") + " " + (h24 >= 12 && h24 < 24 ? "PM" : "AM");
}
function rng(s, e) {
  let a = fmt(s);
  const b = fmt(e);
  if (a.slice(-2) === b.slice(-2)) a = a.slice(0, -3);
  return a + "–" + b;
}

function cycleInfo(date) {
  const ap = ANCHOR.date.split("-").map(Number);
  const days = Math.round(
    (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(ap[0], ap[1] - 1, ap[2])) / 86400000
  );
  const weeksSince = Math.floor(days / 7);
  const week = ((((ANCHOR.week - 1 + weeksSince) % CYCLE_WEEKS) + CYCLE_WEEKS) % CYCLE_WEEKS) + 1;
  const dow = date.getDay();
  return { week: week, dayKey: DAY_KEYS[dow], dayName: DAY_NAMES[dow] };
}

function dayOverride(ymd) {
  const all = typeof DAY_OVERRIDES === "object" && DAY_OVERRIDES ? DAY_OVERRIDES : {};
  return (ymd && Object.prototype.hasOwnProperty.call(all, ymd) && all[ymd]) || null;
}

function dayEntries(week, dayKey, ymd) {
  const w = SCHEDULE[week];
  const base = (w && w[dayKey]) || [];
  const o = dayOverride(ymd);
  if (!o) return base;
  if (o.cancel) return [];
  const list = Array.isArray(o.entries) ? o.entries : base;
  return Array.isArray(o.add) ? list.concat(o.add) : list;
}

function myRotations(week, dayKey, ymd) {
  return dayEntries(week, dayKey, ymd)
    .filter(function (r) { return r[0] === MY_GROUP; })
    .map(function (r) {
      return { s: toMin(r[1]), e: toMin(r[2]), label: r[4], events: r[3].split(/\s+/).filter(Boolean) };
    })
    .sort(function (a, b) { return a.s - b.s; });
}

function checkEvents(week, dayKey, startMin, endMin, ymd) {
  const entries = dayEntries(week, dayKey, ymd).map(function (r) {
    return { group: r[0], s: toMin(r[1]), e: toMin(r[2]), events: r[3].split(/\s+/).filter(Boolean), label: r[4] };
  });
  return EVENT_LIST.map(function (ev) {
    const code = ev[0];
    const busy = [], mine = [];
    entries.forEach(function (x) {
      if (x.events.indexOf(code) < 0) return;
      const s = Math.max(x.s, startMin), e = Math.min(x.e, endMin);
      if (!(x.s < endMin && x.e > startMin) || e <= s) return;
      if (x.group === MY_GROUP) mine.push({ s: s, e: e, label: x.label });
      else busy.push({ s: s, e: e, group: x.group, label: x.label });
    });
    busy.sort(function (a, b) { return a.s - b.s || a.e - b.e; });
    mine.sort(function (a, b) { return a.s - b.s; });
    const free = [];
    let cur = startMin;
    busy.forEach(function (b) {
      if (b.s > cur) free.push([cur, b.s]);
      if (b.e > cur) cur = b.e;
    });
    if (cur < endMin) free.push([cur, endMin]);
    const status = busy.length === 0 ? "open" : free.length === 0 ? "taken" : "partial";
    return { code: code, name: ev[1], status: status, free: free, busy: busy, mine: mine };
  });
}

