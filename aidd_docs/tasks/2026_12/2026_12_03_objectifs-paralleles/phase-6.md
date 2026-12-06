---
status: done
---

# Instruction: Écrans : saisie des épreuves, compte à rebours, séances de course

## Architecture projection

```txt
.
├── src/
│   ├── components/
│   │   └── ✏️ Icon.tsx
│   └── screens/
│       ├── profile/
│       │   ├── ✏️ ProfileScreen.tsx
│       │   └── ✅ ObjectivesSection.tsx
│       ├── home/
│       │   └── ✏️ HomeScreen.tsx
│       ├── week/
│       │   └── ✏️ WeekScreen.tsx
│       └── session/
│           └── ✏️ SessionScreen.tsx
└── tests/
    └── screens/
        └── ✅ objectives.test.tsx
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | Profil rempli, club mardi et jeudi, aucune épreuve | Profil affiché sans épreuve | browser |
| Happy path | Profil → « Ajouter une épreuve » → semi, 2027-04-11, 1 h 45 → Enregistrer | L'épreuve apparaît dans la liste ; l'accueil affiche le compte à rebours et la phase ; la semaine montre des séances de course | browser |
| Happy path | Ouvrir une séance de course | Échauffement, blocs, durée, RPE, allure cible quand un temps est visé, raisons | browser |
| Edge case | Trail sans distance, date passée | Message d'erreur sous le champ, rien n'est enregistré | browser |
| Edge case | Marathon en saison, ou épreuve à moins de 72 h d'un match | Avertissement visible sur la fiche de l'épreuve et dans la semaine | browser |
| Teardown | Supprimer l'épreuve | Liste vide, semaines à venir revenues sans course | browser |

## Wireframe

```txt
┌───────────────────────────────────────┐
│ (1) Profil › Épreuves parallèles      │
├───────────────────────────────────────┤
│ (2) Carte épreuve                     │
│   Semi-marathon · 11 avr. 2027        │
│   Objectif 1 h 45 · J-129 · Base      │
│   [Modifier]  [Supprimer]             │
├───────────────────────────────────────┤
│ (3) [+ Ajouter une épreuve]           │
├───────────────────────────────────────┤
│ (4) Formulaire                        │
│   Type : (10 km)(Semi)(Marathon)      │
│          (Trail)(Hyrox)               │
│   Date [__________]                   │
│   Temps visé (facultatif) [h][min]    │
│   Trail : distance [km]  D+ [m]       │
│   (5) Avertissement éventuel          │
│   [Annuler]            [Enregistrer]  │
└───────────────────────────────────────┘
┌───────────────────────────────────────┐
│ (6) Accueil : carte compte à rebours  │
│   Semi-marathon dans 129 jours        │
│   Phase base · 3 séances de course    │
└───────────────────────────────────────┘
```

1. Titre de la section, dans l'écran Profil après « Ce que tu veux améliorer ».
2. Une carte par épreuve à venir : type, date, temps visé, jours restants, phase en cours.
3. Bouton d'ajout, toujours visible.
4. Formulaire d'ajout et de modification ; les champs trail n'apparaissent que pour le trail.
5. Avertissements : marathon ou trail long en saison, chevauchement avec un match ou une autre épreuve.
6. Carte de l'accueil, au-dessus de la séance du jour, présente seulement si une épreuve pilote la semaine.

## Tasks to do

### `1)` Section « Épreuves parallèles » du profil

> Saisir, modifier et supprimer ses épreuves.

1. Créer `ObjectivesSection.tsx` selon la maquette, branché sur `objectiveRepo` et son hook.
2. L'ajouter dans `ProfileScreen.tsx` après la section des objectifs.

### `2)` Compte à rebours sur l'accueil

> Voir où on en est sans ouvrir le profil.

1. Ajouter la carte (6) dans `HomeScreen.tsx`, avec la phase calculée par `periodize.ts`.

### `3)` Séances de course dans la semaine et la séance

> Distinguer et suivre une séance de course.

1. Icône et libellé des séances de course dans `WeekScreen.tsx` (ajouter l'icône dans `Icon.tsx`).
2. Dans `SessionScreen.tsx`, afficher l'allure cible. La saisie de la durée et du RPE de séance existe déjà (`finishSessionLog`) : vérifier seulement qu'une séance sans charge se termine bien.

### `4)` Tests d'écran

> Vérifier le parcours de bout en bout.

1. Créer `tests/screens/objectives.test.tsx` couvrant les scénarios ci-dessus.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Une épreuve ajoutée apparaît dans la liste, se modifie et disparaît à la suppression ; une saisie invalide affiche son message et n'enregistre rien |
| 2 | L'accueil affiche le nombre de jours restants et la phase quand une épreuve pilote la semaine, rien sinon |
| 3 | Une séance de course affiche son allure cible quand un temps est visé ; une fois terminée, sa charge compte dans le suivi de charge |
| 4 | `tests/screens/objectives.test.tsx` passe |
