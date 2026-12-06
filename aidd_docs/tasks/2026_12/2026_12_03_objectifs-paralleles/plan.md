---
objective: "Le joueur peut déclarer une ou plusieurs épreuves parallèles (10 km, semi-marathon, Hyrox, trail, marathon) avec une date et un temps visé facultatif, et ses semaines intègrent des séances de course ou Hyrox périodisées vers l'épreuve (base, spécifique, affûtage, récupération) autour du club, des matchs et des blessures ; il peut aussi choisir ses exercices clés du bas et du haut du corps et y suivre des objectifs chiffrés de charge ou de temps (proposés par l'appli, modifiables, avec date, progression et record battu), ces exercices étant favorisés dans ses séances ; chaque règle est sourcée dans une veille."
status: in-progress
---

# Plan: Objectifs parallèles (10 km, semi, Hyrox, trail, marathon)

Source: demande de l'auteur du 2026-12-03 (« ajouter s'il y a des objectifs parallèles et qu'on puisse adapter l'entraînement : 10 km, semi-marathon, Hyrox… »), choix validés le même jour : ordre objectifs → comptes → IA ; épreuves 10 km, semi-marathon, Hyrox, trail / marathon ; comptes Supabase hors connexion d'abord (chantier 2) ; assistant IA conseiller encadré (chantier 3). Chantier 1 sur 3. Ajout du 2026-12-03 : « donner des objectifs de charge et de temps sur des exercices importants pour motiver l'utilisateur ».

## Phases

| #   | Phase | File | Depends on |
| --- | ----- | ---- | ---------- |
| 1   | Filet de sécurité : figer les semaines et la sauvegarde actuelles | [`phase-1.md`](./phase-1.md) | none |
| 2   | Veille : règles sourcées course, Hyrox, affûtage et interférence | [`phase-2.md`](./phase-2.md) | none |
| 3   | Données : table des épreuves, schéma Dexie 2, sauvegarde migrée | [`phase-3.md`](./phase-3.md) | 1 |
| 4   | Référentiel : séances de course et ateliers Hyrox, substitutions | [`phase-4.md`](./phase-4.md) | 2 |
| 5   | Moteur : périodisation vers l'épreuve et placement dans la semaine | [`phase-5.md`](./phase-5.md) | 1, 2, 3, 4 |
| 6   | Écrans : saisie des épreuves, compte à rebours, séances de course | [`phase-6.md`](./phase-6.md) | 3, 5 |
| 7   | Objectifs chiffrés sur les exercices clés : choix, proposition, progression, record battu | [`phase-7.md`](./phase-7.md) | 1, 2, 3, 5 |
| 8   | Documentation et contrôles avant publication | [`phase-8.md`](./phase-8.md) | 1, 2, 3, 4, 5, 6, 7 |

## External sources

| URL | What it settled |
| --- | --------------- |
| https://pubmed.ncbi.nlm.nih.gov/22002517/ | Interférence course / musculation (Wilson 2012), déjà citée dans `veille-objectifs.md` : point de départ de la phase 2, pas encore relue pour la course longue |
| https://dexie.org/docs/Tutorial/Design#database-versioning | Ajout d'une table par `this.version(2).stores(...)` : les tables existantes sont conservées, seule la nouvelle est déclarée en plus (non vérifié en ligne pendant ce plan, à confirmer en phase 3) |

## Impact

| Category | Verdict and evidence | Handled in |
| -------- | -------------------- | ---------- |
| runtime | Aucun service externe : tout reste dans le navigateur (`aidd_docs/INSTALL.md`, décision « 100 % navigateur »). Migration Dexie 1 → 2 exécutée chez chaque joueur à l'ouverture : vérifiée en phase 7 sur un navigateur de bureau seulement, pas sur un vrai téléphone. La sauvegarde a un défaut constaté : `parseBackup` exige toutes les tables avant de migrer, corrigé en phase 3 | phase 3, phase 7 |
| regression | Risque élevé. `buildWeek` (`src/engine/week-builder/buildWeek.ts`) est le cœur du placement ; couvert par `tests/engine/buildWeek.test.ts`, `goals.test.ts`, `offseason.test.ts`, `matchDay.test.ts`, `load.test.ts`. La sauvegarde (`src/data/backup/backupFormat.ts`) n'a jamais eu de migration : `tests/data/backup.test.ts`. Filet : oui, semaines sans épreuve figées avant toute modification | phase 1, phase 5 |
| architecture | Part d'un profil unique + tables par type de donnée, toutes avec `SyncFields`. Ajoute une table `objectives` (une ligne par épreuve, `id` + `updatedAt` + `deletedAt`, prête pour la synchro Supabase du chantier 2) et une source de raison `objectif` (lisible par l'assistant IA du chantier 3). Le moteur reste pur : les épreuves entrent par `PlanProfile`, donc dans l'empreinte de la semaine | phase 3, phase 5 |
| documentation | `aidd_docs/INSTALL.md` (table et schéma 2), `prd.md` (nouvelle fonction et ses limites), `README.md` (rien sur les commandes, une ligne de présentation), nouvelle veille `veille-objectifs-paralleles.md` | phase 2, phase 7 |

