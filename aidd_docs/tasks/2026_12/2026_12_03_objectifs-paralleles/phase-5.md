---
status: done
---

# Instruction: Moteur : périodisation vers l'épreuve et placement dans la semaine

## Architecture projection

```txt
.
├── src/
│   ├── types/
│   │   └── ✏️ plan.ts
│   ├── engine/
│   │   ├── ✏️ config.ts
│   │   ├── ✏️ matchDay.ts
│   │   ├── objectives/
│   │   │   ├── ✅ periodize.ts
│   │   │   ├── ✅ pace.ts
│   │   │   └── ✅ composeRun.ts
│   │   └── week-builder/
│   │       ├── ✏️ buildWeek.ts
│   │       └── ✏️ composeSession.ts
│   └── data/
│       └── repositories/
│           └── ✏️ planRepo.ts
└── tests/
    └── engine/
        ├── ✅ periodize.test.ts
        ├── ✅ objectivesWeek.test.ts
        └── ✅ pace.test.ts
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | Joueur 6-24 mois, club mardi et jeudi, match le samedi, semi le 2027-04-11 | Entrées prêtes | system |
| Happy path | Générer une semaine à 10 semaines du semi | Phase « base » ; séances de course placées sur les jours libres, pas à MD-1 ni MD+1 ; chaque séance a une raison de source `objectif` | system |
| Happy path | Semaine sans match en phase spécifique | La séance de qualité course remplace le conditionnement rugby au lieu de s'y ajouter | system |
| Happy path | Semaine de l'épreuve et la précédente | Affûtage : volume réduit, intensité gardée, pas de force lourde du bas du corps à moins de 48 h de l'épreuve, récupération le lendemain | system |
| Edge case | Épreuve et match à moins de 72 h | Signalement de semaine affiché, placement le plus prudent retenu | system |
| Edge case | Blessure au genou, ou commotion | Aucune course prescrite sur la zone (substitut sans impact) ; commotion : plan suspendu, course comprise | system |
| Edge case | Hyrox | Séances « course + ateliers » enchaînés à la place du conditionnement | system |
| Edge case | Intersaison ATP avec une épreuve | Le jour conditioning ATP devient la séance de qualité course | system |
| Edge case | Marathon pendant la saison de rugby | Plan produit avec la raison d'avertissement | system |
| Edge case | Aucune épreuve, ou épreuve passée | Semaines identiques aux instantanés de la phase 1 | system |
| Teardown | Aucun état : fonctions pures | Rien à nettoyer | system |

## Tasks to do

### `1)` Phase de préparation d'une semaine

> Savoir où en est le joueur par rapport à son épreuve.

1. Créer `src/engine/objectives/periodize.ts` : à partir du lundi et des épreuves, choisir l'épreuve pilote (la prochaine dans l'horizon) et renvoyer sa phase (base, spécifique, affûtage, semaine de l'épreuve, récupération) ou rien.
2. Signaler les épreuves qui se chevauchent.

### `2)` Allure cible

> Afficher une allure quand le joueur a donné un temps visé.

1. Créer `src/engine/objectives/pace.ts` : allure de l'épreuve depuis le temps visé, et allures d'entraînement retenues par la veille.
2. Sans temps visé : RPE et repère ressenti seulement.

### `3)` Contenu des séances de course

> Composer une séance de course ou Hyrox comme une séance de musculation.

1. Créer `src/engine/objectives/composeRun.ts` à partir de `runSessions.ts`, avec échauffement, prescription, durée, RPE et raisons.
2. Ajouter les slots `course-facile`, `course-qualite`, `course-longue`, `hyrox` et le type de séance `course` dans `src/types/plan.ts`, et la source de raison `objectif`.
3. Brancher le slot dans le `switch` de `composeSession.ts`.

### `4)` Placement dans la semaine

> Placer la course après les règles rugby, dans les créneaux restants.

1. Dans `buildWeek.ts`, ajouter les épreuves à `PlanProfile` et placer les séances de course après la musculation : jamais à MD-1, MD+1, jour de club lourd ou jour de match ; la qualité remplace le conditionnement.
2. Traiter le jour de l'épreuve comme un match dans `matchDay.ts` (48 h, récupération, signalement à moins de 72 h).
3. En affûtage, réduire le volume de la musculation du bas du corps selon la veille.
4. En intersaison, remplacer le jour `atp-conditioning` par la séance de qualité.
5. Appliquer `applyInjuries` et la suspension aux séances de course comme aux autres.

### `5)` Branchement et régénération

> Faire régénérer les semaines à venir.

1. Dans `planRepo.ts`, lire les épreuves et les passer dans `buildInput.profile` (donc dans l'empreinte).
2. Passer `ENGINE_VERSION` à 4 et ajouter les paramètres de la veille dans `config.ts`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Pour chaque épreuve, la phase renvoyée suit les durées du référentiel ; aucune épreuve dans l'horizon donne « rien » |
| 2 | Un semi visé en 1 h 45 donne 4:59 min/km à l'allure de l'épreuve ; sans temps visé, aucune allure n'est affichée |
| 3 | Chaque séance de course a une durée, un RPE cible, des exercices de la bibliothèque et une raison de source `objectif` |
| 4 | Aucune séance de course à MD-1, MD+1, jour de match, jour de club lourd ni sur une zone blessée ; la qualité remplace le conditionnement ; le jour de l'épreuve suit les règles d'un match |
| 5 | Ajouter, modifier ou supprimer une épreuve régénère les jours à venir et laisse le passé et les séances faites intacts ; les instantanés de la phase 1 passent |
