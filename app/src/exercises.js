import { MORE } from './exercises-more.js';

// Bibliothèque intégrée de Fonte (textes originaux). Les identifiants sont stables : ne jamais les renommer (historique, synchro, API).

export const MUSCLES = {
  pecs: { label: 'Pectoraux', group: 'Pectoraux' },
  dorsaux: { label: 'Grand dorsal', group: 'Dos' },
  trapezes: { label: 'Trapèzes', group: 'Dos' },
  lombaires: { label: 'Lombaires', group: 'Dos' },
  delt_ant: { label: 'Épaule antérieure', group: 'Épaules' },
  delt_lat: { label: 'Épaule latérale', group: 'Épaules' },
  delt_post: { label: 'Épaule postérieure', group: 'Épaules' },
  biceps: { label: 'Biceps', group: 'Bras' },
  triceps: { label: 'Triceps', group: 'Bras' },
  avant_bras: { label: 'Avant-bras', group: 'Bras' },
  quadriceps: { label: 'Quadriceps', group: 'Jambes' },
  ischios: { label: 'Ischio-jambiers', group: 'Jambes' },
  fessiers: { label: 'Fessiers', group: 'Jambes' },
  adducteurs: { label: 'Adducteurs', group: 'Jambes' },
  mollets: { label: 'Mollets', group: 'Jambes' },
  abdos: { label: 'Abdominaux', group: 'Tronc' },
  obliques: { label: 'Obliques', group: 'Tronc' },
  cardio: { label: 'Cardio', group: 'Cardio' }
};

export const EQUIPMENT = {
  barre: 'Barre',
  halteres: 'Haltères',
  poulie: 'Poulie',
  machine: 'Machine',
  smith: 'Machine guidée',
  kettlebell: 'Kettlebell',
  elastique: 'Élastique',
  pdc: 'Poids du corps',
  autre: 'Autre'
};

// kg : poids + reps · pdc : reps (+ lest facultatif) · assist : reps avec assistance (kg retirés)
// duree : secondes · cardio : secondes + distance (m)
export const TYPES = {
  kg: 'Poids et répétitions',
  pdc: 'Poids du corps (lest facultatif)',
  assist: 'Assisté (contrepoids)',
  duree: 'Durée',
  cardio: 'Durée et distance'
};

const E = (id, name, alias, muscle, secondary, equipment, type, desc) => ({ id, name, alias, muscle, secondary, equipment, type, desc });

