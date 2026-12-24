// Made-up schoolwork, dated from today, so the garden always looks mid-season.
PG.sampleState = function () {
  const state = PG.emptyState(), now = new Date();
  // A clock time some days from today
  const on = (days, hour, minute = 0) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, hour, minute);
  const plant = (uid, title, course, due, extra) => {
    state.plants[uid] = Object.assign({
      uid, title, due: due.toISOString(), allDay: false, url: '', description: '', course,
      species: PG.pickSpecies(uid), firstSeen: on(-14, 8).toISOString(), status: 'growing', source: 'sample', changedAt: now.toISOString(),
    }, extra);
    return state.plants[uid];
  };

  [
    [1, 'Cell membrane lab write-up', 'Biology', 'Two graphs and a short conclusion.'],
    [2, 'Quadratics problem set', 'Algebra', 'Problems 1 to 20, odd numbers only.'],
    [3, 'Read chapters 7 and 8', 'English', ''],
    [4, 'Trade routes map', 'History', 'Label six cities and three routes.'],
    [5, 'Still life sketch', 'Art', ''],
    [6, 'Osmosis worksheet', 'Biology', ''],
    [8, 'Essay outline', 'English', 'One page. Claim, three points, sources.'],
    [9, 'Factoring review', 'Algebra', ''],
    [11, 'Primary source notes', 'History', ''],
    [12, 'Color study', 'Art', ''],
    [13, 'Essay first draft', 'English', ''],
  ].forEach(([days, title, course, description], i) => plant('sample-' + i, title, course, on(days, days % 2 ? 23 : 15, days % 2 ? 59 : 0), { description }));

  // Finished work back to the start of autumn, for the harvest log
  const done = [['Vocabulary quiz prep', 'English'], ['Linear equations set', 'Algebra'], ['Microscope drawing', 'Biology'], ['Timeline of the city-states', 'History'], ['Shading practice', 'Art'],
    ['Short story response', 'English'], ['Graphing worksheet', 'Algebra'], ['Food web poster', 'Biology'], ['Map quiz corrections', 'History'], ['Perspective drawing', 'Art']];
  for (let i = 0; i < 34; i++) {
    const [title, course] = done[i % done.length], late = i % 13 === 5, uid = 'done-' + i;
    const due = on(-2 - i * 3, 23, 59), at = on(-2 - i * 3 + (late ? 1 : -(i % 3)), 17, 10 + i);
    const p = plant(uid, title, course, due, { status: 'harvested', harvestedAt: at.toISOString() });
    if (late) state.log.push({ type: 'explosion', uid, title, course, due: p.due, at: new Date(+due + 60000).toISOString(), species: p.species });
    state.log.push({ type: 'harvest', uid, title, course, due: p.due, at: p.harvestedAt, late, exploded: late, species: p.species });
  }
  state.log.sort((a, b) => new Date(a.at) - new Date(b.at));

  // Letters: two on the grass, one read already, one that the pigeon drops after half a minute
  [
    [2, 10, 'Biology unit test', 'Chapters 4 to 6. Bring a calculator.', -20, false],
    [6, 9, 'Museum field trip', 'Bus leaves from the front doors. Pack a lunch.', -12, false],
    [9, 18, 'Art show', 'Student work in the main hall.', -300, true],
    [12, 13, 'Algebra quiz', 'Factoring and quadratics.', .5, false],
  ].forEach(([days, hour, title, description, dropped, opened], i) => {
    const uid = 'event-' + i;
    state.events[uid] = { uid, title, due: on(days, hour).toISOString(), allDay: false, url: '', description, firstSeen: now.toISOString(), dropAt: new Date(+now + dropped * 60000).toISOString(), opened };
  });
  return state;
};
