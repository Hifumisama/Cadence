# Z — Contre-audit des livrables 01 à 04

29 novembre 2026 · `main` @ `71fde4e` · lecture seule. Auteur : contre-auditeur indépendant (aucun lien avec les preuves A à H, relues seulement là où c'était utile).

**Étiquettes** : [CODE] lu dans le dépôt · [TESTÉ] exécuté ici · [HYPOTHÈSE] non démontré.

[TESTÉ] `npm run typecheck` : OK. `npm test` : 864 tests, 855 réussis, 9 ignorés, 0 échec. La référence technique annoncée en 01 §1 est exacte.

---

## 0. Ce qui doit changer dans les livrables, par gravité

| # | Gravité | Problème | Où |
|---|---|---|---|
| 1 | **Bloquant** | Le 5ᵉ livrable du mandat (« Synthèse des arbitrages et recommandations pour l'auteur », `cadence-rd-07` l. 37) **n'existe pas**. 03 renvoie à « arbitrage A2 » et « arbitrage A5 » (03 l. 89, l. 109) qui ne sont définis nulle part. | 03 |
| 2 | **Élevé** | Plusieurs **accords explicites** de l'auteur sont rétrogradés en « conditionnels » ou « contestés » sans être soumis à arbitrage : conversation globale (05 §1, validée C), plan ≠ clip (R07/O08, validé B), vision globale de réalisation (P16, « Accord »), maîtrise de l'information (P08, « Accord »), réflexion activée en premier (06 §6, « préférence de l'auteur »). Le mandat dit l'inverse : « Les décisions explicitement validées priment » et « toute divergence structurante doit être soumise à arbitrage » (07 l. 41). | 01 §5-6, 02 §6, 03 lot 10, 04 §7 |
| 3 | **Élevé** | Le lot 1, classé « sans risque », contient D6, D7 et D8, qui **changent ce qu'on envoie au LLM** ; il passe **avant** le lot 2 qui fige la référence. Contradiction directe avec 04 §1 (« référence à figer avant toute modification ») et 04 §2.2. | 03 §2-3, 04 |
| 4 | **Élevé** | Le lien stocké asset ↔ entrée de brief (lot 4) ne tient pas : les sections du brief sont **remplacées en entier** par la sortie du LLM, un identifiant stable y serait effacé à chaque réécriture. Le critère « renommer un personnage ne coupe plus le lien » est inatteignable tel quel. | 02 §4, 03 lot 4 |
| 5 | **Moyen** | Le mécanisme d'empreintes (02 §5.2) duplique des instantanés qui existent déjà, contredit la règle 1 de 02 §2 et laisse deux péremptions en parallèle. Plus simple possible (voir §5). | 02 §5.2, 03 lot 3 |
| 6 | **Moyen** | La fenêtre de déploiement (web neuf sur schéma ancien, worker qui migre au démarrage, migration en échec = worker en boucle) est relevée en `preuves/H` l. 25 mais **absente** du plan de migration. | 03 §1 |
| 7 | **Moyen** | L'option « refonte » est un homme de paille (six familles en composants, base générique, orchestrateur : tout ce que la R&D interdit déjà). L'option sérieuse, **refonte ciblée du noyau de données** sous l'interface et le worker conservés, n'est pas évaluée. | 02 §1 |
| 8 | Faible | Imprécisions de citation et de qualification (D1 « à confirmer en vrai » alors que le code suffit et qu'un test sans GPU le prouve ; ADR 0001 sur-interprété ; limite 10 s présentée comme pure décision d'application). | 01, 03, 04 |

---

## 1. Vérification des affirmations factuelles

| # | Affirmation (livrable) | Verdict | Preuve |
|---|---|---|---|
| 1 | **D1** l'export peut prendre l'aperçu au lieu du final (01 §3.1) | **Confirmée, à préciser** | [CODE] `app/plans/actions.ts:214-226` : la passe de nuit relance tous les plans `previsualise` avec `garderPret: true` ; `lib/renders/job-retry.ts:69-77` ne remet alors **pas** `renduRetenuId` à `null` ; `worker/index.ts:159-164` (`cloreJob`) ne touche que `statut` ; `lib/montage/queries-montage.ts:71` prend `renduRetenuId` comme défaut ; `lib/montage/montage.ts:81-83` et `app/montage/actions.ts:160` exportent ce défaut. **Précision** : seul le bouton « passage de nuit » de la page Montage (`components/clip/NightPassageButton.tsx`) et seulement pour les plans validés « prêt » ; l'upscale lancé plan par plan (`actions.ts:164`, sans `garderPret`) remet `renduRetenuId` à `null` et retombe sur le plus récent, donc le final. Un test sur base jetable en `COMFYUI_MODE=stub` suffit à le prouver : **pas besoin de GPU**, contrairement à 03 lot 1 et 04 §9. |
| 2 | **D2** fiche marquée à jour du texte présent à l'application (01) | **Confirmée** (lignes décalées) | [CODE] `lib/agents/appliers/sheet.ts:165-168` : `ficheDescription = valeurs.description ?? actuel?.description`, lu dans la transaction d'application. Le brief Open H3 IR est construit **à l'exécution** dans le worker (`worker/h3ir.ts` → `lib/h3ir/brief-clip.ts:59`), pas à la pose : le texte compilé n'est enregistré nulle part côté plan. |
| 3 | **D3** références remplacées sans comparer (01) | **Confirmée** | [CODE] `sheet.ts:138-155` : `delete` des références `picture` puis `insert`. Seules les images sont touchées (les vidéos de référence restent). |
| 4 | **D4** adoption automatique qui écrase sans vérifier (01) | **Confirmée** | [CODE] `lib/assets/generation-adoption.ts:21-41` : copie sur `${projet}/${code}.ext`, `unlink` de l'ancien fichier s'il a un autre nom, `promptGeneration` écrasé ; appelée sans condition par `worker/images.ts:197-198` si `adoptionAuto`. Même nom de fichier = écrasement par `copyFile`. |
| 5 | **D5** `avant` jamais comparé (01) | **Confirmée** | [CODE] `lib/agents/proposal-db.ts:176-236` : aucune relecture de l'état courant contre `c.avant`. Nuance : `avant` est une **projection par applicateur** (objet partiel, `appliers/clip.ts:118-132`, `structure.ts:52`, `brief.ts:27-36`), pas une valeur brute : la « garde 1 sans migration » exige une fonction de relecture par applicateur, ce n'est pas trivial. |
| 6 | **D6** paroles de l'auteur coupées (01) | **Confirmée, mais c'est un choix documenté** | [CODE] `lib/agents/context.ts:222-241` : 3 000 car. par message, 6 000 au total, les plus récents gagnent, le premier message (le pitch) part en premier. Le commentaire l. 222-224 dit « Capped (light context) » : c'est une **décision passée**, pas un oubli. La qualifier de « défaut » sans dire qu'elle arbitrait le budget de 44 000 jetons partagé (`worker/index.ts:399-402`) escamote le vrai choix. |
| 7 | **D7** inventaire coupé à 400 car. (01) | **Confirmée** | [CODE] `context.ts:815`. |
| 8 | **D8** renvoi qui annonce toujours une erreur de schéma ; 1ʳᵉ réponse valide perdue (01) | **Confirmée** | [CODE] `lib/llm/execute.ts:140-146` : un contrôle sémantique réutilise `messageDeRenvoi` (l. 60-66, « Ta réponse ne respecte pas le schéma ») ; si la 2ᵉ réponse est hors schéma, `throw` l. 164-167 et la trace ne garde que `derniere` (l. 190). |
| 9 | **D9** pas d'interruption ComfyUI au délai (01) | **Confirmée** | [CODE] `worker/index.ts:300-303` : `gererEchecReel` sans `annulerCoteComfyUI` (utilisé seulement l. 191). |
| 10 | **D10** FPS éditable jamais injecté (01) | **Confirmée** | [CODE] `worker/comfyui/mapping.ts:49` (24 fps fixe), `worker/comfyui/types.ts:14` (« informative »). |
| 11 | Voies LLM et ComfyUI en parallèle (01 §2, §6.2) | **Confirmée, conclusion nuancée** | [CODE] `worker/index.ts:509-524` (une boucle ComfyUI + `LLM_PARALLELE` boucles LLM). Mais l'upscale et la création prennent la carte seuls (`:441-457`, verrou `:379`). La prémisse R&D « ne cohabitent pas **toujours** » (04 O05) n'est pas « périmée » : elle est exacte pour les deux tâches les plus lourdes. 01 §6.2 caricature la R&D. |
| 12 | Clause de style absente du compilateur Open H3 IR (01 §3.3.3) | **Confirmée** | [CODE] `lib/h3ir/brief.ts:200-208` : l'intention = narration + ambiance ; aucun `clauseStyle` dans `lib/h3ir/` ni dans le chemin vidéo du worker. `lib/agents/brief-schema.json:64` promet pourtant « added as is at the start of every video description ». La clause n'atteint que les images (`worker/comfyui/imageMapping.ts:50`, `:94-120`). |
| 13 | Limite 10 s = décision de l'application (01 §6.3) | **Nuancée** | [CODE] `lib/clips/clip-checks.ts:65-67` : décision du 2026-10-27, **motivée par le matériel** (« un clip de 10 s à 0,4 MP tient sur la carte et donne des gestes plus précis qu'un 15 s à 0,2 MP »). C'est donc une contrainte matérielle traduite en règle d'application. La synthèse R&D disait déjà « à vérifier sur l'état du code » ; la « contestation » est surtout de vocabulaire. |
| 14 | Journal de migrations daté dans le futur (01 O1) | **Confirmée, gravité à relativiser** | [TESTÉ] 90 entrées strictement croissantes ; 14 dans le futur, de `0076` (2026-11-30) à `0089` (2026-12-13). [CODE] `node_modules/drizzle-orm/pg-core/dialect.js:62` : une migration n'est jouée que si `created_at` de la dernière en base < `folderMillis`. Le risque n'existe que si quelqu'un date une migration à l'heure réelle (ce que ferait `drizzle-kit generate`, d'ailleurs cassé, O2). C'est une **convention** (+1 jour à 17 h) qu'il suffit d'écrire et de tester. |
| 15 | Pas de conversation globale après la conception ; `page-agent.ts` mort (01 §3.3.5) | **Confirmée** | [CODE] `lib/agents/page-agent.ts` n'est importé que par `page-agent.test.ts:3`. |
| 16 | Réflexion coupée par défaut (01 §6.11) | **Confirmée** | [CODE] `lib/llm/config.ts:75-90` ; [TESTÉ] le `.env` local ne contient aucune variable `LLM_CORPS*` (noms seulement lus). Inconnu : le `.env` de la prod. |
| 17 | Lien entité ↔ asset par égalité de nom (01, 02 §4) | **Confirmée, et pire** | [CODE] `lib/agents/registry.ts:101-123` : égalité de code **et** rapprochement flou (`ressemblant`) pour props et VFX. |
| 18 | Sélection vidéo effacée au lancement d'une variante (01 C13) | **Confirmée** | [CODE] `job-retry.ts:67-77` : toute nouvelle tentative sans `garderPret` met `renduRetenuId` et `pretUpscaleAt` à `null`. **C'est une violation de C13, accord explicite** (« les variantes n'écrasent pas les références actives du seul fait de leur création ») : ce n'est pas un « arbitrage A2 », c'est un défaut. |
| 19 | `scenario-scene` définit un plan comme un appel de génération (01 §2) | **Confirmée** | [CODE] `agents/skills/scenario-scene/SKILL.md:39` : « A plan is one video generation call of 4 to 10 seconds… group rather than split. » |
| 20 | Coût de l'option A : « 23 000 lignes de `lib/` et 14 000 d'interface » (02 §1) | **Nuancée** | [TESTÉ] hors tests : `lib` 22 939 ; `app`+`components` 15 144 en `.tsx`, + 2 887 en `.ts`, + 10 628 de CSS ; `worker` 4 196. Le chiffre d'interface oublie le `.ts` et la CSS. Sans effet sur la conclusion, mais à corriger. |

Bilan : les constats de défauts sont **solides** (aucun infirmé). Les erreurs portent sur la **qualification** (choix passés présentés comme oublis, R&D caricaturée sur deux points) et sur **ce qu'on en déduit**.

---

## 2. Avocat de la refonte : ce qui est sous-estimé

### 2.1 La table `plans` est le pivot de cinq familles à la fois

[CODE] `db/schema.ts:142-190`, colonnes de `plans` : récit (`titre`, `description` en prose avec répliques `<d>`, états de fin et « Consigne de l'auteur » cachée), réalisation (`liaison`, `creativite` = temps fort), fabrication (`seed`, `fps`, `megapixels`, `dureeGenerationSecondes`, `ficheDescription`), état de production (`statut`, `pretUpscaleAt`, `renduRetenuId`), montage (`dureeMontageSecondes`, `timecodeMusique`). Chaque lot de la consolidation y **ajoute** quelque chose (`fiche_entrees` en lot 3, étape rendu en lot 9). La couture renforce le pivot au lieu de le desserrer.

L'argument « aucun défaut observé ne vient de la confusion plan/clip » (01 §6.7) est faible :
- [CODE] le skill narratif reçoit l'ordre de **grouper pour économiser des générations** (`scenario-scene/SKILL.md:39`). C'est R07 violé à la source, dans le texte qui écrit l'histoire.
- 01 lui-même note « 10 s dans la dramaturgie » (matrice R07) et « la chaîne `suite` » comme substitut de plan continu.
- Le seul banc qui a structuré le découpage (perdu 3/3) testait une **sortie** structurée du scénariste, pas une **séparation de stockage**. 02 §10 confond les deux pour refuser « stockage structuré des états ou du découpage ».

Le coût « 4 à 6 fois » de la scission (02 §6) n'est pas comparé au coût **cumulé** de chaque lot qui doit composer avec le pivot.

### 2.2 La prose comme seule mémoire est un format multiplexé

[CODE] `plans.description` porte narration, répliques (`separerDescription`, `lib/h3ir/brief.ts:159`), état de fin (`sansEtatDeFin`, `context.ts:815`) et consigne de l'auteur (`conserverConsigneAuteur`, `sheet.ts:166`). L'intégrité repose sur des analyseurs de texte. Garder la prose comme **format d'écriture** n'oblige pas à en faire le **seul format de stockage** ; le livrable ne distingue jamais les deux.

### 2.3 `context.ts` (845 lignes) et `lib/agents` à plat (97 entrées)

[CODE] `lib/agents/` mélange services, appliqueurs, contrôles, logique de chat, accès base. 02 §9 crée `lib/context/`, `lib/integrity/`, `lib/engines/` « une mission à la fois », pendant que `CLAUDE.md` prévoit déjà une réorganisation de `lib/` et une anglicisation « en dernier ». [HYPOTHÈSE] Trois conventions coexisteront longtemps (ancien `context.ts`, nouveaux constructeurs, future réorganisation), et la « migration une mission à la fois » n'a ni date de fin ni critère de retrait de l'ancien fichier. C'est une refonte, sans en assumer le nom.

### 2.4 « Absent = comportement actuel » devient permanent

Lots 3 et 4 : empreintes nulles, lien stocké nul, péremption ancienne « en repli ». Les projets anciens ne seront jamais convertis (03 §4), donc les replis ne partent jamais. C'est exactement la mécanique qui fabrique de la dette. Le plan ne prévoit **aucune** date ou condition de retrait des replis.

### 2.5 Ce que la refonte sérieuse serait (non évaluée)

Pas les six familles. Une **refonte du noyau** : séparer `plans` en « moment du scénario » / « clip de fabrication », sortir répliques et consignes de la prose, un seul constructeur de contexte, **sous** l'interface, le worker, la file, les propositions et le montage conservés (que 01 §4 juge sains, à raison). Elle mérite une ligne dans 02 §1 avec son coût et son déclencheur, ne serait-ce que pour être écartée honnêtement.

**Où la consolidation a raison** : le worker, la file, les propositions, la péremption calculée à la lecture, le montage à deux ordres sont sains [CODE, cohérent avec 01 §4]. Réécrire cela serait du gaspillage.

---

## 3. Principes R&D maltraités et contradictions internes

### 3.1 Principe par principe

| Réf. R&D | Statut R&D | Traitement par les livrables | Verdict |
|---|---|---|---|
| 05 §1, §4 conversation globale | **Accord explicite (C)** | Lot 10 « conditionnel », « besoin à confirmer » | **Accord rétrogradé sans arbitrage** |
| R07 / O08 plan ≠ clip | **Accord explicite (B)** | « Disproportionné aujourd'hui », `plans` = clip décidé en 02 §6 | Contestation légitime, mais **doit être un arbitrage**, pas une « décision proposée » |
| P16 vision globale | **Accord** | « Forme naïve déjà perdue 4/4 » | **Caricature** : [CODE] `docs/adr/0001-…md` a testé un paragraphe de **style de réalisateur par genre** sur 4 plans **indépendants**, une seed, un LLM. Ce n'est pas une vision globale dérivée du récit sur plans liés. |
| P08 information au spectateur | **Accord** | Lot 10, « corpus révélation avant toute règle » | Acceptable si soumis à l'auteur |
| 06 §6 réflexion activée d'abord | **Préférence explicite de l'auteur** | 04 §7 : référence « sans réflexion », « laisser le modèle doser » irréalisable | Les mesures (`config.ts:75-79`) justifient de contester, **pas de trancher** |
| C13 variantes | **Accord explicite** | « Si arbitrage A2 » | Rien à arbitrer : c'est un défaut (§1, ligne 18) |
| O01, O02 automatisation à toute échelle | **Accords explicites** | « Termine le film » repoussé après lot 9 | Séquencement défendable, à dire comme tel |
| C12 trois niveaux | Décision dérivée | Deux niveaux + « inconnu » | Voir contradiction 5 |
| P02 seuils de délégation | À préciser | Absent | **Oublié** : aucun lot ne traite « quand consulter l'auteur » hors `iteration-plan` |
| P11 question ouverte géographie des lieux | Ouverte | Absente | **Oubliée** |
| R06 identité indépendante du moteur | Accord (B) | Lot 8.2 « remonter les traits en français » | Correct |
| 06 §5 évaluation croisée | Accord (C) | 04 §6 la réduit (« leur accord ne prouve rien ») | Défendable sur les faits rapportés par 01 (1/5 et 0/5, non rejoués ici), mais c'est un accord : **à soumettre** |

### 3.2 Contradictions entre les quatre livrables

1. **Règle 1 de 02 §2** (« une seule référence active ») contre 03 lot 3 (« l'ancienne logique de péremption reste en repli ») et contre `jobs.entrees` qui recopie `promptUtilise`, `dureeUtilisee`, `seedUtilisee`, `descriptionUtilisee` déjà présents (`worker/index.ts:235-250`).
2. **04 §1** (référence avant toute modification) contre **03 lot 1** (D6, D7, D8 avant le lot 2).
3. **04 §2.1** classe le lot 3 « à comportement constant » ; or le lot 3 **arrête** des demandes et refuse des adoptions : le comportement change.
4. **02 §5.2** « deux niveaux seulement » contre **03 §4** « absentes = inconnu » : trois états.
5. **01 §3.3.3** dit que la clause de style a été retirée « faute d'effet » ; **03 lot 7a** propose de la réintroduire « figée par le code ». Le livrable ne dit pas ce qui a changé depuis le retrait.
6. **01 D1** marqué ✔ (vérifié dans le code) mais « à confirmer en vrai en premier », et **03** coche « GPU : vérification de D1 » : le code est univoque et un test sans GPU suffit.
7. **03 §1** « pas de double écriture » contre **03 lot 4** (lien stocké + rapprochement par nom en repli : deux chemins de lecture, et écriture d'identifiants dans un brief que le LLM réécrit).
8. **02 §6** pose une « décision » (plans = clip) que 02 §10 appelle ailleurs « refus » avec déclencheur : statut flottant entre décision, proposition et arbitrage.

---

## 4. Le plan de migration

### 4.1 Ordre et dépendances

- **Réordonner** : 0 → 1a (D1, D2, D3-garde simple, D4, D9, D10, C13 : défauts de données, sans effet sur les entrées LLM) → 2 (référence) → 1b (D6, D7, D8 : changent les entrées ou le dialogue avec le LLM, à mesurer contre la référence).
- **Dépendance manquante** : D6/D7 sans coupe dépend du **budget de contexte** (`LLM_CONTEXTE_TOTAL=44000`, réservation `worker/index.ts:402`). [HYPOTHÈSE] Un inventaire d'un film de 60 plans sans coupe à 400 car. peut dépasser seul ce budget (60 × 1 000 à 1 500 car. ≈ 15 000 à 25 000 jetons, plus le système de 6 000 à 11 000). « Le dire » ne suffit pas : il faut décider quoi faire (lots, résumé, autre modèle). C'est un arbitrage manquant.
- **Dépendance manquante** : le test « base migrée = `schema.ts` » (lot 0.4) suppose un outil de comparaison ; `db:generate` est cassé (O2, instantanés arrêtés à 0012). Ce n'est pas « S ».
- **Lot 4.3** dépend d'un changement du skill `notes-entretien` et de l'appliqueur `brief` (sections remplacées en entier, [CODE] `lib/agents/appliers/brief.ts:26-36`) : c'est un lot 8 déguisé.

### 4.2 Lots trop gros

- **Lot 0** (« S ») : sauvegarde + restauration essayée, épinglage prod, CI verte et bloquante, publication conditionnée, test de datation, test de dérive de schéma, `labo/` ignoré, Postgres local. C'est au moins un M, et le test de dérive à lui seul peut être un L.
- **Lot 3** (« L ») : garde des propositions, module d'empreintes, trois colonnes, arrêt des demandes, péremption élargie à 7 sources, impacts dans l'interface, confirmation narrative dans `iteration-plan`. Le découpage 3a/3b/3c aide, mais 3c (interface d'impacts) mérite un lot à lui, après usage de 3a-3b.
- **Lot 8** : cinq chantiers de skills dont une fusion sous banc vidéo. Chacun est un lot.

### 4.3 Critères invérifiables ou flous

- Lot 3 : « aucun plan n'apparaît périmé **à tort** » : à tort selon quoi ? Avec des empreintes nulles, rien ne peut apparaître ; le critère ne teste rien. Il faut un jeu de cas attendus (plans modifiés / non modifiés) écrit avant.
- Lot 5 : « pas de hausse des défauts d'immobilité constatés en vidéo » : sans taille d'échantillon ni variabilité mesurée (04 §5 dit lui-même qu'aucun écart n'est interprétable sans elle).
- Lot 8 : « gain sur au moins un autre cas » : gain de quoi, mesuré comment.
- Lot 2 : « prouver qu'un changement à comportement constant envoie exactement les mêmes entrées » : bon critère, à condition d'exclure ce qui varie légitimement (horodatages, seeds tirées, `uuid`).

### 4.4 Risques de données en production

- [CODE] `docker-compose.prod.yml:24-53` + `scripts/docker/worker-entrypoint.sh:20-21` : le worker migre **à chaque démarrage**, le web ne dépend que de Postgres. Watchtower (`:56-64`, sondage 300 s, `WATCHTOWER_CLEANUP`) redémarre les deux. Un `select().from(plans)` du web neuf sur un schéma pas encore migré échoue ; si la migration échoue, le worker boucle et le web neuf reste cassé. `preuves/H` l. 25-27 le dit ; **03 ne le traite pas**. Il faut : web qui attend le worker (ou migration dans un service dédié dont web et worker dépendent), et épinglage `sha-…` pendant le chantier.
- Le retour arrière « image précédente » ne vaut que pour des migrations additives ; `0089` est déjà destructive. `WATCHTOWER_CLEANUP` efface l'image locale : le retour dépend de ghcr.io.
- [CODE] `db/seed-styles.ts` (d'après `preuves/H` l. 43) mute des données à chaque démarrage, hors journal : à inclure dans toute restauration.
- Migrations écrites à la main + une seule transaction pour tout le lot en attente (`dialect.js:60-70`) : la règle d'enum de `CLAUDE.md` reste le principal piège ; le plan la mentionne indirectement seulement.

### 4.5 Coût réel pour un développeur seul à temps partiel

[TESTÉ] 163 commits en novembre 2026, 462 au total : la vitesse de code n'est pas le goulot. Le goulot est **le temps de l'auteur** : sauvegardes et restaurations manuelles, séances GPU de 75 min par question (04 §8), votes à l'aveugle (04 §6 reconnaît lui-même que juger coûte cher à l'auteur). [HYPOTHÈSE] Lots 0 à 3 : plusieurs semaines calendaires ; lots 5, 7, 8 : chacun plusieurs séances de banc. Le plan n'a **ni budget global ni critère d'arrêt global**, alors que chaque lot « peut être le dernier ». Il faut au moins : « après le lot 3, point d'étape obligatoire avec l'auteur ».

---

## 5. Le mécanisme d'empreintes (02 §5.2)

### 5.1 Ce qui est juste

- Péremption calculée à la lecture, pas de cascade, `null` = inconnu : conforme à C12 et à l'existant.
- Fonctions pures `diffInputs` / `affectedBy` : testables.

### 5.2 Ce qui est piégeux

1. **Doublon de ce qui existe.** [CODE] la péremption des rendus compare déjà **par valeur** le prompt, la durée, la description et le raccord (`lib/clips/stale-clips.ts:42-110`), avec les instantanés de `jobs` (`worker/index.ts:235-250`). `jobs.entrees` recopie ces instantanés sous forme de hachés : deux vérités.
2. **Mauvais niveau.** Pour un rendu, l'entrée réelle du moteur est le prompt + les références + seed + durée + continuité. L'ambiance de scène ou la description d'asset ne changent un rendu **qu'à travers la fiche**. Les mettre dans l'empreinte du rendu fait signaler deux fois la même cause (fiche périmée **et** rendu périmé).
3. **`asset.file` haché** : hacher des images à chaque affichage de page est coûteux et inutile ; `assets.fichierAt` existe déjà et sert déjà.
4. **Entrées globales** (`brief.music`, `brief.language`, `brief.voiceOver`) : un changement de langue marque **tous** les plans « à réexaminer ». C12 l'accepte, mais l'auteur verra un mur d'alertes : le critère d'arrêt du lot 3 (« alertes = bruit ») se déclenchera presque à coup sûr.
5. **Taxonomie de 13 types** maintenue à la main : chaque nouvelle entrée du compilateur doit y être ajoutée, sinon faux « à jour ». C'est le défaut actuel (`ficheDescription` ne couvre qu'une entrée), déplacé.
6. **Premier chargement** : avec `null` → `[]`, pas de faux positifs, mais aussi **aucune** détection sur les projets existants jusqu'à la prochaine compilation de chaque plan ; le repli sur l'ancienne logique est indispensable et, faute de date de retrait, permanent (§2.4).
7. **Seed** : si une empreinte de fiche inclut la seed, « nouvelle variante » (qui tire une seed, `job-retry.ts:35`) rendrait la fiche périmée à tort.

### 5.3 Plus simple

| Besoin | Proposition | Migration |
|---|---|---|
| D4 adoption | Ne pas adopter si `assets.fichierAt > asset_generations.createdAt` ou si `promptGeneration` a changé depuis la pose (comparer au prompt de l'asset recopié dans la génération à la pose, s'il l'est). | aucune, ou une colonne texte |
| D2 + péremption de fiche | Le brief Open H3 IR est déjà un objet **pur et déterministe** (`briefDepuisPlan`, `lib/h3ir/brief.ts:143`). Le worker l'enregistre (JSON, sans `seed`) avec la proposition ; l'application le recopie dans **une** colonne `plans.fiche_base jsonb`. Péremption de la fiche = reconstruire le brief aujourd'hui et comparer ; la **raison** sort du diff des clés (`intent` → texte ou ambiance, `assets`, `dialogue`, `seconds`). Aucune taxonomie à tenir : toute entrée future du compilateur est couverte d'office. | une colonne nullable |
| D3 | Comparer les références courantes à celles du brief enregistré (même objet) avant de les remplacer ; en cas d'écart, garder les ajouts manuels et avertir. | aucune |
| D5 | Une fonction `lireAvant` par appliqueur (même projection que `previsualiser`), comparée à l'application. | aucune |
| Rendus | Garder `stale-clips.ts`. Seul trou [HYPOTHÈSE à vérifier] : un asset remplacé **dans le même emplacement** par un asset plus ancien ne change ni le prompt ni `fichierAt` ; ajouter les identifiants d'assets soumis à `jobs` (un tableau) le couvre. | une colonne nullable |
| Impacts avant modification | Requête directe sur `plan_refs` (déjà fait par `nbPlansRendusCitant`, `stale-clips.ts:113-122`) et sur `fiche_base`. | aucune |

Coût de lecture : reconstruire les briefs d'un épisode coûte des requêtes par plan ; à faire en lot (une requête par table pour l'épisode) et seulement sur les pages qui l'affichent.

---

## 6. Arbitrages

### 6.1 À soumettre à l'auteur (et absents)

1. **Accords explicites contestés** : conversation globale (05), plan ≠ clip (R07/O08), vision globale (P16), information spectateur (P08), évaluation croisée (06 §5). Pour chacun : maintenir, différer avec déclencheur, ou abandonner.
2. **Réflexion** : référence « sans réflexion » contre la préférence écrite en 06 §6, avec les mesures de `config.ts:75-79` à l'appui.
3. **Budget de contexte** : que faire quand la matière de l'auteur ne tient pas dans 44 000 jetons (lots, résumé montré, autre modèle, refus).
4. **Déploiement pendant le chantier** : couper Watchtower / épingler, avec l'effet sur l'usage quotidien de la prod.
5. **Refonte du noyau** (`plans` scindé, prose démultiplexée) : écartée ou planifiée, avec son déclencheur.
6. **Arrêt des renvois sur signalements** (« A5 ») : il change la qualité des sorties, c'est bien à l'auteur.
7. **Exports touchés par D1** : refaire ou non (déjà prévu, à garder).
8. **Ordre face au BACKLOG** (« Prochain ») et **budget global** du chantier avec point d'étape après le lot 3.

### 6.2 À ne pas soumettre (décider par délégation)

D1 à D10, la conservation de la sélection à la création d'une variante (C13 l'exige : ce n'est pas « A2 »), CI verte, `labo/` ignoré, règle et test de datation des migrations, retrait du réglage FPS, code mort, entrées de `GLOSSARY.md`, enrichissement des traces, constantes moteur dans un module, correction du texte de `brief-schema.json` qui promet la clause de style.

---

## 7. Limites de ce contre-audit

Aucune base ouverte (Docker éteint), aucune exécution de l'application, aucune mesure de taille réelle des descriptions de plans : l'estimation de dépassement du budget de contexte (§4.1) est une [HYPOTHÈSE]. Les preuves A à G n'ont pas été relues ligne à ligne ; je me suis appuyé sur le code pour chaque verdict du §1.
