# D — Orchestration, tâches, GPU, moteurs (audit en lecture seule)

Date : 2026-11-29. Branche `main`, commit `71fde4e`. Principes visés : O01-O12, R07, R09, P18, P20.

Étiquettes : **[CODE]** lu dans le dépôt · **[TESTÉ]** exécuté ou mesuré pendant l'audit · **[HYPOTHÈSE]** déduction non vérifiée.

Vérifié : `npx tsx --test` sur `worker/`, `worker/comfyui/`, `lib/tasks/`, `lib/renders/`, création et chaînes : **227 tests, 227 passent** [TESTÉ]. Aucun worker lancé, aucun GPU, aucun appel distant.

## 1. Machines à états réelles

| Tâche | Table | États | Rejeu auto | Annulation | Reprise au redémarrage |
|---|---|---|---|---|---|
| Vidéo | `jobs` | `en_attente` → `en_cours` → `termine` / `echoue` | oui, `tentatives_max` = 2 (`lib/params.ts:18`, `worker/index.ts:359-370`) | `echoue` + « Annulée » | remis `en_attente`, sans consommer d'essai (`worker/resume.ts:81-85`) |
| Image | `asset_generations` | + `annulee`, `traduction` | non | `annulee` | `echoue` « Interrompue » (`resume.ts:55-77`) |
| Appel LLM (y compris Open H3 IR) | `agent_runs` | `en_attente`, `en_cours`, `termine`, `echoue`, `annulee` | non (renvois hors schéma dans `lib/llm/execute.ts:105-196`) ; Open H3 IR : 3 seeds (`lib/h3ir/compiler.ts:67,195-231`) | coupe la connexion | `echoue`, jamais rejoué (`resume.ts:89-104`) |
| Export | `montage_exports` | 4 états | non | aucune | remis en file (`worker/montage-export.ts:34-38`) |
| Demande | `demandes` | `en_attente`, `en_cours`, `termine`, `echoue`, `annulee` + étapes JSON | non | annule la tâche courante (`lib/tasks/requests-pilot.ts:121-136`) | reprend seule : tout est en base |
| Installateur | `creations_projet` | 8 étapes linéaires | 1 relance des sous-tâches en échec (`lib/agents/creation.ts:94-99`) | `arretee` | reprend seul ; reprise manuelle après échec |
| Lot d'agents | `propositions.lot` + `agent_runs` | statut recalculé | via installateur | `annulerLot` | `finaliserLotsOrphelins` (`worker/index.ts:488`) |

[CODE] partout.

Quatre types de demandes, chacun avec sa liste d'étapes écrite en dur : `iteration-plan` (agent → [assets → prompts → images] → recompilation → rendu), `fiche-plan` (références → assets → prompts → images → compilation), `ajout-plan`, `ajout-scene` (`lib/tasks/requests.ts:10-32, 155-275`). Les règles de décision sont pures et testées.

Une seule itération de plan à la fois, **tous projets confondus** (`lib/tasks/requests-iteration.ts:41-60`). Une seule demande en cours par cible (index partiel `db/schema.ts:704`). [CODE]

Un rendu final exécute 2 ou 3 prompts ComfyUI dans **un seul** job : upscale → finition, précédés d'une régénération si le latent de la prévisualisation n'est plus valable (`worker/index.ts:197-311`, `lib/renders/video-steps.ts:10-23`). [CODE]

## 2. Ordonnancement et swaps

### Ce que fait réellement le code [CODE]

- Deux voies parallèles : une `comfyui` (images + vidéos) et `LLM_PARALLELE` voies `llm` (`worker/index.ts:512-524`). Les deux travaillent **en même temps** sur la même carte.
- Verrou exclusif seulement pour l'upscale et la création de projet (`worker/index.ts:441-469`, `worker/gpu-lock.ts`). Seul l'upscale décharge le LLM ; seule la création décharge ComfyUI.
- Choix : étape de demande d'abord, puis image > LLM > vidéo, puis FIFO (`worker/scheduler.ts:29-40`). Comme les voies sont séparées, l'arbitrage n'a plus lieu qu'entre image et vidéo ; « LLM avant vidéo » et le paramètre `precedent` (jamais passé, `index.ts:438`) sont morts.
- Un plan « suite » attend le rendu du précédent (`worker/index.ts:93-97`, `lib/clips/chains.ts`). C'est la seule dépendance connue de l'ordonnanceur.
- Les images d'un projet sont retenues pendant sa création (`worker/images.ts`, mesure citée : environ 3 min perdues sur 25).
- Budget de contexte pour les appels LLM parallèles (`lib/llm/budget-context.ts`).
- Les images demandées par une itération n'ont pas de priorité « demande » (`TacheEnAttente.demande` n'est posé que pour LLM et vidéo, `index.ts:428-430`) : elles attendent derrière un lot d'images de fond.

