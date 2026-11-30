# H — Contraintes de migration

Audit en lecture seule, `main` à `71fde4e`, 2026-11-29. Étiquettes : **[CODE]** lu dans le dépôt, **[TESTÉ]** commande exécutée en local, **[HYPOTHÈSE]** non vérifié (prod, GitHub, machine GPU non consultés).

Incident de séance : un essai de `drizzle-kit generate` a écrit par erreur un dossier `drizzle/` à la racine ; supprimé aussitôt, `git status` est revenu à son état initial (`audit/`, `labo/`).

## 1. À retenir

| # | Constat | Gravité |
|---|---|---|
| H1 | `npm run db:generate` est inutilisable : les instantanés s'arrêtent à 0012 | bloquant pour la refonte |
| H2 | Les horodatages du journal sont dans le futur : une migration datée « maintenant » serait ignorée en silence sur toute base existante | bloquant, silencieux |
| H3 | Aucune sauvegarde (base ni médias) dans le dépôt | critique |
| H4 | La publication des images ne dépend pas de la CI ; la prod suit `latest` seule | critique |
| H5 | Un commit qui ne touche que des `.md` (donc des `SKILL.md`) ne construit pas d'image | élevé, trompeur |
| H6 | `npm run knip` sort en erreur sur `main` : la CI est vraisemblablement rouge | moyen |
| H7 | En local, les tests de base de données sont ignorés (Docker éteint), hook de commit compris | moyen |
| H8 | La boucle du worker vidéo et toutes les Server Actions n'ont aucun test | élevé pour la refonte |

## 2. Déploiement

- [CODE] Push sur `main` → images `cadence-web` et `cadence-worker` étiquetées `latest` + `sha-court` (`.github/workflows/images-app.yml:7-8`, `:54-56`). Watchtower interroge toutes les 300 s et redémarre web et worker (`docker-compose.prod.yml:47-56`).
- [CODE] Aucun `needs:` ni dépendance à `ci.yml` : une image est publiée même si types ou tests échouent.
- [CODE] `paths-ignore: "**.md"` (`images-app.yml:12-14`). Les prompts d'exécution sont des `agents/skills/*/SKILL.md`, copiés dans l'image du worker (`Dockerfile.worker:15`). [HYPOTHÈSE, sémantique GitHub] un push qui ne modifie que des SKILL.md (et/ou des docs) ne publie rien : la prod garde les anciennes consignes jusqu'au prochain changement de code.
- [CODE] Seul le worker migre, au démarrage (`scripts/docker/worker-entrypoint.sh:20-24`, `set -e`). Le web redémarre indépendamment (`docker-compose.prod.yml:22-37`, il ne dépend que de `postgres`). Conséquences : fenêtre où le nouveau web parle à l'ancien schéma ; si une migration échoue, le worker boucle en redémarrage et le web neuf reste en ligne sur l'ancien schéma.
- [CODE] Retour arrière applicatif possible par étiquette `sha-…` (à écrire à la main dans le compose) ; aucune migration descendante. Revenir à une image antérieure après une migration destructive casse l'application.
- [CODE] `WATCHTOWER_CLEANUP: "true"` supprime l'ancienne image locale (`docker-compose.prod.yml:55`) ; le retour arrière dépend donc de ghcr.io.
- [CODE] Les deux Dockerfile font `npm install` et non `npm ci` (`Dockerfile.web:4`, `Dockerfile.worker:14`) : image non strictement reproductible. Local sous Node 24, CI et images sous Node 22.
- [CODE] `Dockerfile.worker:4-5` se déclare « NON TESTÉ » pour l'installation d'Open H3 IR. [HYPOTHÈSE] état réel en prod inconnu.
- [CODE] L'image GPU (`image-gpu.yml`) est indépendante : déclenchement manuel ou tag `gpu-*`.
- [CODE] `docker-compose.yml` (racine) construit sur place et publie Postgres sur 5432 ; `docker-compose.prod.yml` est le fichier de prod, `docker-compose.dev.yml` la base de dev (volume distinct).

