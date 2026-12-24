// Made-up schedule for the demo. The app reads the same five globals from its real data file.
const DAY_OVERRIDES = {};
const MY_GROUP = "Group A";
const ANCHOR = { date: "2026-01-04", week: 2 };
const CYCLE_WEEKS = 2;
const SCHEDULE = (function () {
  const GROUPS = ["Group A", "Group B", "Group C", "Group D", "Group E"];
  // Neighbours in this ring never share a station, so each group just steps along it.
  const RING = [["PH", "Pommel horse"], ["SR", "Still rings"], ["FX1 FX2", "Floor"], ["VT1", "Vault"], ["PB", "Parallel bars"], ["HB", "High bar"], ["VT2 TR", "Vault | Track"]];
  const DAYS = { Sun: ["10:13", 5, 26], Mon: ["14:07", 6, 24], Tue: ["15:03", 5, 28], Wed: ["14:07", 6, 24], Thu: ["15:03", 5, 28], Fri: ["13:34", 6, 22], Sat: ["9:21", 6, 26] };
  const clock = function (m) { return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };
  const weeks = {};
  [1, 2].forEach(function (week) {
    weeks[week] = {};
    Object.keys(DAYS).forEach(function (day, d) {
      const start = DAYS[day][0].split(":"), count = DAYS[day][1], length = DAYS[day][2], rows = [];
      GROUPS.forEach(function (group, g) {
        let t = start[0] * 60 + +start[1] + (g > 2 ? length : 0); // two groups arrive one rotation later
        for (let i = 0; i < count; i++, t += length) {
          const stop = RING[(i + (g > 2 ? 1 : 0) + g + d * 2 + week * 3) % RING.length];
          rows.push([group, clock(t), clock(t + length), stop[0], stop[1]]);
        }
      });
      weeks[week][day] = rows;
    });
  });
  return weeks;
})();
