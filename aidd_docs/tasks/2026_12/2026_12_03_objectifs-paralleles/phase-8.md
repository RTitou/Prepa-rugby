---
status: pending
---

# Instruction: Documentation et contrôles avant publication

## Architecture projection

```txt
.
├── ✏️ README.md
└── aidd_docs/
    ├── ✏️ INSTALL.md
    └── tasks/
        └── 2026_10/
            └── 2026_10_01_appli-prepa-rugby/
                └── ✏️ prd.md
```

## Test Scope

| Scenario | Action | Observable outcome | Actor |
| -------- | ------ | ------------------ | ----- |
| Setup | Toutes les phases précédentes terminées | Code et veille en place | cli |
| Happy path | `npm run lint`, `npm test`, `npm run build` | Les trois commandes passent, comme dans `.github/workflows/deploy.yml` | cli |
| Edge case | `npm run build` puis `npm run preview`, ouvrir une base créée par l'ancienne version | Migration au schéma 2 sans perte, appli utilisable hors connexion | browser |

## Tasks to do

### `1)` Documentation

> Garder la doc fidèle au code.

1. `INSTALL.md` : tables `objectives` et `targets`, schéma 2, et les dossiers `engine/objectives/` et `engine/targets/` dans l'arborescence.
2. `prd.md` : les fonctions « épreuves parallèles » et « objectifs chiffrés », leurs règles et leurs limites (marathon en saison, rugby prioritaire, objectifs sans effet sur la génération).
3. `README.md` : une ligne de présentation de la fonction.

### `2)` Contrôles exigés par la publication

> Passer les contrôles du workflow de déploiement.

1. Lancer `npm run lint` (`package.json`, `deploy.yml`).
2. Lancer `npm test` (`package.json`, `deploy.yml`).
3. Lancer `npm run build` (`package.json`, `deploy.yml`).
4. Vérifier la migration dans `npm run preview` avec une base créée par la version actuelle.

## Test acceptance criteria

| Task | Acceptance criteria |
| ---- | ------------------- |
| 1 | `INSTALL.md`, `prd.md` et `README.md` décrivent les deux tables, le schéma 2 et les deux fonctions, sans contradiction avec le code |
| 2 | Lint, tests et build passent ; une base au schéma 1 s'ouvre au schéma 2 dans l'appli construite, sans perte de données |
