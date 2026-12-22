import test from 'node:test';
import assert from 'node:assert/strict';
import { suggest, learnedBias, mergeRules, DEFAULT_RULES } from './overload.js';

const NOW = Date.UTC(2026, 11, 13), day = 864e5;
const h = (daysAgo, ...sets) => ({ at: NOW - daysAgo * day, sets: sets.map(([kg, reps, rpe]) => ({ kg, reps, rpe, type: 'n' })) });
const o = { step: 2.5, now: NOW };

test('première fois : charge du programme, sinon conseil prudent', () => {
  assert.equal(suggest({ kg: 100, reps: 5, rpe: 8 }, [], o).kg, 100);
  const r = suggest({ reps: 5 }, [], o);
  assert.equal(r.kg, null); assert.match(r.why, /Première fois/);
  assert.match(suggest({ reps: 5, pct: 70 }, [], o).why, /test/);
});

test('RPE plus bas que prévu : hausse plafonnée, expliquée', () => {
  const r = suggest({ reps: 5, rpe: 8 }, [h(3, [100, 5, 7], [100, 5, 7])], o);
  assert.equal(r.kg, 102.5); assert.match(r.why, /\+2,5 kg car RPE 7 au lieu de 8/);
  const big = suggest({ reps: 5, rpe: 9 }, [h(3, [100, 5, 6], [100, 5, 6])], o); // 2 paliers mais ≤ +5 %
  assert.equal(big.kg, 105);
  assert.equal(suggest({ reps: 5, rpe: 9 }, [h(3, [40, 5, 6])], o).kg, 42.5); // +5 % < 1 palier : un palier quand même
});

test('garde-fous : RPE trop haut, RPE 10, reps manquées, décharge, reprise', () => {
  assert.equal(suggest({ reps: 5, rpe: 8 }, [h(3, [100, 5, 9])], o).kg, 100);
  assert.equal(suggest({ reps: 5, rpe: 8 }, [h(3, [100, 5, 10])], o).kg, 100);
  assert.equal(suggest({ reps: 5, rpe: 8 }, [h(3, [100, 4, 8])], o).kg, 100);
  const two = suggest({ reps: 5 }, [h(3, [100, 4]), h(6, [100, 3])], o);
  assert.equal(two.kg, 95); assert.match(two.why, /−5 %/);
  assert.match(suggest({ reps: 5 }, [h(3, [100, 4]), h(6, [100, 3]), h(9, [100, 4])], o).why, /décharge/);
  const back = suggest({ reps: 5 }, [h(40, [100, 5, 7])], o);
  assert.equal(back.kg, 90); assert.match(back.why, /Reprise/);
});

test('double progression : reps puis charge', () => {
  const s = { cat: 'hypertrophie', reps: 8, repsMax: 12 };
  const a = suggest(s, [h(3, [50, 10, 8], [50, 9, 8.5])], o);
  assert.deepEqual([a.kg, a.reps], [50, 10]);
  const b = suggest(s, [h(3, [50, 12, 8], [50, 12, 8.5])], o);
  assert.deepEqual([b.kg, b.reps], [52.5, 8]);
});

test('programme prioritaire : charge bornée autour de la cible, % du max', () => {
  assert.equal(suggest({ kg: 100, reps: 5, rpe: 8 }, [h(3, [100, 5, 8])], o).kg, 100);
  assert.equal(suggest({ kg: 100, reps: 5, rpe: 8 }, [h(3, [100, 5, 6])], o).kg, 105); // ≤ +5 % de la cible
  assert.equal(suggest({ kg: 100, reps: 5, rpe: 8 }, [h(3, [60, 5, 6])], o).kg, 90); // jamais < −10 % de la cible
  const p = suggest({ reps: 6, pct: 70, rpe: 8 }, [h(3, [100, 5, 8])], o); // max estimé 116,7 kg
  assert.equal(p.kg, 82.5); assert.match(p.why, /70 % de ton max/);
});

test('poids du corps : progression en répétitions', () => {
  const r = suggest({ reps: 8, repsMax: 12 }, [h(3, [0, 9], [0, 8])], o);
  assert.deepEqual([r.kg, r.reps], [null, 9]);
});

