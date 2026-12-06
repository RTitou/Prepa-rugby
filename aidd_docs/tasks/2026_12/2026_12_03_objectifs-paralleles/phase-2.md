---
status: done
---

# Instruction: Veille : règles sourcées course, Hyrox, affûtage et interférence

## Architecture projection

```txt
.
└── aidd_docs/
    └── tasks/
        └── 2026_12/
            └── 2026_12_03_objectifs-paralleles/
                └── ✅ veille-objectifs-paralleles.md
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | Relire `veille-objectifs.md` (format, niveaux A/B/C, sources déjà citées) | Format de référence connu | system |
| Happy path | Chaque règle que les phases 4 et 5 vont coder a sa ligne : règle, ce que dit la littérature, source, niveau | Aucun chiffre du moteur sans source | system |
| Edge case | Règle sans source solide (Hyrox, marathon en pleine saison de rugby) | Marquée niveau C ou « à revérifier », et la valeur prudente est retenue | system |

## Tasks to do

### `1)` Périodisation vers l'épreuve

> Fixer les phases et leur durée par épreuve.

1. Horizon de préparation par épreuve (10 km, semi, marathon, trail, Hyrox) et durée minimale réaliste.
2. Phases base, spécifique, affûtage, semaine de l'épreuve, récupération après l'épreuve, avec leur durée par distance.
3. Affûtage : baisse du volume, maintien de l'intensité, durée (méta-analyse de Bosquet 2007 à relire).

### `2)` Contenu et dosage de la course

> Fixer le nombre de séances, leur type et leur progression.

1. Répartition facile / intense (entraînement polarisé, Seiler ; Stöggl & Sperlich 2014).
2. Types de séance : footing, sortie longue, seuil, fractionné, allure spécifique, côtes pour le trail.
3. Progression du volume hebdomadaire et risque de blessure du coureur (Nielsen 2014, Damsted 2018) : plafond retenu.
4. Allure cible depuis un temps visé (formule de Riegel) et repères RPE sans temps visé.

### `3)` Hyrox

> Fixer le format de séance et ses limites de preuve.

1. Format officiel de l'épreuve (8 × 1 km et 8 ateliers) depuis le règlement Hyrox.
2. Séances « course + atelier » enchaînés et études disponibles sur la performance Hyrox ; niveau de preuve.

### `4)` Cohabitation avec le rugby et la musculation

> Fixer ce qui cède quand tout ne rentre pas.

1. Interférence course / force (Wilson 2012, Murlasits 2018 sur l'ordre) : jours séparés ou ordre dans la journée.
2. Charge totale : la course compte en sRPE comme le reste ; réduction de la musculation du bas du corps pendant l'affûtage.
3. Marathon et trail long en saison de rugby : volume maximal raisonnable et avertissement.
4. Conflit épreuve / match à moins de 72 h.

### `5)` Objectifs chiffrés réalistes

> Proposer des objectifs atteignables, ni trop faciles ni décourageants.

1. Gain de force réaliste par période selon l'ancienneté en musculation (débutant, 6-24 mois, plus de 24 mois), pour les exercices polyarticulaires du bas et du haut du corps et pour les exercices d'isolation lourde (hip thrust, presse) ; repartir de McMaster 2013 (déjà cité) et des méta-analyses de progression.
2. Marge réaliste sur sprint, saut et Bronco en quelques semaines.
3. Effet de la fixation d'objectifs sur la motivation et l'adhésion (théorie de Locke & Latham ; objectifs précis, difficiles mais atteignables).
4. Durée par défaut d'un objectif (par exemple 8 ou 12 semaines) et règle de plafonnement par le repère du niveau du dessus.

### `6)` Table des valeurs retenues

> Donner aux phases 4, 5 et 7 des chiffres prêts à coder.

1. Terminer la veille par une table « paramètre, valeur, source, niveau » reprise telle quelle dans `src/engine/config.ts`.
2. Ajouter la liste des sources avec URL, au format de `veille-objectifs.md`.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | Chaque épreuve a un horizon et une durée par phase, chacun relié à une source |
| 2 | Le nombre de séances par phase, la part d'intensité et le plafond de progression ont chacun une source et un niveau |
| 3 | Le format Hyrox cite le règlement officiel ; les règles sans étude sont marquées niveau C |
| 4 | Les règles de cohabitation disent ce qui est déplacé, réduit ou supprimé, avec la source |
| 5 | Chaque taux de progression proposé a une source et un niveau, par test et par ancienneté |
| 6 | La table finale contient tous les paramètres utilisés par les phases 4, 5 et 7, sans valeur orpheline |