## Rules

| Rule | Why it applies |
| ---- | -------------- |
| Toute règle d'entraînement est sourcée avec un niveau de preuve A/B/C, et les chiffres incertains sont marqués « à revérifier » (`aidd_docs/tasks/2026_11/2026_11_09_objectifs-joueur/veille-objectifs.md`) | Les volumes de course, l'affûtage et le Hyrox sont de nouvelles règles du moteur |
| Le moteur est pur et déterministe, sans lecture de Dexie ; tout passe par `PlanProfile` ou `PlanContext` (`src/engine/context.ts`) | Les épreuves doivent entrer dans l'empreinte pour régénérer les jours restants |
| Toute donnée stockée porte `SyncFields` (id UUID, `updatedAt`, `deletedAt`) avec suppression logique (`src/types/sync.ts`) | Prépare la synchronisation du chantier 2 |
| `SCHEMA_VERSION` suit `this.version(n)` et chaque version a sa migration de sauvegarde (`src/data/db.ts`, `backupFormat.ts`) | Ajout d'une table |
| `ENGINE_VERSION` est incrémenté à chaque changement de règles (`src/engine/config.ts`) | Les semaines à venir doivent être régénérées ; passé et séances faites restent intacts |
| Une blessure retire les exercices de la zone et une commotion suspend tout (PRD O6) | Les séances de course sollicitent toutes les zones des jambes |
| Les identifiants d'exercices sont stables, jamais renommés (`src/reference/exercises/library.ts`) | Ajout d'exercices de course et Hyrox |
| Textes en français, tutoiement, pour des joueurs non spécialistes | Nouveaux écrans et raisons affichées |

## Decisions

| Decision | Why |
| -------- | --- |
| Les épreuves vont dans une **nouvelle table `objectives`** (schéma Dexie 2), pas dans le profil | Plusieurs épreuves par joueur, historique des épreuves passées, et une ligne par épreuve se synchronise mieux (dernier écrit gagnant par ligne) au chantier 2 |
| **Une seule épreuve pilote la semaine** : la prochaine à venir dans l'horizon de préparation ; les autres sont affichées et signalées si elles se chevauchent | Évite de cumuler deux plans de course ; règle simple à expliquer |
| Le rugby reste prioritaire : les règles club, match, 48 h, MD-1, MD+1 et blessures s'appliquent d'abord ; la course prend les créneaux restants, et la **séance de qualité course ou Hyrox remplace le conditionnement rugby** au lieu de s'y ajouter | La charge du club est le point fort de l'appli (PRD O8) ; ne pas faire exploser la charge |
| Le jour de l'épreuve est traité **comme un match** pour le placement (pas de jambes lourdes à moins de 48 h, récupération le lendemain) et un conflit épreuve / match à moins de 72 h est signalé | Réutilise `matchDay.ts` et la règle de deux matchs rapprochés |
| Marathon et trail long en pleine saison de rugby : **accepté avec un avertissement**, jamais refusé | Choix de l'auteur d'inclure ces épreuves ; la veille dira le volume réaliste |
| Le temps visé est facultatif : sans lui, l'intensité est prescrite au RPE et en allure ressentie ; avec lui, une allure cible en min/km s'affiche | Beaucoup de joueurs n'ont pas de chrono de référence |
| `ENGINE_VERSION` passe à 4 | Nouvelles règles de placement et de séance |
| Les objectifs chiffrés vont dans une **seconde nouvelle table `targets`**, créée dans le même schéma Dexie 2 que `objectives` | Une seule migration ; une ligne par objectif, synchronisable au chantier 2 ; un objectif atteint reste en historique |
| Le joueur **choisit ses exercices selon ses préférences** dans une liste éligible : bas du corps (squats, soulevés de terre, hip thrust, squat bulgare, fente, presse), haut du corps (développés, traction lestée, rowing, dips), épaulé, et les tests de Records en temps ou en distance | Motiver sur ce qui compte pour lui ; la liste reste limitée aux exercices chargés où un 1RM estimé a du sens |
| La progression se mesure avec le **meilleur résultat parmi les records, les séries saisies en séance et les résultats ajoutés à la main** | Pas de nouveau test à passer : les séances alimentent l'objectif |
| L'appli **propose** un objectif réaliste (progression sourcée selon l'ancienneté en musculation, plafonnée par le repère du niveau du dessus) ; le joueur l'accepte, le modifie ou l'écrit lui-même | Un objectif réaliste motive ; un objectif hors de portée décourage |
| Un exercice qui a un objectif est **favorisé** quand le moteur choisit entre plusieurs exercices d'un même bloc (choix de l'auteur du 2026-12-03). Il n'est jamais imposé contre une blessure, et les mouvements de la méthode ATP ne changent pas | Un objectif sur un exercice jamais prescrit ne progresserait pas. Un seul point du code à modifier (`pick` dans `composeSession.ts`) ; sans objectif, les semaines restent identiques |
| Les objectifs s'affichent dans Records et sur l'accueil, **pas dans l'écran de séance** (choix de l'auteur) | Ne pas surcharger l'écran pendant l'entraînement |
