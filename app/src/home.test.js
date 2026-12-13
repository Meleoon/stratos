import test from 'node:test';
import assert from 'node:assert/strict';
import { flame, goalValue, goalProgress, dailyChallenge, DEFAULT_GOALS } from './home.js';

const NOW = new Date(2026, 11, 13, 18).getTime(), D = 864e5;
const at = daysAgo => ({ start: NOW - daysAgo * D, exercises: [] });

test('flamme : jours de séance, écart < 7 jours, extinction au 7ᵉ jour', () => {
  assert.deepEqual(flame([], NOW), { count: 0, lit: false, left: 0, fading: false });
  assert.equal(flame([at(0), at(0), at(3), at(9)], NOW).count, 3); // deux séances le même jour = 1 jour
  assert.equal(flame([at(1), at(7), at(14)], NOW).count, 2); // 7 jours d'écart : la série s'arrête
  const f = flame([at(5)], NOW);
  assert.deepEqual([f.lit, f.left, f.fading], [true, 2, true]);
  assert.equal(flame([at(4)], NOW).fading, false);
  assert.equal(flame([at(7)], NOW).lit, false);
});

test('objectifs : mesure automatique et avancée', () => {
  const ws = [{ start: NOW, exercises: [{ exId: 'pullup', sets: [{ type: 'n', reps: 9 }, { type: 'n', reps: 12, kg: 10 }, { type: 'w', reps: 20 }] },
    { exId: 'squat', sets: [{ type: 'n', kg: 100, reps: 5 }] }] }];
  const g = DEFAULT_GOALS;
  assert.equal(goalValue(g[0], ws, []), 9); // série lestée et échauffement exclus
  assert.equal(Math.round(goalValue(g[3], ws, [])), 117);
  assert.equal(goalProgress(g[0], 9, []), 0.6);
  assert.equal(goalProgress(g[3], 117, []), null); // pas de cible
  const w = [{ t: 1, v: 70 }, { t: 2, v: 72 }];
  assert.equal(goalValue(g[5], [], w), 72);
  assert.equal(goalProgress({ ...g[5], target: 75 }, 72, w), 0.4);
});

test('défi du jour : le moins avancé, hors zone du jour, stable dans la journée', () => {
  const tiers = { pushups60: 2, pullups60: 1, muscleups120: 0 };
  assert.equal(dailyChallenge(id => tiers[id], [], NOW).ch.id, 'muscleups120');
  assert.equal(dailyChallenge(id => tiers[id], ['dorsaux'], NOW).ch.id, 'pushups60');
  assert.equal(dailyChallenge(() => null, [], NOW), null); // tout gagné
  const a = dailyChallenge(() => 0, [], NOW).ch.id, b = dailyChallenge(() => 0, [], NOW + 3600e3).ch.id;
  assert.equal(a, b);
});