const BASE = [
  // Pectoraux
  E('bench-bb', 'Développé couché (barre)', 'bench press, barbell bench', 'pecs', ['triceps', 'delt_ant'], 'barre', 'kg',
    'Allongé, omoplates serrées et pieds ancrés, descends la barre jusqu’au bas des pecs puis pousse en gardant les coudes un peu rentrés.'),
  E('incline-bb', 'Développé incliné (barre)', 'incline bench press', 'pecs', ['delt_ant', 'triceps'], 'barre', 'kg',
    'Banc à 30–45°. Descends la barre vers le haut de la poitrine, pousse à la verticale sans décoller les fesses.'),
  E('bench-db', 'Développé couché (haltères)', 'dumbbell bench press', 'pecs', ['triceps', 'delt_ant'], 'halteres', 'kg',
    'Haltères au niveau de la poitrine, avant-bras verticaux. Pousse en rapprochant légèrement les haltères en haut.'),
  E('incline-db', 'Développé incliné (haltères)', 'incline dumbbell press', 'pecs', ['delt_ant', 'triceps'], 'halteres', 'kg',
    'Banc incliné, descends lentement les haltères sur les côtés du haut des pecs, puis remonte en arc.'),
  E('fly-db', 'Écarté couché (haltères)', 'dumbbell fly', 'pecs', ['delt_ant'], 'halteres', 'kg',
    'Bras presque tendus et coudes fixes, ouvre en arc jusqu’à sentir l’étirement des pecs puis referme comme pour enlacer un tronc.'),
  E('cable-cross', 'Écarté à la poulie vis-à-vis', 'cable crossover, cable fly', 'pecs', ['delt_ant'], 'poulie', 'kg',
    'Un pas en avant entre les poulies, buste légèrement penché. Ramène les poignées devant toi en arc, coudes souples.'),
  E('pec-deck', 'Pec deck', 'machine fly, butterfly', 'pecs', ['delt_ant'], 'machine', 'kg',
    'Dos plaqué au dossier, referme les bras devant la poitrine en contrôlant, puis laisse revenir sans claquer les charges.'),
  E('pushup', 'Pompes', 'push up', 'pecs', ['triceps', 'delt_ant', 'abdos'], 'pdc', 'pdc',
    'Corps gainé en planche, mains un peu plus larges que les épaules. Descends la poitrine près du sol et repousse d’un bloc.'),

  // Dos : grand dorsal
  E('pullup', 'Tractions pronation', 'pull up', 'dorsaux', ['biceps', 'delt_post'], 'pdc', 'pdc',
    'Paumes vers l’avant, prise large. Tire les coudes vers les hanches jusqu’à passer le menton au-dessus de la barre.'),
  E('chinup', 'Tractions supination', 'chin up', 'dorsaux', ['biceps'], 'pdc', 'pdc',
    'Paumes vers toi, prise à largeur d’épaules. Monte poitrine vers la barre, redescends bras tendus.'),
  E('assisted-pullup', 'Tractions assistées (machine)', 'assisted pull up', 'dorsaux', ['biceps'], 'machine', 'assist',
    'À genoux sur la plateforme : le contrepoids allège la traction. Plus le poids est bas, plus c’est difficile.'),
  E('lat-pulldown', 'Tirage vertical à la poulie', 'lat pulldown', 'dorsaux', ['biceps', 'delt_post'], 'poulie', 'kg',
    'Cuisses bloquées, buste un peu en arrière. Tire la barre vers le haut de la poitrine en abaissant les épaules.'),
  E('row-bb', 'Rowing barre', 'barbell row, bent over row', 'dorsaux', ['trapezes', 'biceps', 'lombaires'], 'barre', 'kg',
    'Buste penché à 45°, dos plat. Tire la barre vers le nombril en serrant les omoplates, redescends sous contrôle.'),
  E('row-db', 'Rowing haltère un bras', 'one arm dumbbell row', 'dorsaux', ['trapezes', 'biceps'], 'halteres', 'kg',
    'Main et genou sur le banc, dos parallèle au sol. Monte l’haltère vers la hanche, coude près du corps.'),
  E('seated-row', 'Tirage horizontal à la poulie', 'seated cable row', 'dorsaux', ['trapezes', 'biceps'], 'poulie', 'kg',
    'Assis, buste droit. Tire la poignée vers le ventre en sortant la poitrine, puis laisse les bras s’allonger.'),
  E('straight-arm-pulldown', 'Pull-over à la poulie bras tendus', 'straight arm pulldown, cable pullover', 'dorsaux', ['triceps'], 'poulie', 'kg',
    'Debout face à la poulie haute, bras tendus. Ramène la barre jusqu’aux cuisses par un arc, sans plier les coudes.'),

  // Dos : trapèzes
  E('shrug-bb', 'Haussements d’épaules (barre)', 'barbell shrug', 'trapezes', ['avant_bras'], 'barre', 'kg',
    'Bras tendus, monte les épaules vers les oreilles, marque une pause en haut, redescends lentement. Pas de rotation.'),
  E('shrug-db', 'Haussements d’épaules (haltères)', 'dumbbell shrug', 'trapezes', ['avant_bras'], 'halteres', 'kg',
    'Haltères le long du corps, hausse les épaules à la verticale et tiens une seconde en haut.'),

  // Dos : lombaires
  E('deadlift', 'Soulevé de terre', 'deadlift', 'lombaires', ['fessiers', 'ischios', 'trapezes', 'quadriceps', 'avant_bras'], 'barre', 'kg',
    'Barre contre les tibias, dos neutre. Pousse le sol avec les jambes puis tends les hanches ; la barre reste collée aux jambes.'),
  E('back-ext', 'Extensions lombaires (banc 45°)', 'back extension, hyperextension', 'lombaires', ['fessiers', 'ischios'], 'pdc', 'pdc',
    'Hanches calées sur le coussin, descends le buste dos neutre puis remonte jusqu’à l’alignement, sans cambrer au-delà.'),

  // Épaules
  E('ohp', 'Développé militaire (barre)', 'overhead press, military press', 'delt_ant', ['triceps', 'delt_lat'], 'barre', 'kg',
    'Debout, fessiers serrés. Pousse la barre au-dessus de la tête en passant la tête « à travers » une fois la barre passée.'),
  E('db-shoulder-press', 'Développé épaules (haltères)', 'dumbbell shoulder press', 'delt_ant', ['triceps', 'delt_lat'], 'halteres', 'kg',
    'Assis dos calé, haltères à hauteur d’oreilles. Pousse vers le haut sans cogner les haltères.'),
  E('front-raise', 'Élévations frontales (haltères)', 'front raise', 'delt_ant', ['delt_lat'], 'halteres', 'kg',
    'Bras quasi tendus, monte les haltères devant toi jusqu’à hauteur des yeux, sans élan du buste.'),
  E('lateral-raise', 'Élévations latérales (haltères)', 'lateral raise, side raise', 'delt_lat', ['trapezes'], 'halteres', 'kg',
    'Coudes légèrement fléchis, monte les bras sur les côtés jusqu’à l’horizontale en menant par les coudes.'),
  E('upright-row', 'Tirage menton (barre)', 'upright row', 'delt_lat', ['trapezes', 'biceps'], 'barre', 'kg',
    'Prise un peu plus large que les épaules, monte la barre le long du corps jusqu’au bas du sternum, coudes au-dessus des mains.'),
  E('rear-delt-fly', 'Oiseau (haltères)', 'rear delt fly, reverse fly', 'delt_post', ['trapezes'], 'halteres', 'kg',
    'Buste penché presque à l’horizontale, ouvre les bras sur les côtés en gardant les coudes souples. Charge légère.'),
  E('face-pull', 'Face pull (poulie)', 'face pull', 'delt_post', ['trapezes', 'delt_lat'], 'poulie', 'kg',
    'Corde à hauteur du visage, tire vers le front en écartant les mains et en tournant les pouces vers l’arrière.'),

  // Biceps
  E('curl-bb', 'Curl barre', 'barbell curl', 'biceps', ['avant_bras'], 'barre', 'kg',
    'Coudes collés au buste, enroule la barre jusqu’aux épaules sans balancer, redescends bras tendus.'),
  E('curl-db', 'Curl haltères', 'dumbbell curl', 'biceps', ['avant_bras'], 'halteres', 'kg',
    'Alterné ou simultané, tourne les paumes vers le haut en montant. Coudes fixes.'),
  E('hammer-curl', 'Curl marteau', 'hammer curl', 'biceps', ['avant_bras'], 'halteres', 'kg',
    'Pouces vers le haut tout le long du mouvement, monte l’haltère vers l’épaule sans bouger le coude.'),
  E('preacher-curl', 'Curl au pupitre (barre EZ)', 'preacher curl, ez bar curl', 'biceps', ['avant_bras'], 'barre', 'kg',
    'Bras posés sur le pupitre, descends jusqu’à extension presque complète puis enroule. Pas de rebond en bas.'),

  // Triceps
  E('pushdown', 'Extension triceps à la poulie haute', 'triceps pushdown', 'triceps', [], 'poulie', 'kg',
    'Coudes collés au corps, pousse la barre ou la corde vers le bas jusqu’à bras tendus, remonte jusqu’à 90°.'),
  E('skullcrusher', 'Barre au front', 'skull crusher, lying triceps extension', 'triceps', [], 'barre', 'kg',
    'Allongé, bras verticaux. Plie seulement les coudes pour amener la barre vers le front, puis tends.'),
  E('overhead-ext', 'Extension triceps au-dessus de la tête (haltère)', 'overhead triceps extension', 'triceps', [], 'halteres', 'kg',
    'Haltère tenu à deux mains derrière la tête, coudes pointés vers le plafond. Tends les bras sans écarter les coudes.'),
  E('dips', 'Dips', 'dips, parallel bar dips', 'triceps', ['pecs', 'delt_ant'], 'pdc', 'pdc',
    'Aux barres parallèles, descends jusqu’à avoir les bras à 90°, puis repousse. Buste droit = triceps, penché = pecs.'),
  E('close-grip-bench', 'Développé couché prise serrée', 'close grip bench press', 'triceps', ['pecs', 'delt_ant'], 'barre', 'kg',
    'Mains à largeur d’épaules, coudes le long du corps. Descends vers le bas des pecs et pousse.'),

  // Avant-bras
  E('wrist-curl', 'Flexion des poignets', 'wrist curl', 'avant_bras', [], 'barre', 'kg',
    'Avant-bras posés sur les cuisses, paumes vers le haut. Laisse rouler la barre dans les doigts puis enroule les poignets.'),
  E('reverse-curl', 'Curl inversé', 'reverse curl', 'avant_bras', ['biceps'], 'barre', 'kg',
    'Paumes vers le bas, coudes fixes, monte la barre vers les épaules en gardant les poignets alignés.'),

  // Quadriceps
  E('squat', 'Squat (barre)', 'back squat', 'quadriceps', ['fessiers', 'adducteurs', 'lombaires'], 'barre', 'kg',
    'Barre sur les trapèzes, pieds à largeur d’épaules. Descends hanches en arrière, genoux dans l’axe des pieds, au moins jusqu’aux cuisses parallèles.'),
  E('front-squat', 'Squat avant', 'front squat', 'quadriceps', ['fessiers', 'abdos'], 'barre', 'kg',
    'Barre posée sur l’avant des épaules, coudes hauts. Buste très droit, descends profond.'),
  E('leg-press', 'Presse à cuisses', 'leg press', 'quadriceps', ['fessiers', 'adducteurs'], 'machine', 'kg',
    'Bas du dos plaqué, pieds au milieu de la plateforme. Descends jusqu’à 90° aux genoux, pousse sans verrouiller.'),
  E('leg-ext', 'Leg extension', 'leg extension', 'quadriceps', [], 'machine', 'kg',
    'Genoux alignés avec l’axe de la machine. Tends les jambes, tiens une seconde en haut, redescends lentement.'),
  E('lunge-db', 'Fentes (haltères)', 'dumbbell lunge', 'quadriceps', ['fessiers', 'ischios'], 'halteres', 'kg',
    'Grand pas en avant, descends le genou arrière près du sol, repousse avec la jambe avant. Compte les reps par jambe.'),
  E('bulgarian', 'Squat bulgare', 'bulgarian split squat', 'quadriceps', ['fessiers'], 'halteres', 'kg',
    'Pied arrière posé sur un banc. Descends verticalement sur la jambe avant, genou au-dessus du pied.'),

  // Ischio-jambiers
  E('rdl', 'Soulevé de terre roumain', 'romanian deadlift, rdl', 'ischios', ['fessiers', 'lombaires'], 'barre', 'kg',
    'Jambes presque tendues, pousse les hanches en arrière en glissant la barre le long des cuisses jusqu’à l’étirement des ischios.'),
  E('leg-curl', 'Leg curl allongé', 'lying leg curl, hamstring curl', 'ischios', ['mollets'], 'machine', 'kg',
    'À plat ventre, hanches collées au banc. Ramène les talons vers les fesses puis redescends sous contrôle.'),
  E('good-morning', 'Good morning', 'good morning', 'ischios', ['lombaires', 'fessiers'], 'barre', 'kg',
    'Barre sur les trapèzes, genoux souples. Bascule le buste en avant hanches en arrière, dos plat, puis redresse-toi.'),

  // Fessiers
  E('hip-thrust', 'Hip thrust (barre)', 'hip thrust, glute bridge', 'fessiers', ['ischios'], 'barre', 'kg',
    'Haut du dos sur un banc, barre sur les hanches. Pousse dans les talons jusqu’à l’alignement épaules-hanches-genoux.'),
  E('abduction', 'Abduction (machine)', 'hip abduction', 'fessiers', [], 'machine', 'kg',
    'Assis, ouvre les cuisses contre les coussins, marque une pause en position ouverte, referme lentement.'),
  E('glute-kickback', 'Extension de hanche à la poulie', 'cable kickback, glute kickback', 'fessiers', ['ischios'], 'poulie', 'kg',
    'Sangle à la cheville, buste légèrement penché. Pousse la jambe vers l’arrière sans cambrer le bas du dos.'),

  // Mollets
  E('calf-standing', 'Mollets debout (machine)', 'standing calf raise', 'mollets', [], 'machine', 'kg',
    'Avant des pieds sur la marche, talons dans le vide. Monte sur la pointe le plus haut possible, descends en étirement.'),
  E('calf-seated', 'Mollets assis (machine)', 'seated calf raise', 'mollets', [], 'machine', 'kg',
    'Genoux sous le coussin, monte les talons au maximum, tiens une seconde, redescends complètement.'),

  // Abdominaux et gainage
  E('crunch', 'Crunch', 'crunch, sit up', 'abdos', [], 'pdc', 'pdc',
    'Allongé genoux pliés, enroule le haut du dos en rapprochant les côtes du bassin. Le bas du dos reste au sol.'),
  E('hanging-leg-raise', 'Relevés de jambes suspendu', 'hanging leg raise', 'abdos', ['obliques'], 'pdc', 'pdc',
    'Suspendu à la barre, monte les jambes en enroulant le bassin, sans balancer. Version genoux pliés pour débuter.'),
  E('ab-wheel', 'Roue abdominale', 'ab wheel rollout', 'abdos', ['lombaires', 'dorsaux'], 'autre', 'pdc',
    'À genoux, roule vers l’avant en gardant le dos rond et le ventre serré, reviens avant que le bas du dos se creuse.'),
  E('cable-crunch', 'Crunch à la poulie haute', 'cable crunch', 'abdos', ['obliques'], 'poulie', 'kg',
    'À genoux face à la poulie, corde derrière la tête. Enroule le buste vers les genoux, hanches immobiles.'),
  E('plank', 'Gainage (planche)', 'plank', 'abdos', ['obliques', 'delt_ant'], 'pdc', 'duree',
    'Sur les avant-bras, corps aligné de la tête aux talons, fessiers et abdos serrés. Respire, ne laisse pas tomber le bassin.'),

  // Cardio
  E('rowing-machine', 'Rameur', 'rowing machine, rower', 'cardio', ['dorsaux', 'quadriceps'], 'machine', 'cardio',
    'Pousse d’abord avec les jambes, puis bascule le buste et tire la poignée vers le bas des côtes. Retour dans l’ordre inverse.'),
  E('treadmill', 'Tapis de course', 'treadmill, running', 'cardio', ['quadriceps', 'mollets'], 'machine', 'cardio',
    'Échauffe-toi 3 à 5 minutes en marche rapide, puis cours à allure régulière, sans te tenir aux barres.'),
  E('bike', 'Vélo d’appartement', 'stationary bike, cycling', 'cardio', ['quadriceps'], 'machine', 'cardio',
    'Selle réglée pour une jambe presque tendue en bas. Pédale avec une cadence régulière, buste relâché.')
];

export const LIBRARY = [...BASE, ...MORE];

export const norm = s => (s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function search(list, q, muscle, equipment) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  return list.filter(e =>
    (!muscle || e.muscle === muscle || (muscle.startsWith('g:') && MUSCLES[e.muscle]?.group === muscle.slice(2))) &&
    (!equipment || e.equipment === equipment) &&
    words.every(w => norm(`${e.name} ${e.alias} ${MUSCLES[e.muscle]?.label || ''}`).includes(w))
  ).sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
