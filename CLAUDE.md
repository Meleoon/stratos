# Stratos, ex-Fonte (PWA de musculation, iPhone)

- Choix validés (déc. 2026) : PWA Vite + Preact + Dexie, dépôt public + GitHub Pages, synchro future Cloudflare Workers + D1,
  pas de compte (appareil associé par code), kg seulement, français, thème sombre graphite / orange braise.
- Inspiré de Hevy pour les fonctions seulement : aucun texte, image, nom ou donnée copiés de Hevy.
- JAMAIS de clé, secret ou donnée perso dans le dépôt (secrets Cloudflare : `wrangler secret`, GitHub Secrets).
- Apparence : 8 styles × jour/nuit dans `app/src/themes.css` (variables CSS par `[data-theme]` / `[data-mode]`), choix stocké en localStorage (`theme.js`), pas de couleur en dur dans `style.css`.
- Partage : tout import passe par `validateShare` (`app/src/share.js`) qui reconstruit chaque objet ; ajouter un cas piégé dans `share.test.js` à chaque nouveau champ.
- Photos (table `photos`, Dexie v2) : jamais dans SYNCED, l’export JSON, la synchro ni l’API ; suppression réelle (seule exception à la suppression douce).
- Chaque enregistrement synchronisable a `id` (UUID créé sur le téléphone), `updatedAt` (ms) et `deleted` (suppression douce) :
  ne jamais supprimer pour de vrai ni réutiliser un id. Les `id` de `app/src/exercises.js` et `exercises-more.js` sont stables (testés par `exercises.test.js`) (historique, API, Dashboard).
- Séance en cours : clé `active` de la table `kv`, réécrite à chaque modification. Séances finies : table `workouts`
  (séries `type` n/w/d/f, `kg`, `reps`, `sec`, `m`, `rpe`, `pr`).
- Pendant la séance : pavé numérique maison (pas le clavier iOS). Pas de vibration sur iPhone ; repos = son + flash + Wake Lock.
- Serveur de synchro : `sync/` (Worker + D1, une seule personne par serveur). Tests : `cd sync && npm test` (fausse D1 sur node:sqlite). Déploiement : `cd sync && npm run deploy` après `npx wrangler login`. Aucun secret à stocker : jetons et clés générés à l’exécution, seule leur empreinte est en base.
- Tests : `cd app && npm test` ; aperçu : `.claude/launch.json` (« fonte », port 4173, version build avec service worker :
  recharger deux fois après un build pour voir la nouvelle version).
- Le Dashboard (E:\Perso\Dashboard\dashboard-persoV7) lira les données par son `server.js` (format de `/api/hevy`) ; nouveaux
  noms d'exercices → table `LIFTS` de son `public/modules5.js`.
- Niveau : seuils, pondérations, conditions et sources dans `app/src/baremes.json` (jamais dans le code) ; calcul pur dans `ranks.js` (testé par `ranks.test.js`, dont l'exemple 3,85 → B). Tables `tests` et `profile` (Dexie v3) synchronisées mais jamais exposées par l'API Dashboard. Toujours afficher « barème estimé ».
- Percentile force : `app/src/opl.json` (centiles OpenPowerlifting, régénérés par `tools/baremes/opl_pct.py`, données brutes jamais commitées) ; affiché « mieux que X % des compétiteurs », à côté du rang.
- Défis : paliers E → S et objectifs dans `app/src/defis.js` (logique pure, testée par `defis.test.js`), compteur manuel (pas de caméra), résultats « déclaré ». Tables `attempts` (instants des répétitions = fantôme de série) et `runs` (Dexie v4, synchronisées, jamais dans l'API Dashboard) : une course ne garde que [secondes, mètres], jamais de coordonnées GPS. Toute ligne lue passe par `okAttempt` / `okRun`.
- Programme : table `programs` (Dexie v5, synchronisée, jamais dans l'API Dashboard), données perso importées seulement (format `{app:'stratos',kind:'programme',v:1}`, validé par `validateProgram` de `app/src/program.js`, testé par `program.test.js`). Avancement par séquence calculé depuis `workout.prog = {programId, sessionId}` et `program.skipped`. Choix par défaut et suites : `DECISIONS.md`. Navigation : Séance, Programme, Historique, Progrès, Exercices ; Réglages par l'icône de l'écran Séance.
- Surcharge : `app/src/overload.js` (pur, testé par `overload.test.js`), règles en kv `rules`, corrections apprises en kv `obias` (local). Calisthénie : `app/src/skills.js` (chaînes, critères provisoires), critères des vidéos importés en kv `knowledge` (local, jamais embarqués). Niveau atteint : `profile.skills`, objectifs : `profile.goals`, max saisis : `profile.maxes` ({exId: {kg, at, auto}}, base des % du programme, relevés seuls par `raiseMaxes` en fin de séance). Le moteur sert aussi aux routines et séances libres (progression depuis la dernière séance).
- Navigation : Accueil, Séance (séance en cours, sinon séance libre et routines), Programme, Historique, Progrès, Exercices ; Réglages depuis l'Accueil. Programme : champ `guide` (synthèse du PDF, sections de texte, validé par `validateProgram`), écrit par le script privé `E:\Perso\Stratos-prive\guide_programme.py`. Densité compacte par défaut (`data-density`, `theme.js`). Écran Programme volontairement simple : `brief` (pourquoi, but, comment, `beat` = paliers à dépasser comparés à `bestOf`/max) et `link` (https seulement, lien vers le Google Doc, jamais dans le dépôt), `tm` (training max : kg retirés du max pour les %, par type `kg`/`pdc`, appliqué par `suggest` aux séances du programme) ; tout le reste replié.
- Poids depuis Santé : `POST /v1/api/weight` avec une clé `scope = 'poids'` (écriture seule, migration `0002_key_scope.sql`). Une pesée par jour (`id = poids-AAAA-MM-JJ`).
- Données privées hors dépôt : `E:\Perso\Stratos-prive\` (programme converti depuis le PDF et son script).
