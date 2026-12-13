// Conseils de technique (textes originaux, généraux) pour les exercices techniques et de calisthénie.
// Ce sont des repères d'usage courant, pas des certitudes : en cas de douleur, on arrête et on demande un avis.
// Les critères tirés de tes vidéos s'ajoutent par le fichier de critères (Progrès › Figures), jamais embarqués ici.
const OG = 'Steven Low, Overcoming Gravity, 2e éd. (2016)';
const NSCA = 'NSCA, Essentials of Strength Training and Conditioning, 4e éd. (2016)';
const SS = 'Mark Rippetoe, Starting Strength, 3e éd. (2011)';

const PLANCHE = {
  cues: ['Bras verrouillés, coudes tournés vers l’extérieur ou l’avant.', 'Omoplates écartées (dos légèrement arrondi) et abaissées.', 'Épaules devant les mains : plus elles avancent, plus c’est dur.'],
  errors: ['Coudes fléchis pour « tricher » le maintien.', 'Hanches trop basses ou trop hautes par rapport aux épaules.', 'Poignets froids : échauffe-les avant chaque séance.'],
  approach: ['Planche penchée, pompes pseudo-planche, maintiens en appui sur parallettes.', 'Régression : revenir au niveau groupé ou réduire la durée.'],
  check: ['Filme-toi de profil : épaules, hanches et pieds alignés à l’horizontale au niveau visé.', 'Tenir le temps cible sans plier les bras sur toutes les séries.'],
  sources: [OG]
};
const FL = {
  cues: ['Bras tendus, omoplates abaissées et serrées vers l’arrière.', 'Pousse la barre vers les hanches, comme un tirage bras tendus.', 'Bassin en rétroversion, fessiers serrés.'],
  errors: ['Bras fléchis.', 'Hanches qui tombent sous la ligne des épaules.', 'Dos creusé au niveau jambes tendues.'],
  approach: ['Tractions en front lever groupé, tirage bras tendus à la poulie, négatives en front lever.', 'Régression : niveau groupé ou maintiens plus courts.'],
  check: ['De profil, ligne épaule-hanche horizontale.', 'Temps cible tenu sans plier les bras.'],
  sources: [OG]
};

