---
status: done
---

# Instruction: Données : tables des épreuves et des objectifs chiffrés, schéma Dexie 2, sauvegarde migrée

## Architecture projection

```txt
.
├── src/
│   ├── types/
│   │   ├── ✅ objective.ts
│   │   └── ✅ target.ts
│   └── data/
│       ├── ✏️ db.ts
│       ├── ✏️ hooks.ts
│       ├── repositories/
│       │   ├── ✅ objectiveRepo.ts
│       │   └── ✅ targetRepo.ts
│       └── backup/
│           └── ✏️ backupFormat.ts
└── tests/
    └── data/
        ├── ✅ objectiveRepo.test.ts
        ├── ✅ targetRepo.test.ts
        └── ✏️ backup.test.ts
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | Base de test vide au schéma 2 | Table `objectives` présente | system |
| Happy path | Ajouter un semi au 2027-04-11 avec 1 h 45 visée, le modifier, le supprimer | Ligne créée avec id et `updatedAt`, mise à jour, puis `deletedAt` renseigné et absente de la liste | system |
| Edge case | Date passée, temps visé négatif, trail sans distance, type inconnu | Refus avec un message clair en français | system |
| Happy path | Ajouter un objectif de 140 kg au squat arrière au 2027-03-01, puis le marquer atteint | Ligne créée avec id et `updatedAt`, puis `achievedAt` renseigné ; elle reste en historique | system |
| Edge case | Objectif sur un exercice non éligible, valeur nulle, ou deux objectifs actifs sur le même exercice | Refus avec un message clair en français | system |
| Edge case | Base existante au schéma 1 ouverte par le nouveau code | Données conservées, tables `objectives` et `targets` vides ajoutées | system |
| Edge case | Import d'une sauvegarde au schéma 1 | Migrée vers le schéma 2 avec `objectives: []` et `targets: []` ; le test de la phase 1 passe toujours | system |
| Teardown | Base de test remise à zéro | État initial | system |

## Tasks to do

### `1)` Type d'une épreuve

> Décrire une épreuve, prête pour la synchronisation.

1. Créer `src/types/objective.ts` : `RaceKind` (`10km`, `semi`, `marathon`, `trail`, `hyrox`), libellés, et `RaceObjective extends SyncFields` avec `kind`, `date`, `name` facultatif, `targetTimeSec` facultatif, `distanceKm` et `elevationM` pour le trail, `hyroxDivision` facultative.
2. Exporter `RaceObjectiveInput = WithoutSync<RaceObjective>`.

### `2)` Type d'un objectif chiffré

> Décrire une charge ou un temps à atteindre sur un test de Records.

1. Créer `src/types/target.ts` : `PerformanceTarget extends SyncFields` avec `subject` (`{ kind: 'exercise', exerciseId }` ou `{ kind: 'test', test }`), `targetValue`, `unit`, `startValue`, `startDate`, `dueDate`, `origin` (`propose` ou `joueur`), `achievedAt` (null tant que non atteint), et `manualResults` (date, charge, répétitions) pour les résultats ajoutés à la main.
2. Pour une charge, `targetValue` est un 1RM estimé (même calcul que `estimateOneRepMax`).

### `3)` Schéma Dexie 2

> Ajouter les deux tables sans toucher aux autres.

1. Dans `src/data/db.ts`, ajouter `this.version(2).stores({ objectives: \`${SYNC}, date\`, targets: \`${SYNC}, dueDate\` })`, passer `SCHEMA_VERSION` à 2 et ajouter `objectives` et `targets` à `TABLE_NAMES`.
2. Confirmer le comportement de Dexie sur la doc officielle (lien dans `plan.md`).

### `4)` Dépôts

> Lire et écrire épreuves et objectifs chiffrés comme les matchs.

1. Créer `src/data/repositories/objectiveRepo.ts` sur le modèle de `calendarRepo.ts` : `listObjectives`, `addObjective`, `updateObjective`, `removeObjective` (suppression logique), avec validation.
2. Créer `src/data/repositories/targetRepo.ts` : `listTargets`, `addTarget`, `updateTarget`, `markAchieved`, `removeTarget`, un seul objectif actif par exercice ou par test.
3. Ajouter les hooks de lecture réactive dans `src/data/hooks.ts`.

### `5)` Sauvegarde

> Exporter, importer et migrer les nouvelles tables.

1. Dans `backupFormat.ts`, ajouter les contrôles de ligne `objectives` et `targets` et `BACKUP_MIGRATIONS[1]` qui ajoute `objectives: []` et `targets: []`.
2. Corriger `parseBackup` : aujourd'hui il exige toutes les tables de `TABLE_NAMES` **avant** de migrer, donc un fichier au schéma 1 (sans `objectives`) serait refusé. Valider les tables propres à la version du fichier, migrer, puis valider le résultat.
3. Remplacer le test de migration de `tests/data/backup.test.ts` (fichier v1 construit à partir de toutes les tables actuelles) par un vrai fichier v1 sans `objectives`.
4. Étendre `tests/data/backup.test.ts` : aller-retour export / import avec une épreuve et un objectif chiffré.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Le type compile et une épreuve sans `targetTimeSec` est valide |
| 2 | Le type compile ; un objectif de charge porte un 1RM estimé et un objectif de temps une valeur en secondes |
| 3 | Une base au schéma 1 s'ouvre au schéma 2 sans perte, et `TABLE_NAMES` compte 11 tables |
| 4 | Ajout, modification, objectif atteint et suppression logique fonctionnent ; les saisies invalides et un second objectif actif sur le même exercice sont refusés avec un message en français |
| 5 | Une sauvegarde au schéma 1 s'importe migrée ; une sauvegarde au schéma 2 avec une épreuve et un objectif chiffré fait l'aller-retour à l'identique |
