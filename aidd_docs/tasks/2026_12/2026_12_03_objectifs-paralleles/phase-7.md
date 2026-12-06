---
status: done
---

# Instruction: Objectifs chiffrés sur les exercices clés : choix, proposition, progression, record battu

## Architecture projection

```txt
.
├── src/
│   ├── types/
│   │   └── ✏️ plan.ts
│   ├── reference/
│   │   └── targets/
│   │       └── ✅ eligible.ts
│   ├── engine/
│   │   ├── ✏️ config.ts
│   │   ├── targets/
│   │   │   ├── ✅ suggestTarget.ts
│   │   │   ├── ✅ currentBest.ts
│   │   │   └── ✅ progress.ts
│   │   └── week-builder/
│   │       └── ✏️ composeSession.ts
│   ├── data/
│   │   └── repositories/
│   │       ├── ✏️ planRepo.ts
│   │       ├── ✏️ sessionLogRepo.ts
│   │       └── ✏️ recordsRepo.ts
│   └── screens/
│       ├── records/
│       │   ├── ✏️ RecordsScreen.tsx
│       │   ├── ✅ TargetsSection.tsx
│       │   └── ✅ TargetEditor.tsx
│       └── home/
│           └── ✏️ HomeScreen.tsx
└── tests/
    ├── reference/
    │   └── ✅ eligibleTargets.test.ts
    ├── engine/
    │   ├── ✅ targets.test.ts
    │   └── ✅ targetPreference.test.ts
    └── screens/
        └── ✅ targets.test.tsx
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | Profil 6-24 mois, pilier, fédérale ; record squat 110 kg × 5 ; séances terminées avec hip thrust 120 kg × 8 | Données prêtes | browser |
| Happy path | Records → « Mes objectifs » → « Choisir mes exercices » : cocher squat arrière et hip thrust (bas du corps), développé couché et développé militaire (haut du corps) | Quatre objectifs proposés, chacun avec une valeur, une date et sa raison | browser |
| Happy path | Accepter la proposition du squat ; remplacer celle du hip thrust par 160 kg au 2027-03-01 | Deux objectifs enregistrés, avec l'origine « propose » ou « joueur » | browser |
| Happy path | Exercice choisi sans aucune donnée (développé militaire) | « Fais une première séance ou ajoute un résultat pour qu'on te propose un objectif » ; bouton « Ajouter un résultat » (charge × répétitions) | browser |
| Happy path | Semaine générée avec un objectif sur le hip thrust | Dans un bloc où le hip thrust est un des choix possibles, il est retenu, avec la raison « Exercice choisi pour ton objectif » | system |
| Happy path | Terminer une séance avec une série dont le 1RM estimé atteint la valeur visée | Bandeau « Objectif atteint ! » sur l'accueil et dans « Mes objectifs » ; l'objectif passe en historique et un objectif suivant est proposé | browser |
| Edge case | Objectif de temps (sprint 10 m, Bronco) ou de distance (broad jump) | Le sens « plus bas = mieux » ou « plus haut = mieux » est respecté dans la progression et dans l'écart restant | system |
| Edge case | Échéance passée sans objectif atteint | Ton neutre : « Pas encore atteint », avec deux choix, prolonger ou ajuster | browser |
| Edge case | Blessure active sur une zone de l'exercice | L'exercice n'est pas favorisé (l'exclusion pour blessure prime), l'objectif est mis en pause avec un renvoi au médecin ou au kiné, et aucun nouvel objectif n'est proposé | system |
| Edge case | Intersaison ATP | Les mouvements imposés par la méthode ATP ne changent pas ; la préférence ne joue que sur les choix libres | system |
| Edge case | Aucun objectif | Semaines identiques aux instantanés de la phase 1 | system |
| Teardown | Supprimer les objectifs et les résultats de test | « Mes objectifs » vide | browser |

## Wireframe

```txt
┌───────────────────────────────────────┐
│ (1) Records › Mes objectifs           │
│   [Choisir mes exercices]             │
├───────────────────────────────────────┤
│ (2) Ligne objectif                    │
│   Squat arrière · 140 kg · 1 mars     │
│   [██████████░░░░░] 64 %              │
│   Il te reste 12 kg · 12 semaines     │
│   [Modifier] [Ajouter un résultat]    │
│   ...une ligne par objectif...        │
├───────────────────────────────────────┤
│ (3) Choix des exercices               │
│   Bas du corps                        │
│   [x] Squat arrière  [ ] Squat avant  │
│   [ ] Soulevé de terre [x] Hip thrust │
│   [ ] Squat bulgare  [ ] Trap bar …   │
│   Haut du corps                       │
│   [x] Développé couché                │
│   [x] Développé militaire             │
│   [ ] Traction lestée [ ] Rowing …    │
│   Vitesse et explosivité              │
│   [ ] Sprint 10 m [ ] Broad jump …    │
│   [Valider]                           │
├───────────────────────────────────────┤
│ (4) Proposition pour un exercice      │
│   Proposé : 136 kg en 12 semaines     │
│   Pourquoi : 6-24 mois de muscu,      │
│   repère Nationale 150 kg             │
│   [Accepter] [Choisir ma valeur]      │
└───────────────────────────────────────┘
┌───────────────────────────────────────┐
│ (5) Accueil : carte « Tes objectifs » │
│   Squat      ████████░░ 64 %          │
│   Hip thrust ██████░░░░ 50 %          │
│   Semi 1h45  J-129                    │
│ (6) Bandeau « Objectif atteint ! »    │
└───────────────────────────────────────┘
```

1. Section en tête de l'écran Records, avec le bouton qui ouvre le choix des exercices.
2. Un objectif en cours : exercice, valeur, date, barre de progression depuis la valeur de départ, écart et temps restants, saisie manuelle d'un résultat.
3. Choix des exercices selon les préférences du joueur, rangés en bas du corps, haut du corps, vitesse et explosivité ; seuls les exercices de la liste éligible apparaissent.
4. Proposition pour chaque exercice coché, avec sa raison et sa source ; le joueur l'accepte ou saisit sa valeur (`TargetEditor`).
5. Carte de l'accueil : trois objectifs au plus, les plus proches de l'échéance, plus l'épreuve pilote de la phase 6.
6. Bandeau affiché une seule fois quand un résultat atteint un objectif.

## Tasks to do

### `1)` Exercices éligibles

> Proposer au joueur une liste claire d'exercices où un objectif a du sens.

1. Créer `src/reference/targets/eligible.ts` : exercices chargés de la bibliothèque, rangés par groupe.
   - Bas du corps : `back-squat`, `front-squat`, `safety-bar-squat`, `deadlift`, `trap-bar-deadlift`, `romanian-deadlift`, `hip-thrust`, `bulgarian-split-squat`, `back-rack-lunge`, `leg-press`.
   - Haut du corps : `bench-press`, `dumbbell-bench-press`, `overhead-press`, `pull-up-weighted`, `bent-over-row`, `dips`.
   - Puissance : `power-clean`.
   - Tests de Records en temps ou en distance : sprints, Bronco, T-test, sauts.
2. Pour la traction et les dips lestés, calculer le 1RM sur poids de corps + lest, et l'indiquer au joueur.
3. Tester dans `tests/reference/eligibleTargets.test.ts` que chaque identifiant existe dans la bibliothèque.

### `2)` Meilleur niveau actuel

> Mesurer où en est le joueur sur chaque exercice choisi.

1. Créer `src/engine/targets/currentBest.ts` : meilleur 1RM estimé sur une fenêtre récente, à partir des records, des séries saisies en séance (`LoggedSet` : charge × répétitions) et des résultats ajoutés à la main ; meilleur temps ou distance pour les tests.
2. Exposer la lecture des séries terminées par exercice dans `sessionLogRepo.ts`.

### `3)` Proposition d'un objectif réaliste

> Proposer une valeur atteignable à une date.

1. Créer `src/engine/targets/suggestTarget.ts` : depuis le meilleur niveau actuel, l'ancienneté en musculation et les taux de la veille (phase 2), proposer une valeur et une date.
2. Plafonner par le repère du niveau du dessus (`compareRecord`) quand il en existe un ; sinon, progression personnelle seule, et le dire.
3. Renvoyer la raison et la source affichables ; ne rien proposer sur une zone blessée ni sans donnée.
4. Ajouter les taux dans `config.ts`.

### `4)` Progression et objectif atteint

> Mesurer l'avancement dans le bon sens selon le type de mesure.

1. Créer `src/engine/targets/progress.ts` : pourcentage depuis la valeur de départ, écart restant, temps restant, état (en cours, atteint, échu, en pause), en tenant compte du sens des temps et des distances.
2. Dans `recordsRepo.ts` et `sessionLogRepo.ts` (fin de séance), marquer atteint l'objectif actif dès qu'un résultat atteint sa valeur, une seule fois.

### `5)` Favoriser les exercices choisis dans les séances

> Faire travailler les exercices qui ont un objectif, pour que la progression se mesure.

1. Ajouter `preferredExerciseIds` à `PlanProfile` (`src/types/plan.ts`) et le remplir dans `planRepo.ts` avec les objectifs actifs, non en pause. Il entre ainsi dans l'empreinte de la semaine.
2. Dans `composeSession.ts`, faire passer `pick` d'abord sur les exercices préférés disponibles du même pool ; les exclusions (blessure, douleur, déjà utilisé) restent prioritaires.
3. Ajouter la raison « Exercice choisi pour ton objectif » sur l'exercice retenu.
4. Ne pas toucher aux mouvements imposés de l'intersaison ATP.
5. Passer `ENGINE_VERSION` à 5, ou garder 4 si cette phase sort avec la phase 5.
6. Créer `tests/engine/targetPreference.test.ts`.

### `6)` Écrans

> Rendre les objectifs visibles dans Records et sur l'accueil, sans surcharger les séances.

1. Créer `TargetsSection.tsx` (zones 1 à 3) et `TargetEditor.tsx` (zone 4, saisie manuelle d'un résultat), puis les placer en tête de `RecordsScreen.tsx`.
2. Ajouter la carte (5) et le bandeau (6) dans `HomeScreen.tsx`.
3. Ne rien ajouter dans l'écran de séance.

### `7)` Tests

> Verrouiller les calculs et le parcours.

1. Créer `tests/engine/targets.test.ts` : meilleur niveau actuel (records, séances, saisie manuelle), proposition par ancienneté, plafonnement, sens des temps et des distances, échéance passée, zone blessée.
2. Créer `tests/screens/targets.test.tsx` : scénarios ci-dessus.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Le choix propose les exercices du bas du corps, du haut du corps et les tests, uniquement des identifiants existants |
| 2 | Le meilleur niveau actuel prend le maximum entre records, séries saisies en séance et résultats manuels |
| 3 | La proposition dépend de l'ancienneté, ne dépasse pas le repère du niveau du dessus quand il existe, cite sa source, et n'apparaît ni sans donnée ni sur une zone blessée |
| 4 | La progression est juste pour une charge, un temps et une distance ; l'objectif est marqué atteint une seule fois |
| 5 | Un exercice qui a un objectif est retenu quand il fait partie des choix d'un bloc, sauf blessure ; aucun objectif donne des semaines identiques à la phase 1 ; les mouvements ATP sont inchangés |
| 6 | Records et accueil affichent les objectifs et l'écart restant ; le bandeau s'affiche une fois ; l'écran de séance est inchangé |
| 7 | `tests/engine/targets.test.ts`, `tests/engine/targetPreference.test.ts` et `tests/screens/targets.test.tsx` passent |
