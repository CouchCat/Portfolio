// Demo copy: the garden lasts as long as the tab, so sample work never goes overdue between visits.
window.PG = window.PG || {};

const KEY = 'demo-garden.v1';
const DAY = 86400000;

PG.GROW_DAYS = 14; // a seed is planted 14 days before the due date and blooms on it

PG.load = function () {
  try {
    const s = JSON.parse(sessionStorage.getItem(KEY));
    if (s && s.plants) return Object.assign(PG.emptyState(), s);
  } catch (e) { /* fall through */ }
  const sample = PG.sampleState();
  PG.save(sample);
  return sample;
};

PG.emptyState = function () {
  return { plants: {}, log: [], events: {} };
};

PG.save = function (state) {
  sessionStorage.setItem(KEY, JSON.stringify(state));
};

// Stable "random" species from the assignment id, so a plant never changes kind.
PG.pickSpecies = function (uid) {
  let h = 2166136261;
  for (let i = 0; i < uid.length; i++) { h ^= uid.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) % PG.SPECIES.length;
};

// 0..1 growth, reaching 1 exactly at the due date.
PG.growth = function (plant, now) {
  const left = (new Date(plant.due) - now) / DAY;
  return Math.max(0, Math.min(1, 1 - left / PG.GROW_DAYS));
};

PG.stage = function (plant, now) {
  const left = (new Date(plant.due) - now) / DAY;
  if (left > 10) return 0;
  if (left > 7) return 1;
  if (left > 3) return 2;
  if (left > 1) return 3;
  return 4;
};

PG.isLate = function (plant, now) {
  return plant.status === 'growing' && new Date(plant.due) < now;
};

PG.addManual = function (state, title, dueISO, course) {
  const uid = 'manual-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7);
  state.plants[uid] = {
    uid, title, due: dueISO, allDay: false, url: '', description: '', course: course || '',
    species: PG.pickSpecies(uid), firstSeen: new Date().toISOString(), status: 'growing', source: 'manual', changedAt: new Date().toISOString(),
  };
  return state.plants[uid];
};

PG.harvest = function (state, uid) {
  const p = state.plants[uid];
  if (!p || p.status === 'harvested') return;
  const now = new Date();
  const late = new Date(p.due) < now;
  p.status = 'harvested';
  p.harvestedAt = now.toISOString();
  p.changedAt = p.harvestedAt;
  state.log.push({
    type: 'harvest', uid, title: p.title, course: p.course || '', due: p.due,
    at: p.harvestedAt, late, exploded: !!p.explodedAt, species: p.species,
  });
};

PG.explode = function (state, uid) {
  const p = state.plants[uid];
  if (!p) return;
  p.status = 'exploded';
  p.explodedAt = new Date().toISOString();
  p.changedAt = p.explodedAt;
  state.log.push({ type: 'explosion', uid, title: p.title, course: p.course || '', due: p.due, at: p.explodedAt, species: p.species });
};

PG.fmtDue = function (iso, allDay) {
  const d = new Date(iso);
  const opts = { weekday: 'short', month: 'short', day: 'numeric' };
  if (!allDay) Object.assign(opts, { hour: 'numeric', minute: '2-digit' });
  return d.toLocaleString(undefined, opts);
};

PG.fmtLeft = function (iso, now) {
  const ms = new Date(iso) - now;
  const abs = Math.abs(ms);
  let txt;
  if (abs < 3600000) txt = Math.max(1, Math.round(abs / 60000)) + ' min';
  else if (abs < DAY) txt = Math.round(abs / 3600000) + ' hr';
  else { const d = Math.round(abs / DAY); txt = d + (d === 1 ? ' day' : ' days'); }
  return ms >= 0 ? txt + ' left' : txt + ' late';
};
