# API Stratos (lecture pour le Dashboard)

Le serveur de synchro de Stratos (ex-Fonte) (`sync/`, un Cloudflare Worker + base D1 sur **ton** compte) expose une petite API en
**lecture seule** pour ton Dashboard.

## Clé
- Crée-la dans l'appli : **Réglages › Accès Dashboard › Créer une clé**. Elle commence par `fnt_` et n'est affichée qu'une fois.
- Le serveur ne garde que son empreinte SHA-256. Révocable à tout moment au même endroit.
- Lecture seule : elle ne peut ni écrire, ni synchroniser, ni gérer les appareils.
- **Les photos ne sont jamais accessibles** : elles ne quittent pas le téléphone.
- Limite : 60 appels par minute et par clé (au-delà : `429`).
- À ranger côté Dashboard dans un fichier ignoré par Git ou une variable d'environnement, jamais dans un dépôt.

## Appels
En-tête : `Authorization: Bearer fnt_…`. Réponses JSON, textes en français, dates ISO 8601 en UTC, poids en kg.
Erreurs : `{ "error": "message" }` avec 401 (clé absente, fausse ou révoquée), 403 (clé « poids » sur une route de
lecture), 405 (autre chose que GET), 429 (trop d'appels), 404.

**Commencer par `GET /v1/api/guide`** : la réponse décrit elle-même les routes, chaque champ, les unités, les libellés
(types de séries, matériel, muscles) et le nombre de données disponibles. Chaque réponse a aussi un champ `about`.

### `GET /v1/api/guide`
Description de l'API (version 2), `data` = nombre de séances, mesures, exercices perso et date du dernier changement.

### `GET /v1/api/workouts?limit=40`
Séances terminées, de la plus récente à la plus ancienne (`limit` de 1 à 500). Échauffements exclus.
```json
{
  "about": "…", "count": 128, "returned": 40,
  "workouts": [{
    "id": "uuid", "title": "J1 (lundi, salle)", "start": "2026-11-02T17:00:00.000Z", "end": "2026-11-02T18:05:00.000Z",
    "duration_min": 62, "note": "", "from_program": true,
    "totals": { "exercises": 5, "sets": 16, "reps": 98, "volume_kg": 6120 },
    "exercises": [{
      "exId": "squat", "title": "Squat (barre)", "muscle": "Quadriceps", "secondary": ["Fessiers"],
      "equipment": "Barre", "type": "kg", "type_label": "Poids et répétitions", "kg_meaning": "charge totale", "custom": false,
      "note": "", "best_e1rm": 116.7, "volume_kg": 1500,
      "sets": [{ "kg": 100, "reps": 5, "sec": null, "m": null, "type": "n", "type_label": "normale", "rpe": 8, "e1rm": 116.7, "record": false }]
    }]
  }]
}
```
- `kg` dépend du type d'exercice (`kg_meaning`) : charge totale (`kg`), **lest ajouté** au poids du corps (`pdc` :
  tractions, dips, muscle-up lestés ; 0 ou null = sans lest), assistance retirée (`assist`).
- `sec` : durée (gainage, figures comme la planche), `m` : distance (cardio).
- `rpe` : effort perçu de 6 à 10 (10 = plus aucune répétition en réserve), null si non noté.
- `e1rm` : 1RM estimé (Epley, séries de 12 reps au plus). `volume_kg` : kg × reps, exercices à charge seulement.
- `type` de série : `n` normale, `d` dégressive, `f` jusqu'à l'échec.

### `GET /v1/api/exercises`
Exercices faits ou créés : `exId`, nom, muscles, matériel, type, `sessions`, `last_done`, `best_e1rm`. `exId` est stable
(`app/src/exercises.js`) : c'est la clé pour relier un exercice à la table `LIFTS` du Dashboard.

### `GET /v1/api/measures`
`{ "units": { "poids": "kg", … }, "measures": [{ "date": "…", "values": { "poids": 82.5 }, "source": "sante" }] }`
Clés possibles : `poids` (kg), `gras` (%), `cou`, `epaules`, `poitrine`, `bras`, `taille`, `hanches`, `cuisse`, `mollet` (cm).
`source` : `sante` (Raccourci iPhone depuis Santé) ou `appli`.

### `GET /v1/api/ping`
`{ "ok": true }` si la clé est valide.

### Jamais exposés
Photos, programme, profil, max, tests de niveau, défis et courses.

## Tester
```
FONTE_URL=https://fonte-sync.<ton-sous-domaine>.workers.dev FONTE_KEY=fnt_… node sync/scripts/test-api.mjs
```

## Fonctionnement de la synchro (pour mémoire)
- Pas de compte : le premier appareil initialise le serveur (refusé ensuite), les autres s'associent avec un code à
  8 caractères valable 10 minutes et à usage unique (10 essais par minute au plus).
- Chaque élément a un `id` (UUID), un `updatedAt` et `deleted` : la version la plus récente gagne. Un `updatedAt` à plus
  de 24 h dans le futur est refusé.
- Tables synchronisées : `workouts`, `routines`, `folders`, `exercises`, `measures`, `tests`, `profile`, `attempts`, `runs`, `programs`. Jamais `photos` ni la séance en cours.
- Coût : offre gratuite Cloudflare (Workers 100 000 requêtes/jour, D1 5 Go) — très au-dessus d'un usage personnel.
