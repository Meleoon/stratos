import test from 'node:test';
import assert from 'node:assert/strict';
import { validateProgram, parseProgram, progressOf, sessionsOf, toRoutine, setText, exportProgram, bestOf } from './program.js';
import { LIBRARY } from './exercises.js';

const wrap = program => ({ app: 'stratos', kind: 'programme', v: 1, program });
const sess = (name, ...ex) => ({ name, exercises: ex });
const sample = () => wrap({
  name: 'Force 12 semaines',
  phases: [{ name: 'Accumulation', from: 1, to: 2 }],
  blocks: [
    { name: 'Bloc 1', weeks: [
      { sessions: [sess('A', { exId: 'squat', sets: [{ cat: 'lourd', reps: [4, 6], kg: 100, rpe: 8 }, { reps: 5, pct: 80 }] }), sess('B', { name: 'Développé couché (barre)', sets: [{ reps: 8 }] })] },
      { sessions: [sess('C', { name: 'Mouvement Inventé', sets: [{ sec: [20, 30] }] })] }
    ] }
  ]
});

test('programme : import valide, exercices reconnus ou signalés', () => {
  const { program: p, warnings } = validateProgram(sample(), LIBRARY);
  assert.equal(p.name, 'Force 12 semaines');
  assert.equal(p.blocks[0].weeks.length, 2);
  const sq = p.blocks[0].weeks[0].sessions[0].exercises[0];
  assert.equal(sq.exId, 'squat');
  assert.deepEqual(sq.sets[0], { type: 'n', cat: 'lourd', reps: 4, repsMax: 6, sec: null, secMax: null, kg: 100, pct: null, rpe: 8 });
  assert.equal(p.blocks[0].weeks[0].sessions[1].exercises[0].exId, 'bench-bb'); // trouvé par son nom
  const inv = p.blocks[0].weeks[1].sessions[0].exercises[0];
  assert.equal(inv.exId, null);
  assert.equal(inv.name, 'Mouvement Inventé');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /Mouvement Inventé/);
  assert.equal(setText(sq.sets[0]), '4–6 reps × 100 kg @ RPE 8 · Lourd');
  assert.equal(setText(sq.sets[1]), '5 reps × 80 %');
  // aller-retour JSON
  assert.equal(parseProgram(exportProgram(p), LIBRARY).program.name, p.name);
});

test('programme : fichiers piégés refusés', () => {
  const bad = [
    null, {}, { app: 'fonte', kind: 'programme', v: 1, program: {} },
    wrap({ name: 'x', blocks: [] }),
    wrap({ name: 'x', blocks: 'abc' }),
    wrap({ name: 'x', blocks: [{ weeks: [{ sessions: [sess('A', { exId: 'squat', sets: [{ kg: 1e9 }] })] }] }] }),
    wrap({ name: 'x', blocks: [{ weeks: [{ sessions: [sess('A', { exId: 'squat', sets: [{ rpe: 11 }] })] }] }] }),
    wrap({ name: 'x', blocks: [{ weeks: [{ sessions: [sess('A', { exId: 'squat', sets: [{ reps: [8, 4] }] })] }] }] }),
    wrap({ name: 'x', blocks: [{ weeks: [{ sessions: [sess('A', { exId: 'squat', sets: [{ type: 'z' }] })] }] }] }),
    wrap({ name: 'x', blocks: Array(31).fill({ weeks: [] }) }),
    wrap({ name: 'x', phases: [{ name: 'P', from: 1, to: 9 }], blocks: [{ weeks: [{ sessions: [] }] }] }),
    wrap({ name: 'x', blocks: [{ weeks: [{ sessions: [sess('A', {})] }] }] }),
    wrap({ name: 'x', guide: 'abc', blocks: [{ weeks: [{ sessions: [] }] }] }),
    wrap({ name: 'x', guide: Array(31).fill({ title: 't' }), blocks: [{ weeks: [{ sessions: [] }] }] }),
    wrap({ name: 'x', link: 'javascript:alert(1)', blocks: [{ weeks: [{ sessions: [] }] }] }),
    wrap({ name: 'x', link: 'http://exemple.fr', blocks: [{ weeks: [{ sessions: [] }] }] }),
    wrap({ name: 'x', brief: 'abc', blocks: [{ weeks: [{ sessions: [] }] }] }),
    wrap({ name: 'x', tm: { kg: 500 }, blocks: [{ weeks: [{ sessions: [] }] }] }),
    wrap({ name: 'x', tm: 5, blocks: [{ weeks: [{ sessions: [] }] }] }),
    wrap({ name: 'x', brief: { beat: [{ label: 'a', steps: [1e9] }] }, blocks: [{ weeks: [{ sessions: [] }] }] })
  ];
  for (const d of bad) assert.throws(() => validateProgram(d, LIBRARY), Error, JSON.stringify(d)?.slice(0, 80));
  assert.throws(() => parseProgram('{', LIBRARY), /illisible/);
  // champs inattendus ignorés, textes nettoyés, nouveaux id
  const { program: p } = validateProgram(wrap({ name: ' <b>x</b>‮ ', __proto__: { evil: 1 }, blocks: [{ name: 'B', evil: 2, weeks: [{ sessions: [sess('A', { exId: 'squat', sets: [{ reps: 5 }] })] }] }] }), LIBRARY);
  assert.equal(p.name, '<b>x</b>');
  assert.equal(p.blocks[0].evil, undefined);
  assert.match(p.id, /^[0-9a-f-]{36}$/);
  // guide : sections sans titre ou mal formées écartées, textes nettoyés
  const g = validateProgram(wrap({ name: 'x', guide: [{ title: 'Bases', items: ['a\u202e', 5, 'b'.repeat(900)], evil: 1 }, { items: ['x'] }, 'z'], blocks: [{ weeks: [{ sessions: [sess('A', { exId: 'squat', sets: [{ reps: 5 }] })] }] }] }), LIBRARY).program.guide;
  assert.deepEqual(g.map(x => [x.title, x.items.length, x.evil]), [['Bases', 2, undefined]]);
  assert.equal(g[0].items[0], 'a'); assert.equal(g[0].items[1].length, 500);
  // lien https et essentiel : champs inconnus ignorés, unité inconnue → kg, paliers vides écartés
  const q = validateProgram(wrap({ name: 'x', link: 'https://docs.google.com/document/d/abc/edit', brief: { why: 'w', evil: 1, how: ['a', 3], beat: [{ label: 'Tractions', exId: 'pullup', unit: 'zz', steps: [30, 50] }, { label: 'vide', steps: [] }] }, blocks: [{ weeks: [{ sessions: [sess('A', { exId: 'squat', sets: [{ reps: 5 }] })] }] }] }), LIBRARY).program;
  assert.equal(q.link, 'https://docs.google.com/document/d/abc/edit');
  assert.deepEqual(validateProgram(wrap({ name: 'x', tm: { pdc: 5, evil: 1 }, blocks: [{ weeks: [{ sessions: [] }] }] }), LIBRARY).program.tm, { kg: 0, pdc: 5 });
  assert.deepEqual(q.brief, { why: 'w', goal: '', how: ['a'], beat: [{ label: 'Tractions', exId: 'pullup', unit: 'kg', steps: [30, 50] }] });
  assert.equal(validateProgram(wrap({ name: 'x', blocks: [{ weeks: [{ sessions: [] }] }] }), LIBRARY).program.link, null);
});