## 3. Mécanisme de migration

- [CODE] `db/migrate.ts:15-21` : `migrate()` de drizzle puis `semerStyles()`. 90 migrations (0000-0089).
- [CODE] `db/migrations/meta/` ne contient que les instantanés 0000-0004 et 0006-0012. À partir de 0013, les migrations sont écrites à la main.
- [TESTÉ] `drizzle-kit generate` sur une copie (scratchpad) : il compare le schéma actuel à l'instantané 0012 et demande des arbitrages de renommage interactifs (`promptNamedWithSchemasConflict`). En non interactif il échoue ; en interactif il produirait un SQL recréant l'existant. `CLAUDE.md` annonce encore `npm run db:generate`.
- [CODE] Le migrateur n'applique une migration que si `dernier created_at < folderMillis` (`node_modules/drizzle-orm/pg-core/dialect.js:62`).
- [TESTÉ] `_journal.json` : 0012 = 2026-09-29, 0040 = 2026-10-25, 0089 = **2026-12-13** (incréments manuels d'un jour), alors que nous sommes le 2026-11-29. Toute entrée datée `Date.now()` avant le 13/12 serait sautée sur une base existante, mais appliquée sur une base neuve : les tests (base neuve) resteraient verts. Règle actuelle implicite : `when` = précédent + 86 400 000. Aucun garde-fou automatique.
- [CODE] Toutes les migrations en attente passent dans **une seule transaction** (`dialect.js:60`) : c'est le piège d'enum de `CLAUDE.md`. Enums restants : `plan_statut`, `job_statut`, `ref_type` (`db/schema.ts:32-49`). Les statuts récents sont des `varchar` contrôlés par l'application : à conserver ainsi.
- [CODE] Habitude actuelle : supprimer dans la même migration que le changement de code, parfois sans reprise (« Base de test : on supprime sans migrer », 0061 et 0062 ; `DELETE` en 0067, 0069, 0081, 0085 ; colonnes supprimées en 0084, 0089). Des fichiers sont « à ôter à part » à la main (en-têtes de 0081 et 0085). Cette habitude est incompatible avec des films à préserver.
- [CODE] Des migrations de données existent et sont soignées (0039, 0062, 0069 : report puis suppression, idempotence) : le savoir-faire est là.
- [CODE] Le semis des styles modifie des données à chaque démarrage : les conceptions dont le style quitte la bibliothèque sont converties en style libre, puis la ligne supprimée (`db/seed-styles.ts:12-41`). C'est une mutation hors journal, à prendre en compte dans un retour arrière.
- [CODE] `db/schema.ts:110-112` : `scenes.genre` morte encore présente ; `db/schema.ts:221` garde des références à des contraintes et fichiers disparus. Dette mineure.
- Dérive `schema.ts` ↔ base réelle : **non vérifiée** (aucune base joignable). Sans instantanés, rien ne la détecte.

## 4. Données à préserver et sauvegardes

- [CODE/TESTÉ] Aucun script, tâche ni document de sauvegarde (`pg_dump`, restauration) dans le dépôt. La base de prod est un volume Docker du mini PC (`docker-compose.prod.yml:13-14`), les médias sur un partage NAS (`:31`). [HYPOTHÈSE] une sauvegarde externe (NAS, VM) peut exister : à confirmer par l'auteur.
- [CODE] Base : projets, briefs/conceptions/conversations (jsonb), scènes, plans, sections de prompt et historique, assets, générations, jobs, montage, propositions, `agent_traces` (seule trace des entrées/sorties LLM, utile comme référence mesurée).
- [CODE] Médias sous `MEDIA_ROOT` (`lib/media.ts:4`) : `assets/<projectId>/`, `projects/<id>/`, `episodes/<id>/`, `plans/<id>/`, `generations/<assetId>/`, `montage/<episodeId>/` (cf. `lib/projects/project-deletion.ts:46-54`). En local : 2,2 Go environ (plans 1,1 Go, generations 614 Mo, assets 443 Mo). [HYPOTHÈSE] volume de prod inconnu. Restes de fonctions retirées : `data/repliques`, `data/_debug`.
- La base et les fichiers sont liés par des **conventions de chemins sur l'id interne** : une restauration doit être cohérente (base et médias du même instant), et une migration ne doit jamais renuméroter `projects`, `plans`, `assets`, `episodes`.
- [CODE] Pas de versionnage : adopter un essai remplace le fichier (même nom). `supprimerProjetComplet` efface définitivement base et dossiers (`project-deletion.ts:99-111`) ; `montage.mp4` exporté remplacé à chaque export. `montage/<episodeId>` ne figure pas dans `dossiersDuProjet` (fichiers orphelins après suppression d'un projet ; signalé, hors périmètre).
- [CODE] **Latents** : sur la machine ComfyUI, `output/h3_latents/<dossier>/{gen,up}` (`worker/comfyui/mappingThreeSteps.ts:9`, `:61-64` ; `deploy/gpu/README.md:15`) ; la base n'en garde que le nom (`jobs.latent_dossier`). Hors de toute sauvegarde côté Cadence. Perdus, ils empêchent le rendu final depuis un aperçu et la continuité par latent (repli image prévu, `jobs.continuite`).
- [CODE] **Un seul worker par base** : la reprise considère tout « en_cours » comme orphelin (`worker/resume.ts`, en-tête « TRAP »). Interdit de faire tourner un ancien et un nouveau worker sur la même base.
- Reprise vidéo : un prompt encore actif côté ComfyUI peut être soumis deux fois (même en-tête). Redémarrer la prod pendant un rendu a un coût GPU.

## 5. Tests

[TESTÉ] `npm run typecheck` : OK. `npm test` : 864 tests, 855 réussis, 0 échec, **9 ignorés**. `npm run knip` : **code de sortie 1** (23 exports et 2 types inutilisés) ; la CI lance la même commande (`ci.yml:43-44`). [HYPOTHÈSE] CI rouge (`gh` non authentifié).

- Les 9 ignorés : tous `lib/agents/proposal-db.test.ts`, motif « aucune base PostgreSQL joignable » (Docker éteint). Mécanisme : `lib/testing/test-db.ts` crée une base jetable, rejoue les migrations, la supprime ; renvoie `null` sinon. La CI fournit Postgres (`ci.yml:19-31`, `:39-42`). Le hook `.claude/hooks/avant-commit.mjs` lance typecheck + tests mais hérite du saut ; il ne protège que les commits faits par Claude.
- C'est le **seul** fichier de test qui touche une base. Aucun test ne valide une migration sur des données existantes.
- `contact-sheet.test.ts:122` dépend de ffmpeg (ignoré si absent).

Couverture par domaine [TESTÉ, script d'analyse d'imports ; « importé par un test » n'est pas une couverture de lignes] :

| Zone | Modules / lignes | Importés directement par un test |
|---|---|---|
| `lib/` | 180 / 23 033 (tests inclus exclus) | 110 modules / 15 168 lignes |
| `worker/` | 32 / 4 228 | 19 / 2 442 |
| `app/` | 36 / 4 103 | **0** |
| `components/` | 92 / 14 056 | **0** |
| `db/` | 4 / 887 | `schema.ts` surtout |

Bien couverts : fonctions pures (fiche d'entretien, inventaire, conversions, h3ir, mapping ComfyUI, ordonnanceur, montage, états de plan).

**Jamais chargés par aucun test**, alors qu'ils écrivent la base ou pilotent le GPU : `app/plans/actions.ts` (664 l.), `worker/index.ts` (565 l., cycle complet d'un rendu), `lib/agents/service-{clips,episodes,conversation}.ts`, `lib/agents/creation-db.ts`, `lib/tasks/requests-{sheets,iteration,additions,pilot}.ts`, `worker/{llm,images,progress}.ts`, `worker/comfyui/httpClient.ts`, `lib/queries.ts`, `lib/agents/queries-agents.ts`, `app/{assets,montage,scenario,taches,demandes,agents}/…actions`, `app/api/media`. Chargés transitivement mais sans test dédié : `appliers/{clip,sheet,asset}.ts` (là où les sorties d'agents deviennent des données), `cancellation-db.ts`, `stale-clips.ts`, `project-deletion.ts` (seule la fonction pure est testée). Pas de test de bout en bout ni d'interface (backlog « Tests e2e »).

## 6. Structure et couplage

[TESTÉ] analyse des `import` :

- **Aucun cycle à l'exécution** (imports statiques hors `import type`). Un nœud de 8 modules en comptant types et imports dynamiques : `lib/projects/design.ts`, `lib/agents/{chat-change,chat-sequence,sequence-display,brief,sheet,sheet-display,types}.ts` : le bloc « conception / entretien » ne se découpe pas aujourd'hui.
- Frontières globalement saines : `lib` n'importe ni `app` ni `worker`. Une inversion : `lib/assets/assetMedia.ts` → `components/assets/AssetCard.tsx`.
- Centres de gravité (fan-in) : `db/schema.ts` 97, `db/index.ts` 79, `lib/agents/types.ts` 64, `lib/media.ts` 34. Tout changement de schéma se propage directement : 79 modules hors tests importent la base, sans couche d'accès (33 arêtes `app → db`, 40 `lib/agents → db`).
- Fan-out : `worker/agents/postProcessing.ts` 43 imports (617 l.), `worker/index.ts` 39, page atelier du plan 30, `lib/agents/context.ts` 21 (845 l.). Ce sont les points de convergence à isoler d'abord.
- `lib/agents` = 68 fichiers / 11 775 lignes, environ la moitié de `lib/` : conversation, propositions, appliers, création, contrôles, contexte, inventaire, à plat (seuls `appliers/` et `view-operations/` sont des sous-dossiers).
- Couture existante intéressante : `worker → lib/agents` (34 arêtes) ; les appliers et le couple proposition / changements (`propositions`, `proposition_changements`, `db/schema.ts:740-795`) forment déjà un mécanisme commun d'intégration, testé en base. Couture moteur : `COMFYUI_MODE=stub` (`worker/comfyui/index.ts:6`) permet de jouer le flux sans GPU.

### Anglicisation et réorganisation de `lib/`

- [CODE] Noms de fichiers anglais et commentaires traduits : **déjà faits** (commits `7de192b`, `55eca39`, `e940e26`, 2026-11-12). `CLAUDE.md` (« Migration du code à faire en dernier ») est en partie périmé.
- [CODE] Restent les identifiants français (`supprimerProjetComplet`, `creerBaseDeTest`…), et les tables, colonnes, URL qui restent françaises par décision.
- Recommandation : ne pas mélanger renommage et refonte. Les modules réécrits naissent en anglais avec un adaptateur à leur frontière ; aucun renommage de masse ; la réorganisation de `lib/agents` suit les responsabilités au fil des lots, par déplacements purs (commits séparés, typecheck comme preuve).

### CSS

[TESTÉ] 10 531 lignes ; `app/globals.css` 5 372 (51 %). Feuilles par composant importées en global (pas de modules CSS), certaines croisées (`brief.css` importé par `AssetSheet`, `scenario.css` par `ReadingView`) : l'ordre de chargement compte et aucun test ne voit une régression. La refonte des fondations n'a pas besoin d'y toucher : **hors périmètre**.

## 7. Stratégies de migration

| Stratégie | Avis pour un développeur seul, à temps partiel |
|---|---|
| Réécriture parallèle (v2 à côté) | **Non.** ~23 k lignes de `lib/` et 14 k d'interface à reproduire, deux produits à maintenir, la prod gèle ; deux workers ne peuvent pas partager une base. |
| Strangler par couture (fonction par fonction, derrière l'interface existante) | **Oui, socle.** Coutures disponibles : skills + contexte + applier, appliers, client ComfyUI, compilateur h3ir. Chaque lot est livrable et abandonnable. |
| Expand / contract sur le schéma | **Oui, obligatoire.** Ajouter (colonnes nullables, tables), remplir, basculer la lecture, supprimer au moins un lot plus tard, après sauvegarde. Compense l'absence de migrations descendantes et la fenêtre web/worker. |
| Drapeaux | **Avec parcimonie.** Une variable d'environnement ou un réglage par skill pour comparer ancien/nouveau ; retirée dès la bascule. Pas de système de drapeaux. |
| Double écriture | **À éviter.** Pour un mono-utilisateur, préférer : une seule source écrite, l'ancienne forme dérivée en lecture (ou un backfill unique). Si inévitable : limitée à un lot, avec contrôle d'écart. |
| Comparaison « à blanc » (ancien et nouveau calculent, seul l'ancien écrit) | Utile pour la préparation de contexte et les adaptateurs déterministes, sans GPU. |

**Recommandation** : strangler par couture + expand/contract, `main` toujours déployable, petits lots, projets existants lus sans conversion obligatoire (les nouvelles connaissances sont facultatives et absentes par défaut), suppressions groupées à la fin après un délai d'usage réel. Chaque lot doit pouvoir être arrêté là sans laisser le produit à moitié.

## 8. Filets à poser AVANT toute refonte (dans cet ordre)

1. **Sauvegarde et restauration** : dump Postgres + copie de `MEDIA_ROOT` du même instant (worker arrêté ou au repos), restauration essayée une fois sur la machine de dev. Ajouter les latents à préserver, ou acter qu'ils sont jetables.
2. **Couper le déploiement automatique** pendant la refonte : épingler la prod sur `sha-…` (ou désactiver Watchtower), ou travailler sur des branches et ne fusionner qu'avec sauvegarde fraîche. Poser un tag git de référence avant le premier lot.
3. **CI verte puis bloquante** : régler knip, faire dépendre `images-app.yml` de la CI, retirer `agents/**` du `paths-ignore`, passer à `npm ci`.
4. **Migrations sûres** : décider entre régénérer un instantané de référence (pour retrouver `db:generate`) ou acter l'écriture manuelle ; dans les deux cas un test qui vérifie `when` strictement croissant **et** cohérent avec la règle de datation, et un test qui compare la base migrée à `schema.ts` (`information_schema`).
5. **Test de montée de version** : restaurer un dump réel (projets 264, 268, etc.), jouer les migrations, compter projets/plans/assets/rendus avant et après.
6. **Postgres disponible en local** pour que les 9 tests et les suivants tournent avant commit.
7. **Tests de caractérisation** des coutures visées, sans GPU ni LLM : entrées LLM construites par `context.ts` (instantanés), sorties d'agents rejouées dans les appliers sur base jetable (`agent_traces` fournit de vraies sorties), graphes ComfyUI injectés, un cycle de job complet en `COMFYUI_MODE=stub`.
8. **Figer la référence de qualité** : commit, skills, modèles, `.env` effectif (`LLM_*`), temps tirés d'`agent_traces` et du journal worker.

## 9. Non vérifié

État réel de la prod (version, `.env`, sauvegardes, volume de médias, dernière CI), comportement de GitHub sur `paths-ignore` pour ce dépôt, dérive schéma/base, purge éventuelle des latents sur la machine GPU, branches `labo-qualite` (7 commits hors `main`) et `chantier-prises-planche` (expérimentales, non intégrées).
