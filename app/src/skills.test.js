import test from 'node:test';
import assert from 'node:assert/strict';
import { CHAINS, mastered, levelUp, levelOf, withKnowledge, validateKnowledge, critText } from './skills.js';
import { LIBRARY } from './exercises.js';

const NOW = Date.UTC(2026, 11, 13);
const wk = (daysAgo, exId, ...sets) => ({ start: NOW - daysAgo * 864e5, exercises: [{ exId, sets: sets.map(v => (typeof v === 'number' ? { type: 'n', sec: v } : { type: 'n', ...v })) }] });

test('chaînes : exercices de la bibliothèque', () => {
  const ids = new Set(LIBRARY.map(e => e.id));
  for (const c of CHAINS) for (const l of c.levels) assert.ok(ids.has(l.exId), l.exId);
});

test('15 s en straddle planche : la full planche est proposée', () => {
  assert.equal(levelUp(CHAINS, 'straddle-planche', [wk(2, 'straddle-planche', 12, 14)], NOW), null);
  const up = levelUp(CHAINS, 'straddle-planche', [wk(2, 'straddle-planche', 15)], NOW);
  assert.equal(up.next.exId, 'full-planche'); assert.equal(up.chain, 'planche');
  assert.equal(levelUp(CHAINS, 'straddle-planche', [wk(40, 'straddle-planche', 20)], NOW), null); // trop ancien
  assert.equal(levelUp(CHAINS, 'full-planche', [wk(1, 'full-planche', 30)], NOW), null); // dernier niveau
});

test('séries comptées dans une même séance, échauffements exclus', () => {
  const tuck = CHAINS[0].levels[1];
  assert.ok(!mastered(tuck, [wk(1, 'tuck-planche', 15, 15), wk(2, 'tuck-planche', 15)], NOW));
  assert.ok(!mastered(tuck, [wk(1, 'tuck-planche', 15, 15, { type: 'w', sec: 20 })], NOW));
  assert.ok(mastered(tuck, [wk(1, 'tuck-planche', 15, 16, 20)], NOW));
  assert.ok(mastered(CHAINS[3].levels[0], [wk(1, 'pullup', { reps: 15 })], NOW));
  assert.equal(critText(tuck.crit), '3 séries de 15 s');
  assert.equal(levelOf({ skills: { planche: 99 } }, CHAINS[0]), 4);
});

test('fichier de critères : validé, piégé refusé, remplace le provisoire', () => {
  const kn = validateKnowledge({ app: 'stratos', kind: 'criteres', v: 1, items: [
    { chain: 'planche', exId: 'straddle-planche', crit: { sec: 10, sets: 2 }, standards: ['Bras verrouillés', 42], sources: [{ title: 'Vidéo', url: 'javascript:alert(1)' }], __proto__x: 1 },
    { chain: 'planche', exId: 'inconnu', crit: { sec: 5 } }] });
  assert.equal(kn.items.length, 1);
  assert.deepEqual(kn.items[0].crit, { sec: 10, sets: 2 });
  assert.deepEqual(kn.items[0].standards, ['Bras verrouillés']);
  assert.equal(kn.items[0].sources[0].url, '');
  const ch = withKnowledge(CHAINS, kn);
  assert.equal(ch[0].levels[3].crit.sec, 10); assert.equal(ch[0].levels[3].validated, true); assert.equal(ch[0].levels[1].validated, false);
  for (const bad of [null, {}, { app: 'stratos', kind: 'criteres', v: 2, items: [] }, { app: 'stratos', kind: 'criteres', v: 1, items: [{ chain: 'x' }] }])
    assert.throws(() => validateKnowledge(bad));
});
