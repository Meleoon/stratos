# Décisions (Programme, surcharge, accueil…)

Choix pris par défaut, révisables. Date : 13/12/2026.

## Données privées
- **Le PDF du programme, les vidéos et tout ce qui en est tiré** sont des données personnelles et ne sont jamais commités :
  - le programme extrait et le fichier de critères tirés des vidéos ;
  - ils restent hors du dépôt (`E:\Perso\Stratos-prive\` proposé) ;
  - `.gitignore` bloque aussi `prive/`, `*.pdf` et les formats vidéo, par sécurité.
- **L'appli est publique (GitHub Pages)** : rien de ce qui est embarqué dans l'appli ne doit en venir.
  - Ton programme et les critères issus de tes vidéos entrent dans l'appli par **import** (comme une sauvegarde), puis restent sur le téléphone et sur ton serveur.
  - Seuls des critères provisoires écrits par moi, marqués « à valider d'après les vidéos », sont embarqués.
- Tout import (programme, critères) passe par un validateur qui reconstruit chaque objet, sur le modèle de `validateShare`, avec des cas piégés testés.

## Programme
- **Progression par séquence, pas par calendrier.**
  - La séance du jour est la prochaine séance non faite de la semaine en cours, dans l'ordre.
  - Boutons « Passer » et « Décaler ».
  - La semaine avance quand toutes ses séances sont faites ou passées.
  - Un rappel apparaît si une semaine dure plus de 9 jours.
- **Autres sports** (handball, sport collectif) : jours fixes réglables (mar, mer, ven), affichés comme « jours de charge » dans la semaine. Ils ne sont jamais comptés dans le programme.
- **Phases** : affichées seulement si le PDF en contient.
- **Versions** :
  - chaque enregistrement garde la version précédente, les 30 dernières sur le téléphone ;
  - annuler / rétablir pendant l'édition.

## Navigation
- **Les 5 onglets** deviennent : Accueil, Programme, Historique, Progrès, Exercices.
  - Les Réglages s'ouvrent depuis une icône de l'Accueil.
  - Les routines libres restent accessibles depuis Programme.
- **Densité** : réglage Compact / Normal, Compact par défaut. La dernière demande en date est une interface plus serrée. Les cases de saisie des séries gardent au moins 44 px.

## Mensurations
- **Seul le poids est affiché.**
  - Les autres mesures ne sont pas effacées : elles restent dans la base, la sauvegarde et la synchro, simplement masquées. Rien n'est perdu, donc aucune suppression n'est nécessaire.
  - Un export est proposé quand même.
- **Les photos de progression sont gardées** : ce ne sont pas des mensurations.

## RPE
- **Le RPE existe déjà** (colonne optionnelle, pas de 0,5, exposé par l'API).
- **Nouveau** :
  - la colonne est affichée d'office quand le programme fixe un RPE cible ;
  - après la coche d'une série, des pastilles 6 · 6,5 … 10 permettent de saisir le RPE en un appui (deux appuis en tout).

## Flamme
- Le compteur = le **nombre de jours de séance** de la série en cours.
- La série continue tant qu'il y a moins de 7 jours entre deux jours de séance.
- La flamme s'éteint au 7ᵉ jour sans séance.
- Elle vacille quand il reste 2 jours ou moins.

## Défi du jour
- Il est tiré des tests et défis existants : la compétence la plus faible, un test court, jamais la même zone que la séance lourde du jour.
- Il se valide avec le compteur manuel existant.

## Import du programme (étape 1, faite)
- **Format d'échange** : `{ app: 'stratos', kind: 'programme', v: 1, program }`, validé par `validateProgram` (`app/src/program.js`) avec des cas piégés testés.
- **Ton PDF** est un guide rédigé (texte et tableaux), pas une grille semaine par semaine : un lecteur de PDF dans l'appli serait fragile pour un seul document. Il a donc été converti une fois au format d'import, par un script privé : `E:\Perso\Stratos-prive\programme_street_building.py` → `programme-street-building.json` (hors dépôt). Pour une nouvelle version du PDF : on met le script à jour et tu réimportes ; l'écran de comparaison montre les différences et garde ton avancement.
- **Exercice non reconnu à l'import :**
  - une seule piste dans la bibliothèque : elle est choisie d'office ;
  - plusieurs pistes : l'import est bloqué jusqu'à ton choix ;
  - aucune piste : création d'un exercice perso, dont tu choisis le muscle.
- **Séance lancée depuis le programme** : les cibles du programme passent avant la dernière séance. Pour une plage 6–8, la cible affichée est 8, en attendant le moteur de l'étape 3.
- **Pas encore fait** (étape 2) : bouton « Décaler », annuler / rétablir, historique des versions, comparaison au réimport.

## Sources pour les progressions de calisthénie (étape 4)
- **Chaînes YouTube fournies par toi :** @nathan_swa, @sm_sw, @brieucledantec7422, @lucasjlm__, @EricFlag, @Leevan_ns.
- **Méthode :**
  - les vidéos ne sont ni téléchargées ni copiées dans l'appli ;
  - les critères en sont tirés et reformulés, avec la source citée (chaîne, titre de la vidéo) ;
  - le tout dans un fichier de connaissances que tu valides, importé dans l'appli et jamais embarqué.

## Ton programme converti (choix de construction)
- 25 semaines : Fondations (8, le minimum indiqué), Entrée dans le lest (4), Cycle 1 (13 : volume 4, puissance 4, décharge 1, force 3, test 1).
- Le PDF fait avancer les étapes quand les objectifs sont validés, pas à date fixe : si tu valides plus tôt, passe les semaines restantes ; plus tard, duplique une semaine.
- Formats au poids du corps selon ton max : les séries sont en « reps libres » avec la règle en note.
- Les % portent sur la charge ajoutée (lestés) ou totale (squat, bench) ; affichés en note et convertis en kg par le moteur quand ton max est connu.
- Séance libre du mercredi et mode « semaine chargée » : en note du programme, pas en séances.

## Versions et annuler (étape 2)
- Les 30 dernières versions restent sur le téléphone (clé kv `pv:<id>`), pas synchronisées : un autre appareil repart de la version actuelle.

## Surcharge progressive (étape 3)
- Paliers par défaut : barre 2,5 kg, haltères 2 kg, poulie 2,5 kg, machine 5 kg, lest 1,25 kg (modifiables).
- Règles : RPE plus bas que prévu → +1 palier (+2 si 2 points d'écart), plafonné à +5 % ; RPE trop haut, RPE 10 ou reps manquées → même charge ; reps manquées 2 fois → −5 % ; 3 fois → décharge −10 % ; pause de plus de 21 jours → −10 % ; double progression pour hypertrophie et endurance ; nouveau format de reps → charge recalculée depuis le max estimé.
- Programme prioritaire : charge proposée entre −10 % et +5 % de la charge écrite.
- « Apprendre » : si tu corriges la proposition dans le même sens 2 fois sur 3, elle se décale d'un palier au plus.

## Calisthénie (étape 4)
- Chaînes : planche, front lever, équilibre, muscle-up, L-sit. Critères provisoires (ex. 15 s en straddle → full planche), marqués « à valider d'après les vidéos ».
- Le passage est proposé au lancement de la séance, jamais imposé : « Passer au niveau » ou « Pas maintenant » ; retour en arrière dans Progrès › Figures.
- La forme correcte ne se mesure pas : l'appli te demande de ne valider que si elle était propre.

## Accueil (étape 5)
- Objectifs de départ : tractions 15, muscle-up 5, dips 20 (repères de ton PDF) ; squat, développé couché et poids sans cible tant que tu n'en fixes pas.
- Les Routines et la séance libre s'ouvrent depuis l'Accueil ; la séance en cours remplace l'Accueil (onglet renommé « Séance »).

## Poids et Santé (étape 7)
- Recommandé : un Raccourci iPhone (gratuit, natif). Health Auto Export n'envoie vers un serveur (REST) que dans sa version payante : écarté.
- Clé dédiée à l'envoi du poids : elle ne peut rien lire ; la clé Dashboard ne peut rien écrire.

## Bibliothèque (étape 8)
- Schémas : personnage animé dessiné en SVG (une vingtaine de mouvements clés), quelques Ko, hors ligne. Pas de 3D : trop lourd pour le gain.
- Conseils : textes originaux et généraux, sources citées (livres de référence) ; les conseils tirés de tes vidéos s'ajoutent par le fichier de critères.
- Épingles : jusqu'à 10, sur ce téléphone.

## Critères tirés des vidéos
- Sous-titres seulement (aucune vidéo téléchargée) de 21 tutoriels de nathan_swa, sm_sw, brieucledantec7422 et lucasjlm__ ; EricFlag et Leevan_ns écartés (vlogs et défis, pas de progressions chiffrées).
- Fichier : `E:\Perso\Stratos-prive\criteres-videos.json` (textes reformulés, liens vers les vidéos), sous-titres bruts dans `E:\Perso\Stratos-prive\videos\`. À importer dans Progrès › Figures.
- Critères retenus : planche penchée 20 s, groupée 15 s, groupée avancée 8 s, straddle 8 s ; front lever groupé 10 s, avancé 10 s, une jambe 7 s ; équilibre au mur 30 s ; 15 tractions ; négatives de muscle-up 3 × 3.
- Sans chiffre dans les vidéos, donc provisoires : straddle → full front lever, tractions poitrine à la barre, muscle-up lesté, L-sit → V-sit.