Commentaires périmés qui affirment l'inverse (« le worker ne fait qu'une chose à la fois ») : `lib/renders/gpu.ts` (en-tête), `worker/scheduler.ts:3-6`. [CODE]

### Mesures existantes [TESTÉ : relecture du journal, pas de nouvelle mesure]

`data/journal-worker.jsonl`, 2026-10-16 → 2026-11-27 (peut mêler des essais, mode non identifié) :

| Genre | n | médiane | max |
|---|---|---|---|
| LLM | 1214 | 17 s | 3449 s |
| Image | 332 | 39 s | 269 s |
| Vidéo | 398 | 179 s | 3725 s |

- 108 démarrages sur 1980 (5 %) ont chevauché une tâche de l'autre domaine.
- Dans la voie ComfyUI : seulement 39 alternances image↔vidéo (13 + 26) contre 617 enchaînements de même genre.
- 61 libérations de mémoire. Leur durée enregistrée ne mesure que l'appel HTTP, **pas le rechargement du modèle** : le coût réel d'un swap n'est mesuré nulle part dans ces données.

### Conséquence pour la R&D

La prémisse « le LLM et les moteurs image/vidéo ne cohabitent pas, les swaps coûtent » (O05, synthèse) est **partiellement contredite par le code** : depuis le 2026-10-16 les tâches ordinaires cohabitent ; seuls l'upscale et le gros modèle de création prennent la carte seuls. L'exemple « 6 transitions contre 2 » ne correspond pas à ce que fait l'application. [CODE] La qualité de cette cohabitation (ralentissements) reste à mesurer ; un ralentissement est rapporté en commentaire (2,4 tokens/s au lieu d'environ 60 pendant les premières images d'une création). [HYPOTHÈSE pour les autres cas]

## 3. Objectifs et prérequis (O02-O05)

Il **n'existe pas** de représentation générale d'un objectif ni d'un graphe de prérequis. [CODE] Il existe en revanche :

