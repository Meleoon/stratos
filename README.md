# Stratos

Carnet de musculation personnel : PWA pour iPhone, fonctionne hors ligne, données stockées d'abord sur le téléphone.

- `app/` : l'application (Vite + Preact, IndexedDB via Dexie, service worker via vite-plugin-pwa).
- Déploiement : chaque push sur `main` publie `app/` sur GitHub Pages (`.github/workflows/deploy-app.yml`).
- Aucune clé, aucun secret, aucune donnée personnelle dans ce dépôt.

## Développer

```
cd app
npm install
npm run dev      # http://localhost:5173 (aussi accessible depuis le téléphone sur le même Wi-Fi)
npm test         # calculs (1RM, disques, échauffement, records)
npm run build    # version de production dans app/dist
```

## Installer sur iPhone

Ouvrir l'adresse GitHub Pages dans Safari → Partager → « Sur l'écran d'accueil ». Ouvrir ensuite l'appli depuis l'icône
(pas depuis Safari) : c'est ce mode qui garde les données et marche hors ligne.

## Avancement

1. ✅ MVP : séance (chrono, séries, types, supersets, repos, RPE, notes, records, disques, échauffement, écran allumé,
   sauvegarde continue), routines et dossiers, bibliothèque d’exercices, historique, export/import JSON.
2. ✅ A : graphiques par exercice (période, 1RM, charge, volume, reps), records datés, comparaison de séances, « Refaire », bannière de record.
   ✅ B : onglet Progrès (stats par période, séries par muscle, régularité réglable, calendrier, carte annuelle).
   ✅ C : bibliothèque de 295 exercices (textes originaux), schéma des muscles, lien vidéo perso.
   ✅ Apparence : 8 styles en jour et nuit.
   ✅ E : partage de routine par lien ou fichier, aperçu, validation stricte (`share.js`, testée par `share.test.js`).
   ✅ F : suivi physique (mensurations et courbes, photos par pose compressées et sans métadonnées, comparaison avant/après). Photos locales uniquement.
   ✅ G : bilans mensuel et annuel (comparés à la période précédente) + image 1080×1350 à partager.
   ✅ H : synchro Cloudflare Workers + D1 (`sync/`, en ligne), clés Dashboard, `docs/API.md`.
   ✅ Niveau : 12 tests, rangs E → S par test, compétence et global, barèmes estimés dans `app/src/baremes.json`
      (femmes et tranches d'âge dérivées d'OpenPowerlifting et des tables d'Alan Jones, scripts dans `tools/baremes/`),
      historique, avant/après, rappel de retest, forces et faiblesses, carte de rang à partager.
      Force : position parmi les compétiteurs OpenPowerlifting (`app/src/opl.json`, `tools/baremes/opl_pct.py`).
   ✅ Défis : paliers E → S (pompes, tractions, muscle-ups, compteur manuel), fantôme d'une série,
      course GPS contre une course précédente (temps et distance seulement, pas de parcours).
3. ✅ Synchro : voir H ci-dessus.
4. ✅ Lecture depuis le Dashboard (`server.js` : `/api/hevy` lit Fonte dès que `fonte.json` existe).
5. ✅ Programme : import JSON contrôlé (« Voici ce que j'ai compris »), blocs, semaines, phases, séance du jour par séquence,
   Passer / Décaler, édition complète, versions et annuler / rétablir, comparaison au réimport avec avancement gardé.
   Le programme perso n'est jamais dans ce dépôt : il s'importe depuis un fichier privé.
6. ✅ Surcharge progressive : `app/src/overload.js` (testé), charge et reps proposées avec explication, règles modifiables
   (Réglages › Règles de progression), apprentissage des corrections, RPE en deux appuis.
7. ✅ Calisthénie : chaînes de niveaux (`app/src/skills.js`), passage proposé en séance, écran Progrès › Figures,
   critères provisoires remplacés par un fichier de critères importé (tiré de tes vidéos, jamais embarqué).
8. ✅ Accueil (flamme, rang, prochaine séance, défi du jour, objectifs, calendrier), densité compacte, graphiques de volume
   et de répétitions, poids seul (anciennes mensurations masquées et exportables), poids depuis Santé par Raccourci iPhone
   (`POST /v1/api/weight`, clé d'écriture seule), bibliothèque avec 10 plus utilisés, épingles, schémas animés et conseils.
