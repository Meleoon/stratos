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
- **L'import du PDF** produira ce format dès réception du fichier : le lecteur sera écrit pour sa mise en page.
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

