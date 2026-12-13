import { test } from 'node:test';
import assert from 'node:assert/strict';
import { e1rm, plates, warmup, bests, newRecords, workoutStats } from './calc.js';

test('1RM Epley', () => {
  assert.equal(e1rm(100, 1), 100);
  assert.equal(Math.round(e1rm(100, 10)), 133);
  assert.equal(e1rm(100, 20), 0);
});

test('disques', () => {
  assert.deepEqual(plates(100, 20, [25, 20, 15, 10, 5, 2.5, 1.25]), { plates: [25, 15], rest: 0 });
  assert.deepEqual(plates(61.5, 20, [20, 10, 5, 2.5, 1.25]), { plates: [20], rest: 1.5 });
  assert.equal(plates(15, 20, [20]).rest, -5);
});

test('échauffement', () => {
  assert.deepEqual(warmup(100, 20), [{ kg: 20, reps: 10 }, { kg: 40, reps: 8 }, { kg: 60, reps: 5 }, { kg: 80, reps: 3 }]);
  assert.deepEqual(warmup(30, 20), [{ kg: 20, reps: 10 }, { kg: 25, reps: 3 }]);
});

test('records et stats', () => {
  const w = { start: 0, end: 60000, exercises: [{ exId: 'a', sets: [{ type: 'w', kg: 200, reps: 1, done: true }, { type: 'n', kg: 100, reps: 5, done: true }] }] };
  const b = bests([w], 'a');
  assert.equal(b.kg, 100);
  assert.deepEqual(newRecords({ type: 'n', kg: 105, reps: 3, done: true }, b, 'kg'), ['kg']);
  assert.deepEqual(newRecords({ type: 'n', kg: 90, reps: 12, done: true }, b, 'kg'), ['1rm', 'vol']);
  assert.deepEqual(workoutStats(w), { volume: 500, sets: 1, duration: 60000 });
});

import { exerciseSeries, recordsOf, compareWorkouts } from './calc.js';
test('séries, records datés, comparaison', () => {
  const w = (t, sets) => ({ id: 'w' + t, start: t, exercises: [{ exId: 'a', name: 'A', sets: sets.map(([kg, reps]) => ({ type: 'n', kg, reps, done: true })) }] });
  const ws = [w(3, [[100, 5]]), w(1, [[90, 5], [90, 6]]), w(2, [[100, 3]])];
  const s = exerciseSeries(ws, 'a');
  assert.deepEqual(s.map(p => p.t), [1, 2, 3]);
  assert.equal(s[0].vol, 990);
  const r = recordsOf(s, ['kg', 'vol']);
  assert.deepEqual([r.kg.t, r.kg.v], [2, 100]); // 100 kg atteint d'abord le jour 2
  assert.deepEqual([r.vol.t, r.vol.v], [1, 990]);
  const c = compareWorkouts(ws[0], ws[1]);
  assert.equal(c.length, 1);
  assert.deepEqual([c[0].a.kg, c[0].b.kg], [100, 90]);
});

import { weekStart, streaks, globalStats } from './calc.js';
test('semaines et régularité', () => {
  const day = (y, m, d, h = 18) => new Date(y, m - 1, d, h).getTime();
  assert.equal(weekStart(day(2026, 12, 6)), new Date(2026, 10, 30).getTime()); // dimanche 6 déc → lundi 30 nov
  assert.equal(weekStart(day(2026, 11, 30, 0)), new Date(2026, 10, 30).getTime());
  const w = ts => ({ start: ts, exercises: [] });
  // 3 semaines tenues (2 séances), une semaine ratée, puis 2 tenues, et semaine en cours à 1 séance
  const ws = [
    day(2026, 10, 5), day(2026, 10, 7), day(2026, 10, 12), day(2026, 10, 14), day(2026, 10, 19), day(2026, 10, 21),
    day(2026, 10, 27),
    day(2026, 11, 2), day(2026, 11, 4), day(2026, 11, 9), day(2026, 11, 11),
    day(2026, 11, 16)
  ].map(w);
  const now = day(2026, 11, 18);
  assert.deepEqual([streaks(ws, 2, now).current, streaks(ws, 2, now).best, streaks(ws, 2, now).thisWeek], [2, 3, 1]);
  assert.equal(streaks(ws, 1, now).current, 7); // la semaine du 26 oct compte avec n = 1
  assert.equal(streaks(ws, 2, day(2026, 11, 30)).current, 0); // semaine du 16 nov ratée → série cassée
});

test('stats globales et séries par muscle', () => {
  const w = { start: 0, end: 3600e3, pausedMs: 0, exercises: [{ exId: 'a', sets: [{ type: 'n', kg: 10, reps: 10, done: true }, { type: 'w', kg: 5, reps: 10, done: true }] }] };
  const s = globalStats([w, w], () => ({ muscle: 'pecs', secondary: ['triceps'] }), 14);
  assert.deepEqual([s.count, s.volume, s.sets, s.perWeek, s.byMuscle.pecs, s.byMuscle.triceps, s.avgDuration], [2, 200, 2, 1, 2, 1, 3600e3]);
});

import { safeUrl } from './calc.js';
test('liens vidéo : seuls http(s) passent', () => {
  assert.equal(safeUrl(' https://youtu.be/abc '), 'https://youtu.be/abc');
  for (const bad of ['javascript:alert(1)', 'JAVASCRIPT:alert(1)', 'data:text/html,x', 'youtube.com/x', '', null]) assert.equal(safeUrl(bad), null, String(bad));
});