test('corrections apprises et règles fusionnées', () => {
  assert.equal(learnedBias([2.5, 2.5, 5]), 2.5);
  assert.equal(learnedBias([2.5, -2.5]), 0);
  assert.equal(learnedBias([2.5]), 0);
  assert.equal(suggest({ kg: 100, reps: 5 }, [], { ...o, bias: 10 }).kg, 102.5); // plafonné à un palier
  const r = mergeRules({ maxJumpPct: 999, cats: { lourd: { rpe: 9, mode: 'x', hi: 0 } }, steps: { barre: 1.25 } });
  assert.equal(r.maxJumpPct, DEFAULT_RULES.maxJumpPct); assert.equal(r.cats.lourd.rpe, 9);
  assert.equal(r.cats.lourd.mode, 'rpe'); assert.equal(r.steps.barre, 1.25);
});

test('nouveau format de reps : charge recalculée depuis le max estimé', () => {
  const r = suggest({ reps: 8, rpe: 7.5 }, [h(3, [100, 5, 7], [100, 5, 7])], o); // max estimé 116,7 kg
  assert.equal(r.kg, 87.5); assert.match(r.why, /Nouveau format/); // 116,7 / (1 + 10,5/30)
});

test('charge prévue après un autre format : le RPE de la dernière séance ne compte pas', () => {
  assert.equal(suggest({ kg: 80, reps: 1, rpe: 7 }, [h(3, [70, 5, 8])], o).kg, 80);
  assert.equal(suggest({ kg: 70, reps: 5, rpe: 8 }, [h(1, [75, 3, 7])], o).kg, 70);
  assert.equal(suggest({ kg: 100, reps: 5, rpe: 8 }, [h(3, [100, 4, 9])], o).kg, 100); // même format raté : toujours comparé
  assert.match(suggest({ kg: 100, reps: 5, rpe: 8 }, [h(3, [100, 4, 9])], o).why, /manquées/);
});

test('poids du corps prévu (kg 0) : jamais de lest ajouté ni de décharge en %', () => {
  const r = suggest({ kg: 0, reps: 6 }, [h(2, [0, 3], [0, 5]), h(4, [0, 2]), h(6, [0, 4])], { ...o, bw: true });
  assert.deepEqual([r.kg, r.reps], [0, 6]); assert.doesNotMatch(r.why, /%/);
  assert.equal(suggest({ kg: 0, reps: 6 }, [h(2, [7.5, 3, 8])], { ...o, bw: true }).kg, 0); // après des tractions lourdes
});

test('max saisi : base des %, monte tout seul après une meilleure séance', async () => {
  const { maxOf, raiseMaxes } = await import('./overload.js');
  const r = suggest({ pct: 75, reps: 6 }, [], { ...o, max: 40 }); // lesté +40 kg
  assert.equal(r.kg, 30); assert.match(r.why, /75 % de ton max \(40 kg\)/);
  const t = suggest({ pct: 75, reps: 6 }, [], { ...o, max: 40, tm: 5 }); // training max : 40 − 5 = 35
  assert.equal(t.kg, 27.5); assert.match(t.why, /training max/);
  assert.equal(suggest({ pct: 75, reps: 6 }, [h(3, [45, 3, 8])], { ...o, max: 40 }).kg, 37.5); // séance récente meilleure (49,5 kg estimé)
  assert.equal(maxOf({ squat: { kg: 'x' } }, 'squat'), 0); assert.equal(maxOf(null, 'squat'), 0);
  const m = raiseMaxes({ squat: { kg: 100, at: 1 } }, [{ exId: 'squat', sets: [{ kg: 100, reps: 3 }, { type: 'w', kg: 120, reps: 5 }] }, { exId: 'dips', sets: [{ kg: 30, reps: 5 }] }], 9);
  assert.deepEqual(m, { squat: { kg: 110, at: 9, auto: true } });
  assert.equal(raiseMaxes({ squat: { kg: 120 } }, [{ exId: 'squat', sets: [{ kg: 100, reps: 3 }] }]), null);
});