export const TIPS = {
  pullup: {
    cues: ['Pars bras tendus, épaules engagées (abaissées) avant de tirer.', 'Tire les coudes vers les côtes, poitrine vers la barre.', 'Corps gainé, jambes serrées, sans balancier.'],
    errors: ['Demi-répétitions (bras jamais tendus en bas).', 'Menton qui ne passe pas la barre.', 'Élan des jambes (kip) quand on vise la force stricte.'],
    approach: ['Négatives lentes (3 à 5 s), tractions scapulaires, rowing inversé.', 'Élastique d’assistance ou machine si moins de 3 répétitions strictes.'],
    check: ['Bras tendus en bas, menton au-dessus de la barre en haut, sans élan.'],
    sources: [OG, NSCA]
  },
  dips: {
    cues: ['Épaules basses, poitrine légèrement en avant.', 'Descends jusqu’à ce que l’épaule passe sous le coude, sans forcer au-delà de ton amplitude.', 'Coudes près du corps, poignets alignés avec les avant-bras.'],
    errors: ['Épaules qui remontent vers les oreilles.', 'Rebond en bas de la descente.', 'Amplitude trop courte.'],
    approach: ['Dips entre deux bancs, négatives lentes, maintiens en appui bras tendus.'],
    check: ['Épaule sous le coude en bas, bras verrouillés en haut, descente contrôlée.'],
    sources: [OG]
  },
  'muscle-up': {
    cues: ['Tire haut et vers la barre : vise la poitrine basse à la barre, pas le menton.', 'Passe les poignets au-dessus de la barre rapidement (prise un peu plus haute, « fausse prise » possible).', 'Enchaîne tirage, passage et poussée en un seul mouvement.'],
    errors: ['Un bras qui passe avant l’autre (le « poulet »).', 'Trop de balancier, qui cache un manque de tirage.', 'Coudes qui s’ouvrent au passage.'],
    approach: ['Tractions poitrine à la barre, dips sur barre droite, muscle-up négatifs, travail du passage avec élastique.'],
    check: ['Passage symétrique, bras verrouillés au-dessus de la barre.'],
    sources: [OG]
  },
  'tuck-planche': PLANCHE, 'adv-tuck-planche': PLANCHE, 'straddle-planche': PLANCHE, 'full-planche': PLANCHE, 'planche-lean': PLANCHE,
  'tuck-front-lever': FL, 'adv-tuck-front-lever': FL, 'one-leg-front-lever': FL, 'straddle-front-lever': FL, 'full-front-lever': FL,
  handstand: {
    cues: ['Bras verrouillés, épaules poussées vers les oreilles.', 'Corps aligné : bassin au-dessus des épaules, côtes rentrées.', 'Corrige l’équilibre avec les doigts (vers l’avant) et la paume (vers l’arrière).'],
    errors: ['Dos creusé en banane.', 'Épaules fermées (bras pas dans l’axe du corps).', 'Regarder trop loin devant les mains.'],
    approach: ['Équilibre ventre face au mur, montées contrôlées, sortie en roue (« cartwheel ») pour tomber sans risque.'],
    check: ['Ligne poignet-épaule-hanche-cheville verticale, tenue sans pas des mains.'],
    sources: [OG]
  },
  'l-sit': {
    cues: ['Pousse le sol, épaules abaissées.', 'Jambes tendues, pointes de pieds tendues, quadriceps serrés.'],
    errors: ['Épaules qui remontent.', 'Genoux fléchis ou jambes qui tombent sous l’horizontale.'],
    approach: ['L-sit une jambe, genoux groupés, appui sur parallettes pour plus d’espace.'],
    check: ['Jambes à l’horizontale ou au-dessus, bras tendus, temps cible tenu.'],
    sources: [OG]
  },
  squat: {
    cues: ['Pieds à largeur d’épaules, pointes légèrement ouvertes.', 'Gainage avant de descendre (inspire, bloque).', 'Genoux dans l’axe des pieds, descends au moins hanches au niveau des genoux.'],
    errors: ['Genoux qui rentrent à la montée.', 'Talons qui décollent.', 'Bassin qui monte avant les épaules.'],
    approach: ['Squat gobelet, squat sur box, squat marqué (pause en bas) pour la position.'],
    check: ['Filme de profil : barre au-dessus du milieu du pied du début à la fin.'],
    sources: [SS, NSCA]
  },
  'bench-bb': {
    cues: ['Omoplates serrées et abaissées, pieds ancrés au sol.', 'Barre descendue sur le bas des pectoraux, avant-bras verticaux.', 'Pousse la barre en arrière vers les épaules en remontant.'],
    errors: ['Rebond sur la poitrine.', 'Fesses qui décollent du banc.', 'Coudes complètement ouverts à 90°.'],
    approach: ['Développé marqué (pause sur la poitrine), pompes, développé haltères.'],
    check: ['Trajet régulier, même point de contact à chaque répétition.'],
    sources: [SS, NSCA]
  },
  deadlift: {
    cues: ['Barre au-dessus du milieu du pied, tibias proches de la barre.', 'Dos neutre, dorsaux engagés (« plie la barre »).', 'Pousse le sol avec les jambes, la barre frôle les jambes.'],
    errors: ['Dos qui s’arrondit sous la charge.', 'Barre qui s’éloigne du corps.', 'Hanches qui montent trop vite au départ.'],
    approach: ['Soulevé de terre roumain, soulevé partiel, travail à charge légère et vitesse.'],
    check: ['Dos neutre du sol au verrouillage.'],
    sources: [SS, NSCA]
  }
};
TIPS['chest-to-bar'] = TIPS.pullup; TIPS['wide-pullup'] = TIPS.pullup; TIPS['straight-bar-dips'] = TIPS.dips; TIPS['negative-muscle-up'] = TIPS['muscle-up'];
TIPS.rdl = TIPS.deadlift; TIPS['wall-handstand'] = TIPS.handstand; TIPS['v-sit'] = TIPS['l-sit'];