1. un résolveur de prérequis local et propre, pour un plan : `deciderReferences` / `deciderImages` (`lib/h3ir/preparation.ts`) constate ce qui manque (références, prompts, images, master d'une édition : `preparation-db.ts`), le produit, puis compile. Il ne refait pas ce qui existe (O04 satisfait à cette échelle) ;
2. un enchaînement film entier jusqu'au scénario relu (installateur) ;
3. des lots manuels par épisode : « Écrire les fiches » (`lib/agents/creation-db.ts`, `lancerFichesApresCreation`), prévisualisations (`app/plans/actions.ts:286`), passage de nuit = upscale des plans prévisualisés (`app/plans/actions.ts:214-230`).

Manques : pas d'objectif « amène ce plan / cette scène jusqu'à la vidéo » (la demande `fiche-plan` s'arrête à la fiche ; le rendu est un geste séparé) ; aucune échelle « scène » pour la production ; pas de stratégie d'exécution sélectionnable (O01/O03).

## 4. Reprise, interruption, annulation

Bon niveau. [CODE] État en base, prise gardée par statut, annulation ciblée vérifiée dans `/queue` avant `/interrupt` (`worker/cancellation.ts`), distinction indisponibilité / échec (`index.ts:333-351`).

Trous :
- **Doublon possible** : ComfyUI continue le prompt d'un worker mort, la vidéo reprise est resoumise (documenté `resume.ts:31-34`). `comfyui_prompt_id` est stocké mais pas relu.
- Même doublon après une coupure réseau en cours de rendu (`index.ts:347-351`).
- **Délai dépassé sans interruption** : au bout de 30 min (vidéo, `index.ts:300-303`) ou 10 min (image, `images.ts:183`), la tâche échoue ou est rejouée **sans annuler le prompt** côté ComfyUI. Le rejeu s'empile derrière le prompt toujours actif. [CODE ; effet réel HYPOTHÈSE]
- Un rejeu automatique vidéo reprend même seed et même entrée : utile pour un incident passager, inutile pour une erreur déterministe (borné à 2).

## 5. Protection des résultats précédents

| Cas | Constat |
|---|---|
| Échec d'une nouvelle variante vidéo | Les fichiers antérieurs restent (préfixe et dossier de latents par rendu et tentative, `index.ts:210-226`). Bon. |
| **Lancement** d'une nouvelle variante vidéo | `creerJobRelance` remet `renduRetenuId` et `pretUpscaleAt` à `null` (`lib/renders/job-retry.ts:74`), sauf upscale de l'essai retenu. **Le choix de l'auteur est effacé avant même le résultat.** |
| Conséquence au montage | Sans rendu retenu, le défaut est le rendu lisible le plus récent (`lib/montage/queries-montage.ts:71`). Une variante non choisie devient donc celle du film dès qu'elle réussit (sauf entrée de montage qui épingle un rendu). La source du raccord du plan suivant change aussi (`lib/clips/queries-continuity.ts`). |
| Échec d'un job | `plans.statut` passe à `echoue` même si un bon rendu existe (`index.ts:367`). |
| Adoption d'une image | Copie par-dessus `assets/<projet>/<code>.<ext>` (`lib/assets/generation-adoption.ts:23-30`). L'ancienne image ne survit que si son candidat est encore dans les candidats gardés ; une image importée à la main n'a pas de candidat : elle est perdue. |
| Export | Fichier provisoire puis renommage. Bon. |

C'est contraire à O10 / C13 (« retenir est distinct de fabriquer », « la précédente reste la référence »). [CODE] C'est le défaut le plus net de ce périmètre. La remise à `null` est un choix écrit (« A new attempt puts a ready clip back into iteration ») : à arbitrer, pas un bug accidentel.

## 6. Intégration d'un résultat alors que la référence a changé

| Point | Comportement | Gravité |
|---|---|---|
| Job vidéo | Le prompt est assemblé **à l'exécution**, pas au clic (`index.ts:103-155`). Les modifications faites entre-temps partent avec le rendu ; `promptUtilise`, `dureeUtilisee`, `descriptionUtilisee` gardent la trace. La péremption est ensuite calculée (`lib/clips/stale-clips.ts`). Cohérent, mais à dire à l'auteur. | faible |
| **Fiche compilée** | Appliquée sans relecture avec `confirmeEcrasement: true` (`requests-sheets.ts:321`, `iteration-application.ts:52`). Aucune comparaison avec l'état au lancement. Les références d'image du plan sont **effacées et remplacées** (`appliers/sheet.ts:138-150`) : une référence ajoutée pendant la compilation disparaît. Le prompt ancien reste dans l'historique, pas les références. | moyenne |
| **`ficheDescription`** | Écrit avec la description **courante** à l'application (`appliers/sheet.ts:168`) alors que la compilation Open H3 IR n'apporte pas de description (`lib/h3ir/conversion.ts`, `apres = { sections, refs, moteur }`). Si l'auteur modifie le texte du plan pendant la compilation, la fiche issue de l'ancien texte est marquée à jour du nouveau : **péremption silencieuse**. | moyenne (chemin certain, fenêtre de 1 à 3 min) |
| **Adoption automatique d'image** | Aucun contrôle : une génération de lot écrase `assets.fichier` et `promptGeneration` (`generation-adoption.ts:39`) même si l'auteur a importé une image ou réécrit le prompt depuis le lancement. | moyenne |
| « Instantané » des sources d'édition | `asset_generation_sources.fichier` garde un **nom**, et l'adoption réécrit le même nom : ce n'est pas un instantané du contenu (`images.ts`, `envoyerSources`). | faible à moyenne |
| Workflow | Relu du disque à chaque étape (`index.ts:77-81`) ; ni empreinte du graphe ni des modèles sur le job. « Même seed = même résultat » n'est vérifiable qu'à graphe constant. | faible (gêne la référence de mesure) |

Tout est [CODE] ; aucun de ces scénarios n'a été reproduit.

## 7. Budgets et bornes (O12, R03)

Tout est borné : vidéo 2 tentatives ; image 0 ; LLM renvois limités ; Open H3 IR 3 essais ; retouche 2 ; installateur 1 relance ; polls 30 et 10 min ; LLM injoignable → échec après délai ; ComfyUI injoignable → attente illimitée (voulu, `index.ts:417-425`). Aucune boucle de révision autonome. **Conforme.** Il n'existe pas de budget « par objectif » (temps ou nombre de rendus), et rien n'en a besoin tant qu'il n'y a pas d'automatisation jusqu'à la vidéo.

## 8. Capacités des moteurs et couplage

### Où elles sont écrites [CODE]

| Capacité | Valeur | Emplacement(s) |
|---|---|---|
| Durée d'un clip | 4-10 s entières | source : `lib/clips/clip-checks.ts:64,67`, importée par une quinzaine de modules ; **recopiée en dur** dans 4 skills et leurs schémas (`scenario-episode`, `scenario-scene`, `relecture-scenario`, `iteration-plan`) |
| Grille d'images | 24 i/s, 17k+5 | nœud `22:24` des graphes ; `lib/renders/image-grid.ts` |
| Résolution | 0,4 MP verrouillée | `lib/renders/video-steps.ts:5`. Restes : `resolution-video.ts` (0,2/0,3/0,4), colonnes `plans.megapixels` / `jobs.megapixels` défaut 0,2 |
| Références d'image | 6 | `clip-checks.ts:27`, `clip-continuity.ts:10`, `mapping.ts:59`, `h3ir/references-clip.ts` : quatre constantes |
| Références vidéo | 2 dans l'app (`clip-checks.ts:29`), 3 dans le mapping (`mapping.ts:96`) | incohérence |
| FPS | `plans.fps` éditable dans l'interface (`components/clip/ClipDraft.tsx`), **jamais injecté** (`mappingThreeSteps.ts:83-89`, confirmé par `workflows/README.md`) | réglage sans effet |
| Nœuds ComfyUI | identifiants fixes | `mappingThreeSteps.ts`, `imageMapping.ts`, `mapping.ts` |
| Format du prompt H3 | 6 sections, `<Picture N>` | `plan_prompt_sections`, `clip-continuity.ts:22-67`, compilateur |
| Raccord | latent Motion Context ou dernière image | `worker/index.ts`, `queries-continuity.ts`, colonnes `jobs.latent_dossier`, `job_source_id`, `continuite` |
| Taille / modèle image | H3 Image, 6 sources, dessin 16 MP | `lib/assets/asset-generation.ts`, graphes |
| Paramètres en base | `duree_plafond_secondes` défaut 10 (`lib/params.ts:16`) | jamais lu hors `params.ts` : réglage mort |

### La limite de 10 s

Vérifiée : c'est **une décision de l'application**, pas une limite du graphe. Le nœud de durée est un `PrimitiveFloat` (valeur 8 dans le fichier) suivi d'une expression sans plafond ; `workflows/README.md` documente 12 s = 294 et 15 s = 362 images. Le motif écrit est la VRAM et la précision du geste à 0,4 MP (`clip-checks.ts:65-66`). La formule de la synthèse (« le moteur impose actuellement dans le workflow ») est à corriger. `workflows/README.md` dit encore « 5 à 10 » (le code dit 4 à 10). [CODE]

### Niveau de couplage

Côté exécution : **bon**. Le client ComfyUI est une interface (`worker/comfyui/types.ts`, stub + http), l'injection est isolée dans des fichiers de mapping, testés contre les JSON.

Côté données et métier : **fort et assumé**. `plans` mêle intention narrative (`titre`, `description`, `liaison`, temps fort) et fabrication (`seed`, `fps`, `megapixels`, `dureeGenerationSecondes`) ; la durée de montage est forcée égale à la durée de génération (`appliers/sheet.ts`, `iteration-application.ts`, `app/plans/actions.ts:94,157,431`) ; la limite de 10 s gouverne l'écriture du scénario.

### Plan contre clip (O08, R07, P18)

`plans` = plan de réalisation **et** clip de génération, en 1:1. Un clip peut contenir plusieurs prises (`[Shot N]` dans le prompt), mais seulement comme texte. Un plan de 25 s n'est pas exprimable : il faut des plans distincts chaînés en « suite ». La table `montage_entrees` couvre déjà « montage effectif distinct du prévu » (0..n entrées par plan, rognage) : **P18 est en grande partie satisfait**. [CODE]

### Workflows morts

`VID_REF2VA.json` n'est plus soumis par le worker : `CHEMINS_WORKFLOWS` ne référence que les trois étapes (`index.ts:66-76`). `injecterValeurs` et `cablerSortie` (`worker/comfyui/mapping.ts:107-242`) ne sont appelés que par les tests ; `knip` ne le voit pas pour cette raison. Restent utiles dans `mapping.ts` : `verifierEntree`, `injecterReferences`, `nomDistantDepuisChemin`, `ErreurEntreeInvalide`, le type de graphe. Les nœuds personnalisés propres à REF2VA (`deploy/gpu/custom-nodes.txt`) sont à revoir avec. [CODE] `VID_Generation_suite` / `VID_Finition_suite` sont marqués « non testé en réel » dans le README (à confirmer avec l'auteur, la doc est peut-être en retard). Les références audio (`ref_type` = `audio`) ne sont ni lues par le worker ni injectées (`index.ts:131-136`).

## 9. Faut-il un orchestrateur général ?

**Non. Disproportionné à ce stade.** Raisons :

1. Un utilisateur, une carte, au plus quelques dizaines de tâches ; la file FIFO + priorité + une dépendance de raccord suffit.
2. L'optimisation des swaps, argument principal d'O05, a peu de matière : voies parallèles, 39 alternances image↔vidéo en six semaines, coût d'un swap jamais mesuré.
3. Les prérequis réels forment une chaîne courte et connue (références → prompt → image → fiche → rendu → upscale), pas un graphe arbitraire.
4. Le backlog a déjà refusé une bibliothèque de file et de machine à états, et l'existant (règles pures, état en base, reprise) est sain.

**Plus petite évolution suffisante**, dans l'ordre :

- **L0 — Fiabilité (sans nouvelle abstraction)** : ne plus effacer le rendu retenu au lancement d'une variante (arbitrage auteur) ; interrompre le prompt au dépassement de délai ; à la reprise, relire `comfyui_prompt_id` (/history, /queue) avant de resoumettre.
- **L1 — Intégration sûre** : enregistrer à la pose d'une tâche une empreinte des entrées (description, références, `fichierAt`) ; à l'application, si l'empreinte a changé, ne pas écraser : laisser la proposition « à relire ». Mécanisme unique pour fiche, itération et adoption automatique. `ficheDescription` = texte réellement compilé.
- **L2 — Objectif jusqu'à la vidéo** : ajouter à la demande `fiche-plan` une étape optionnelle `rendu` (le motif existe dans `iteration-plan`), puis un lot « scène » = une demande par plan. C'est O02 pour l'essentiel, sans moteur de dépendances.
- **L3 — Capacités du moteur en un seul module** (`durée min/max`, grille, références, résolution), lu par les contrôles et **injecté dans les entrées des skills** au lieu d'être écrit dans leur texte. Un objet de constantes, pas une interface multi-moteurs : un seul moteur existe.
- À ne pas faire maintenant : table `clips` distincte de `plans`. La créer seulement si un besoin réel de plan > 10 s est constaté et que le raccord par latent est validé en image réelle.
- Mesurer avant d'optimiser : ajouter au journal le temps de chargement des modèles (les nœuds de chargement sont déjà chronométrés dans `data/mesures-calcul.jsonl`).

## 10. Matrice de conformité

| Réf. | Statut | Preuve | Action | Risque | Validation |
|---|---|---|---|---|---|
| O01 hybride + automatisation | partiel | installateur jusqu'au scénario relu ; lots manuels ensuite | L2 | moyen | parcours réel avec auteur |
| O02 autonomie à toute échelle | partiel | plan, ressource, film (texte) ; pas de scène ni d'objectif vidéo | L2 | moyen | test d'usage |
| O03 périmètre / autonomie / stratégie | absent comme concepts, peu nécessaire | — | ne pas modéliser | — | — |
| O04 objectifs et prérequis | partiel (bon à l'échelle du plan) | `lib/h3ir/preparation.ts` | conserver, étendre au rendu | faible | tests purs |
| O05 ordonnancement créatif et matériel | compatible, prémisse en partie périmée | `index.ts:441-524`, `chains.ts` | mesurer les chargements | faible | journal sur session réelle |
| O06 déterminisme | compatible | décisions pures testées ; choix des références par code, LLM en cas de doute | conserver | — | 227 tests |
| O07 quatre niveaux | partiel | exécution isolée ; intention et technique dans `plans` | L3 ; pas de refonte | moyen | tests de mapping |
| O08 / R07 plan ≠ clip | incompatible (1:1) | `db/schema.ts:142-190` | différer, arbitrage | **élevé** si fait | besoin prouvé |
| O09 itération généralisée | compatible pour plan, clip, ressource ; partiel scène/séquence | demandes, essais, candidats | L2 | faible | — |
| O10 reprise ciblée, conservation | **partiel avec défauts** | §4, §5, §6 | L0, L1 | moyen | tests d'intégration sur base locale |
| O11 / R09 périmètres décisionnels | partiel | la fabrication n'altère pas le récit ; mais application sans relecture qui écrase des références choisies à la main | L1 | moyen | — |
| O12 exécution bornée | compatible | §7 | conserver ; couper au délai | faible | tests worker |
| P18 montage prévu / effectif | compatible en grande partie | `montage_entrees`, rendu retenu, rognage | corriger le retour au défaut (§5) | faible | test montage |
| P20 engagement, modification éclairée | partiel | péremption calculée et affichée, jamais de cascade (bon) ; pas d'annonce d'impact avant de changer une image d'asset au-delà du nombre de plans (`nbPlansRendusCitant`) ; adoption sans avertissement | L1 | faible | usage |

## 11. Conserver / adapter / scinder / remplacer / retirer

**Conserver** : worker séparé et file en base ; deux voies + verrou exclusif ; prise gardée par statut ; annulation vérifiée ; distinction indisponible / échec ; règles pures (`scheduler`, `chains`, `requests`, `creation`, `preparation`, `video-steps`) ; péremption par comparaison de valeurs (aucune cascade) ; historique des essais et instantanés sur le job ; interface client ComfyUI et stub ; montage à deux ordres.

**Adapter** : `creerJobRelance` (sélection retenue) ; application des propositions (empreinte d'entrée) ; adoption d'image ; reprise et délai ; `fiche-plan` (étape rendu) ; regroupement des capacités moteur.

**Scinder** : `worker/index.ts` (564 lignes : boucle, traitement vidéo, soumission) en boucle et tâche vidéo, comme `images.ts` et `llm.ts`. Amélioration, pas un défaut.

**Remplacer** : rien.

**Retirer** (dette, à valider) : `VID_REF2VA.json`, `injecterValeurs`/`cablerSortie` et tests associés ; `resolution-video.ts` au-delà de 0,4 ; réglage FPS (ou l'injecter) ; paramètre `duree_plafond_secondes` ; paramètre `precedent` et domaine collant de l'ordonnanceur ; commentaires « une seule tâche à la fois ».

## 12. Contestations de la R&D

1. **O05 / synthèse** : « les modèles ne cohabitent pas » n'est plus vrai en général dans le code. Ne pas bâtir l'architecture sur la minimisation des swaps.
2. **Synthèse et O08** : la limite de 10 s n'est pas imposée par le workflow, c'est un choix réversible.
3. **O03** : modéliser périmètre, autonomie et stratégie comme trois dimensions n'a pas d'utilisateur dans une app mono-utilisateur où l'autonomie se dit par le bouton cliqué.
4. **O04** : « orchestration par objectifs et dépendances » ne doit pas devenir un composant ; quelques étapes de plus dans `demandes` suffisent.
5. **O08 / R07** : séparer plan et clip touche le schéma, le montage, les raccords, les skills et les projets existants, pour un cas (25 s) que rien ne prouve fréquent et dont le raccord n'est pas validé. Haut risque au sens du CLAUDE.md.
6. **O10** : « vérifier la compatibilité à l'intégration » n'est pas une précaution théorique : c'est un manque réel et la partie la plus rentable à corriger.
7. **C13 contre code** : « une nouvelle variante ne remplace pas la référence » est l'inverse du comportement voulu le 2026-10-12. Contradiction à soumettre à l'auteur.

## 13. Non vérifié

Coût réel des swaps et de la cohabitation ; comportement réel de ComfyUI après délai ou reprise ; rendus « suite » ; contenu des images Docker GPU (`deploy/gpu`, jamais construite de bout en bout selon les notes) ; `docker-compose.yml` (prod à image construite) ne passe aucune variable LLM au worker, contrairement à `docker-compose.prod.yml` qui utilise `env_file` (hors sujet, à vérifier).
