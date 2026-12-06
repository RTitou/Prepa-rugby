---
status: done
---

# Instruction: Référentiel : séances de course et ateliers Hyrox, substitutions

## Architecture projection

```txt
.
├── src/
│   ├── types/
│   │   └── ✏️ reference.ts
│   └── reference/
│       ├── ✏️ sources.ts
│       ├── exercises/
│       │   └── ✏️ library.ts
│       ├── substitutions/
│       │   └── ✏️ table.ts
│       └── objectives/
│           ├── ✅ phases.ts
│           └── ✅ runSessions.ts
└── tests/
    └── reference/
        ├── ✏️ integrity.test.ts
        └── ✅ objectives.test.ts
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | Valeurs retenues de la veille (phase 2) | Table de paramètres disponible | system |
| Happy path | Lire le référentiel des phases et des séances pour chaque épreuve | Chaque épreuve a ses phases, ses séances types et une source par règle | system |
| Edge case | Blessure à la cheville, au genou ou aux ischios | Les exercices de course et les ateliers concernés sont exclus et un substitut sans impact (vélo, rameur) existe | system |
| Edge case | Identifiant de source inconnu ou exercice sans zone | Le test d'intégrité échoue | system |

## Tasks to do

### `1)` Exercices de course et Hyrox

> Rendre les séances de course prescriptibles comme le reste.

1. Réutiliser les exercices existants plutôt que les dupliquer : `easy-jog`, `skierg-intermittent`, `rower-intermittent`, `easy-rower`, `sled-push-conditioning`.
2. Ajouter à `library.ts` ceux qui manquent : sortie longue, seuil, fractionné, allure spécifique, côtes, et les ateliers Hyrox absents (sled pull, burpee broad jump, farmers carry, sandbag lunges, wall balls), avec zones, impact et matériel.
3. Ranger la course dans les catégories existantes `conditionnement` et `aerobie-leger` ; n'ajouter une catégorie « course » dans `reference.ts` que si l'écran ou le moteur doit la distinguer.

### `2)` Substitutions

> Garder la règle « blessure = exclusion » valable pour la course.

1. Dans `table.ts`, vérifier que les règles des zones des jambes excluent les nouveaux exercices et proposent un cardio sans impact.
2. Étendre `integrity.test.ts` aux nouveaux exercices.

### `3)` Référentiel des épreuves

> Mettre les chiffres de la veille hors du code du moteur.

1. Créer `src/reference/objectives/phases.ts` : horizon, durée des phases et affûtage par épreuve, avec `sourceIds`.
2. Créer `src/reference/objectives/runSessions.ts` : séances types par phase et par épreuve (contenu, durée, RPE, part d'allure cible).
3. Ajouter les sources de la veille dans `sources.ts` et tester leur présence dans `tests/reference/objectives.test.ts`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Chaque nouvel exercice a des zones, un impact et un identifiant stable ; le test d'intégrité passe |
| 2 | Une blessure à une zone des jambes exclut toute course et propose au moins un substitut sans cette zone |
| 3 | Chaque épreuve a ses phases et ses séances types, et chaque règle cite une source présente dans `sources.ts` |
