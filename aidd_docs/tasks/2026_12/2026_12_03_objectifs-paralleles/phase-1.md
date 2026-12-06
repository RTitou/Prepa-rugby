---
status: done
---

# Instruction: Filet de sécurité : figer les semaines et la sauvegarde actuelles

## Architecture projection

```txt
.
└── tests/
    ├── ✏️ helpers.ts
    ├── engine/
    │   ├── ✏️ buildWeek.test.ts
    │   └── ✅ noObjectiveBaseline.test.ts
    └── data/
        └── ✅ backupV1Fixture.test.ts
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | Construire des entrées `buildWeek` représentatives sans épreuve : saison avec match, saison sans match, deux matchs rapprochés, intersaison S3, blessure genou, débutant, objectif endurance | Entrées prêtes, date du jour fixée | system |
| Happy path | Appeler `buildWeek` sur chaque entrée et comparer à un instantané enregistré | Les instantanés sont créés et passent sur le code actuel | system |
| Edge case | Importer un fichier de sauvegarde au schéma 1 (avec profil, matchs, plans, journaux) | Import accepté, toutes les lignes relues à l'identique | system |
| Teardown | Base de test remise à zéro (`fake-indexeddb`, `tests/setup.ts`) | Aucune donnée ne reste entre deux tests | system |

## Tasks to do

### `1)` Instantanés des semaines sans épreuve

> Garantir qu'un joueur sans épreuve garde exactement les mêmes semaines après le chantier.

1. Déplacer la fonction locale `input()` de `tests/engine/buildWeek.test.ts` dans `tests/helpers.ts` (sous le nom `buildWeekInput`) et l'utiliser dans les deux fichiers.
2. Créer `tests/engine/noObjectiveBaseline.test.ts` avec les sept cas ci-dessus.
3. Comparer jours, séances, exercices et raisons par `toMatchSnapshot`.
4. Vérifier que `npm test` passe.

### `2)` Fichier de sauvegarde au schéma 1

> Garantir qu'une sauvegarde faite aujourd'hui s'importera encore après le passage au schéma 2.

1. Écrire dans le test un fichier JSON au schéma 1 avec une ligne par table.
2. Créer `tests/data/backupV1Fixture.test.ts` : `parseBackup` puis import, relecture de chaque table.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Les sept instantanés existent et `npm test` passe sans modifier le code de l'appli |
| 2 | Le fichier au schéma 1 est accepté et chaque ligne relue est égale à celle du fichier |