test('meilleure valeur : reps sans lest, secondes, kg estimé', () => {
  const ws = [{ exercises: [{ exId: 'pullup', sets: [{ type: 'n', kg: 0, reps: 12 }, { type: 'n', kg: 10, reps: 5 }, { type: 'w', kg: 0, reps: 20 }] }] }];
  assert.equal(bestOf(ws, 'pullup', 'reps'), 12);
  assert.equal(bestOf(ws, 'pullup', 'kg'), 10 * (1 + 5 / 30));
  assert.equal(bestOf(ws, 'dips', 'reps'), 0);
});

test('avancement par séquence : fait, passé, prochaine séance, rappel', () => {
  const { program: p } = validateProgram(sample(), LIBRARY);
  const [a, b, c] = sessionsOf(p).map(x => x.session);
  let pr = progressOf(p, []);
  assert.equal(pr.next.session, a);
  assert.equal(pr.total, 3);
  const D = 1e12;
  const ws = [{ start: D, prog: { programId: p.id, sessionId: a.id } }, { start: D, prog: { programId: 'autre', sessionId: b.id } }];
  pr = progressOf({ ...p, skipped: [] }, ws, D + 864e5);
  assert.equal(pr.next.session, b);
  assert.equal(pr.state(a.id), 'done');
  assert.equal(pr.late, false);
  assert.equal(progressOf(p, ws, D + 10 * 864e5).late, true); // semaine 1 commencée il y a 10 jours
  pr = progressOf({ ...p, skipped: [b.id] }, ws, D);
  assert.equal(pr.next.session, c);
  assert.deepEqual(pr.blocks[0], { total: 3, done: 1, skipped: 1 });
  assert.equal(progressOf({ ...p, skipped: [b.id, c.id] }, ws).next, null);
});

test('séance du programme → séance préchargée', () => {
  const { program: p } = validateProgram(sample(), LIBRARY);
  const r = toRoutine(p, p.blocks[0].weeks[0].sessions[0]);
  assert.deepEqual(r.prog, { programId: p.id, sessionId: p.blocks[0].weeks[0].sessions[0].id });
  assert.deepEqual(r.exercises[0].sets[0], { type: 'n', kg: 100, reps: 6, sec: null, rpe: 8, rx: { cat: 'lourd', reps: 4, repsMax: 6, kg: 100, pct: null, rpe: 8 } });
  assert.equal(r.exercises[0].note, 'Charge : 80 % du max.'); // % gardé en note
  assert.equal(toRoutine(p, p.blocks[0].weeks[1].sessions[0]).exercises.length, 0); // exercice inconnu non encore créé
});

test('réimport : différences, avancement gardé, décaler', async () => {
  const { diffPrograms, carryOver, postpone } = await import('./program.js');
  const mk = sets => validateProgram({ app: 'stratos', kind: 'programme', v: 1, program: { name: 'P', blocks: [{ name: 'B', weeks: [{ sessions: [
    { name: 'A', exercises: [{ exId: 'squat', sets }] }, { name: 'B', exercises: [{ exId: 'squat', sets: [{ reps: 5 }] }] }] }] }] } }, LIBRARY).program;
  const a = mk([{ reps: 5 }]), b = mk([{ reps: 6 }]);
  b.blocks[0].weeks[0].sessions.push({ id: 'x', name: 'C', exercises: [] });
  a.skipped = [a.blocks[0].weeks[0].sessions[1].id, 'disparu'];
  assert.deepEqual(diffPrograms(a, b), { added: ['B, semaine 1, C'], removed: [], changed: ['B, semaine 1, A'] });
  const c = carryOver(a, b);
  assert.equal(c.id, a.id);
  assert.equal(c.blocks[0].weeks[0].sessions[0].id, a.blocks[0].weeks[0].sessions[0].id);
  assert.deepEqual(c.skipped, [a.blocks[0].weeks[0].sessions[1].id]);
  postpone(c, 0, 0, 0);
  assert.deepEqual(c.blocks[0].weeks[0].sessions.map(s => s.name), ['B', 'C', 'A']);
});