test('suivi physique : saisie, courbes, réduction des photos', async () => {
  const { cleanMeasures, measureSeries, fitSize } = await import('./calc.js');
  assert.deepEqual(cleanMeasures({ poids: '81,35', taille: '', bras: '-3', gras: '200', cou: 'abc' }), { values: { poids: 81.4 }, bad: ['Masse grasse', 'Cou', 'Bras'] });
  const es = [{ date: 3, values: { poids: 80 } }, { date: 1, values: { poids: 82, taille: 90 } }, { date: 2, values: { poids: 81 }, deleted: true }];
  assert.deepEqual(measureSeries(es, 'poids'), [{ t: 1, v: 82 }, { t: 3, v: 80 }]);
  assert.deepEqual(measureSeries(es, 'taille'), [{ t: 1, v: 90 }]);
  assert.deepEqual(fitSize(4032, 3024, 1600), { w: 1600, h: 1200 });
  assert.deepEqual(fitSize(3024, 4032, 1600), { w: 1200, h: 1600 });
  assert.deepEqual(fitSize(800, 600, 1600), { w: 800, h: 600 });
});

test('bilans mensuel et annuel', async () => {
  const { review, periodRange } = await import('./calc.js');
  const at = (m, d) => new Date(2026, m, d, 18).getTime();
  const set = (kg, reps, pr = []) => ({ type: 'n', done: true, kg, reps, pr });
  const W = (t, exs) => ({ start: t, end: t + 3600e3, pausedMs: 0, exercises: exs });
  const ws = [
    W(at(10, 2), [{ exId: 'a', sets: [set(100, 5, ['kg']), set(100, 5), { type: 'w', done: true, kg: 50, reps: 10 }] }]),
    W(at(10, 2) + 7200e3, [{ exId: 'b', sets: [set(20, 10)] }]),
    W(at(10, 30), [{ exId: 'a', sets: [set(105, 3, ['kg', '1rm'])] }]),
    W(at(9, 15), [{ exId: 'b', sets: [set(20, 10)] }])
  ];
  const lib = { a: { name: 'Squat', muscle: 'quadriceps', secondary: ['fessiers'] }, b: { name: 'Curl', muscle: 'biceps', secondary: [] } };
  const r = review(ws, 'mois', at(10, 15), id => lib[id]);
  assert.equal(r.count, 3);
  assert.equal(r.activeDays, 2);
  assert.equal(r.prs, 2);
  assert.deepEqual(r.topEx.map(e => [e.name, e.sets]), [['Squat', 3], ['Curl', 1]]);
  assert.deepEqual(r.muscles[0], ['quadriceps', 3]);
  assert.equal(r.buckets.length, 6); // novembre 2026 : du dimanche 1er au lundi 30 → 6 semaines
  assert.equal(r.buckets.reduce((a, b) => a + b), 3);
  assert.equal(r.buckets[0], 0); assert.equal(r.buckets[1], 2); assert.equal(r.buckets[5], 1);
  const y = review(ws, 'annee', at(10, 15), id => lib[id]);
  assert.equal(y.count, 4); assert.equal(y.buckets[9], 1); assert.equal(y.buckets[10], 3);
  assert.deepEqual(periodRange('mois', at(11, 31)), [new Date(2026, 11, 1).getTime(), new Date(2027, 0, 1).getTime()]);
});

test('volume et répétitions par semaine ou par mois, filtres', async () => {
  const { volumeBuckets, weekStart } = await import('./calc.js');
  const now = new Date(2026, 11, 13).getTime(), D = 864e5;
  const ws = [
    { start: now - 1 * D, exercises: [{ exId: 'squat', sets: [{ type: 'n', kg: 100, reps: 5 }, { type: 'w', kg: 60, reps: 5 }] }, { exId: 'pullup', sets: [{ type: 'n', reps: 10 }] }] },
    { start: now - 15 * D, exercises: [{ exId: 'squat', sets: [{ type: 'n', kg: 100, reps: 3 }] }] }
  ];
  const v = volumeBuckets(ws, { since: now - 21 * D, now });
  assert.equal(v.length, 4); assert.equal(v.at(-1).t, weekStart(now));
  assert.deepEqual(v.map(x => x.v), [0, 300, 0, 500]);
  assert.deepEqual(volumeBuckets(ws, { since: now - 21 * D, now, metric: 'reps', keep: id => id === 'pullup' }).map(x => x.v), [0, 0, 0, 10]);
  const m = volumeBuckets(ws, { month: true, now });
  assert.equal(m.length, 2); // novembre (−15 j : 28 nov.) et décembre
  assert.equal(m.reduce((a, b) => a + b.v, 0), 800);
});

test('bibliothèque : épinglés puis plus utilisés', async () => {
  const { topUsed } = await import('./calc.js');
  const w = ids => ({ exercises: ids.map(exId => ({ exId })) });
  const ws = [w(['squat', 'squat', 'dips']), w(['dips']), w(['dips', 'pullup']), w(['pullup'])];
  assert.deepEqual(topUsed(ws, [], 10), ['dips', 'pullup', 'squat']);
  assert.deepEqual(topUsed(ws, ['squat'], 2), ['squat', 'dips']);
});

test('schémas et conseils : exercices existants', async () => {
  const { LIBRARY } = await import('./exercises.js');
  const { TIPS } = await import('./tips.js');
  const ids = new Set(LIBRARY.map(e => e.id));
  for (const id of Object.keys(TIPS)) assert.ok(ids.has(id), id);
  const src = (await import('node:fs')).readFileSync(new URL('./figures.jsx', import.meta.url), 'utf8');
  const map = src.slice(src.indexOf('FIGURE_OF'), src.indexOf('const SEG'));
  for (const [, id, fig] of map.matchAll(/'?([a-z0-9-]+)'?: '([a-z-]+)'/g)) { assert.ok(ids.has(id), id); assert.ok(src.includes(`'${fig}': {`) || src.includes(`  ${fig}: {`), fig); }
});
