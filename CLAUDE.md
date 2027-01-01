# Kioku

App de flashcards japonais (React, TypeScript, Vite, PWA) utilisée tous les jours sur iPhone et PC, synchronisée par Supabase. Textes, commits et pull requests en français simple.

## Règles à ne jamais casser

- **La progression ne doit jamais être perdue.** Un appareil peut rester sur une ancienne version et réécrire la sauvegarde.
- Ne change ni la clé `kioku:v1`, ni `v: 1`. Dans la sauvegarde (`src/lib/state.ts`), ajoute seulement des champs optionnels : pas de renommage, de suppression ni de changement de sens.
- Pas de nouveau champ racine dans `AppState` : l'historique va dans `ach`, avec une clé préfixée.
- Changer la valeur par défaut d'un réglage existant n'a aucun effet sur les sauvegardes déjà faites : il faut un nouveau champ.
- **Un push sur `main` met l'app en ligne.** Arnold a demandé le 01/01/2027 de publier directement, sans attendre son accord. Dans l'ordre : une branche, le vérificateur sans rien « À corriger », une pull request, les tests GitHub au vert, la copie de la sauvegarde d'Arnold, puis la fusion. Jamais de push direct sur `main`.
- **La copie de la sauvegarde** : avant de fusionner un changement de l'app, copie la ligne de `kioku_state` dans la table `kioku_backups` de Supabase (elle n'est pas décrite dans ce dépôt : regarde d'abord ses colonnes), puis relis la copie (même nombre de cartes). Si tu n'as pas accès à Supabase, ne fusionne pas : dis-le à Arnold. Ne mets jamais sa sauvegarde dans ce dépôt, il est public.
- **Plusieurs personnes modifient Kioku.** Avant de fusionner, récupère le dernier `main` et relance les tests s'il a bougé.

## Cadrer la demande

Avant de coder, écris 4 lignes à Arnold, dont les demandes sont souvent courtes ou dictées :

- **Aujourd'hui :** ce qui se passe.
- **Ce que tu veux :** ce qui doit se passer.
- **À ne pas toucher :** ce qui doit rester pareil.
- **Vérification :** le test ou l'essai qui prouve que c'est bon.

Ce résumé n'est pas une demande d'accord : continue sans attendre, sauf si un choix change ce qu'il verra. La tâche quotidienne n'attend rien non plus.

## Garde-fous

- Bug : d'abord un test qui échoue à cause du bug, puis la correction.
- Même vérification ratée 3 fois : arrête-toi et dis où ça bloque.
- N'affaiblis et ne supprime jamais un test pour qu'il passe. Signale tout test existant modifié.
- Nouvelle dépendance ou nouvel outil : vérifie qu'il existe vraiment, qu'il est sûr et nécessaire, avant de l'installer.
- Termine par ce qui a changé, le résultat des tests et ce qui n'a pas pu être vérifié.

## À chaque version de l'app

- Même numéro dans `package.json` et `APP_VERSION` (`src/lib/store.ts`).
- Copie de sécurité dans `store.ts` : une constante `LS_BACKUP…`, sa ligne dans `snapshotBeforeUpdate()`, et en tête de `getBackup()`.
- Section « Nouveautés » en haut du `README.md`, terminée par une ligne **Sécurité**.
- Tests dans `src/tests/vXYZ.test.ts`, avec le cas d'une ancienne sauvegarde et celui de la fusion entre appareils.

Un changement qui ne touche pas l'app (documentation, GitHub Actions) n'a pas besoin de nouvelle version.

## Le vérificateur (obligatoire avant chaque pull request)

- Lance l'agent `verificateur` (`.claude/agents/verificateur.md`) avec la demande d'Arnold et la branche, même pour une petite modification. S'il n'est pas dans ta liste d'agents, lance un agent général avec ce fichier comme consignes. Arnold a demandé ce sous-agent : pas besoin de son accord.
- Si un texte japonais ou français a changé, lance d'abord le correcteur.
- Corrige ce qu'il trouve, puis relance-le sur les corrections. Ouvre la pull request quand il ne reste rien « À corriger », et mets-y son verdict.
- Seule exception : « Amélioration du jour pour Kioku », la tâche quotidienne qu'Arnold a autorisée à publier seule, garde ses propres vérifications.

## Le correcteur (obligatoire pour tout texte japonais ou français)

Arnold apprend avec ces cartes : une traduction fausse est le pire des bugs.

- Mot, phrase, exemple ou explication ajouté ou modifié dans `src/data` : lance l'agent `correcteur` (`.claude/agents/correcteur.md`) sur la liste donnée par `node scripts/correcteur/verifier.mjs`, applique ses corrections, puis `node scripts/correcteur/verifier.mjs --ok`. Arnold a demandé ce sous-agent : pas besoin de son accord. Le test v172 échoue si une ligne n'est pas relue.
- Texte japonais, ou son explication, écrit dans le code (`src/lib/kaiwa`, `conjugate.ts`, `exam.ts`…) : même relecture. Aucun test ne le rappelle, car le script ne regarde que `src/data`.
- Jamais `--ok` sans relecture.
- Deux mots n'ont jamais la même traduction. Mots de sens proche ou qui se prononcent pareil : une précision entre parenthèses dans `fr`, et le groupe dans `src/data/nuances.json` (90 caractères au plus par explication).
- Pas de japonais ni de symbole dans le `fr` d'un mot : la voix le lit. Après un changement de `fr`, relance `scripts/voix/fr.py` puis `manifest.py`.
- Ne relance pas `scripts/blocks/*.py` sur les phrases existantes : ils effaceraient les corrections faites à la main dans `blocks.json` et `gloss.json`.

## Commandes

- `npm ci`, puis `npm run dev` pour essayer l'app (largeur iPhone : 390 px, clair et sombre).
- `npm test` : tous les tests. `npx vitest run src/tests/v152.test.ts` : un seul fichier.
- `npm run build` : vérifie aussi les types. Tests et build sont relancés sur chaque pull request.

## Pièges

- `supabase/functions/kaiwa` (Sora) n'est **pas** déployée par GitHub : c'est une étape à part dans Supabase, et les tests ne l'exécutent pas.
- Le son et le micro sur iPhone demandent un vrai toucher et ne sont pas testables ici : dis-le dans la pull request.
- N'ouvre pas en entier `src/data/*.json`, `public/fr` et `public/ja2` : ils sont très gros.
- Les choix déjà faits sont dans les « Nouveautés » du `README.md` : cherche-y le sujet avant de changer un comportement.
