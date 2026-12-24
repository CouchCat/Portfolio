// Made-up calendars, events and tasks, dated from today, plus the date helpers the calendar form uses.
const pad = n => String(n).padStart(2, "0");
export const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const hm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const at = (n, h = 0, m = 0) => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, h, m).getTime(); };

export const CALENDARS = [
  { id: "personal", name: "Personal", color: "#7cc4ff", writable: true, shown: true },
  { id: "classes", name: "Classes", color: "#f5b26b", writable: true, shown: true },
  { id: "club", name: "Robotics club", color: "#8fe3b0", writable: true, shown: true },
];

export function sampleEvents() {
  const events = { personal: [], classes: [], club: [] };
  let n = 0;
  const add = (gcal, start, end, title, location = "", allDay = false) =>
    events[gcal].push({ id: `sample-${n++}`, gcal, writable: true, start, end, title, location, allDay });
  const now = Date.now(), quarter = 15 * 60000, soon = Math.floor(now / quarter) * quarter;
  add("classes", soon, soon + 4 * quarter, "Study block", "Library");
  add("personal", at(0, 21), at(0, 21, 30), "Pack for tomorrow");
  add("club", at(1), at(2), "Parts order due", "", true);
  add("classes", at(1, 10), at(1, 11), "Physics lecture", "Hall B");
  add("personal", at(1, 12, 30), at(1, 13, 30), "Lunch with Robin");
  add("club", at(2, 16), at(2, 18), "Build session", "Workshop");
  add("classes", at(3, 9), at(3, 10), "Lab report review", "Room 12");
  add("personal", at(4, 11), at(4, 12), "Bike tune-up");
  add("classes", at(5, 14), at(5, 15, 30), "Statistics quiz", "Hall B");
  add("club", at(7, 16), at(7, 18), "Test drive", "Workshop");
  add("personal", at(9), at(11), "Weekend trip", "", true);
  add("classes", at(12, 10), at(12, 11), "Physics lecture", "Hall B");
  add("club", at(-2, 16), at(-2, 18), "Build session", "Workshop");
  add("classes", at(-1, 10), at(-1, 11), "Physics lecture", "Hall B");
  return events;
}

export const sampleTasks = () => [
  ["Return library books", at(-1), true],
  ["Finish problem set 6", at(0), true],
  ["Email the lab about Friday", at(1, 15), false],
  ["Order ball bearings", at(2), true],
  ["Read chapter 9", at(4), true],
  ["Clean up the parts drawer", null, true],
].map(([title, due, isAllDay], i) => ({ id: `t${i}`, title, dueDate: due && new Date(due).toISOString(), isAllDay }));

// Form values -> {start, end} in ms. `days` keeps a multi-day event's length when it's saved again.
export function formTimes(v) {
  const [y, m, d] = v.date.split("-").map(Number), days = v.days || 0;
  const on = (n, t = "00:00") => { const [h, mi] = t.split(":").map(Number); return new Date(y, m - 1, d + n, h, mi).getTime(); };
  if (v.allDay) return { start: on(0), end: on(days + 1) };
  const start = on(0, v.start), end = on(days, v.end);
  return { start, end: end <= start ? on(days + 1, v.end) : end }; // ends after midnight
}
