# Preuves C : exécution LLM, contrôles, convergence

Audit en lecture seule, `main` à `71fde4e` (29/11/2026). Aucun appel de modèle, aucun GPU, base non lue (aucun conteneur en marche).

Étiquettes : **[CODE]** lu dans le code, **[TESTÉ]** exécuté ici, **[LABO]** relevé dans les traces du labo (branche `labo-qualite`, non revérifié), **[HYPOTHÈSE]** non démontré.

**[TESTÉ]** `tsx --test` sur `lib/llm/*`, `creation*`, `stillness`, `iteration-clip`, `screenplays-batch`, `lib/tasks/requests*` : 137 tests, 0 échec.

## 1. Ce qui part réellement au modèle

### 1.1 Corps de requête (skills Cadence)

Construit dans `lib/llm/compatibleOpenAI.ts:46-58` **[CODE]** :

```
model, messages=[system=skill assemblé, ...entrée], stream=true, stream_options.include_usage,
max_tokens, temperature (seulement si fournie),
response_format={type:"json_schema", json_schema:{name:"sortie", strict:true, schema}},
...corpsSupplementaire (jamais renseigné : config.ts:118-121),
...d.corps  -> par défaut {"chat_template_kwargs":{"enable_thinking":false}}
```

Jamais envoyés : `top_p`, `top_k`, `min_p`, `seed`, pénalités, `cache_prompt`, budget de réflexion **[CODE]**.

### 1.2 Thinking : chaîne de résolution

1. `options.corps` (`worker/llm.ts:134` : `CORPS_SANS_REFLEXION` si `sansReflexion`) ;
2. sinon `LLM_CORPS_<SKILL>` (`lib/llm/config.ts:88-89`) ;
3. sinon `LLM_CORPS` ;
4. sinon `CORPS_SANS_REFLEXION` (`config.ts:80, 90`) ; `execute.ts:125`.

- Le `.env` local ne définit ni `LLM_CORPS` ni `LLM_CORPS_*` ni `LLM_MAX_TOKENS*` ; aucun des deux `docker-compose` non plus **[CODE]**. **La réflexion est donc coupée pour les 13 skills et pour la traduction d'intention.** (Une variable posée dans l'environnement du processus ou sur la machine de prod n'a pas pu être vérifiée.)
- `sansReflexion` n'a plus aucun émetteur (grep : seulement `worker/llm.ts:102,134`) : code mort.
- Les profils RunPod lancent en plus llama-server avec `--reasoning off` (`deploy/gpu/profils/16go.llama-swap.yaml:29`) : là, `LLM_CORPS_X={}` ne suffirait sans doute pas à rétablir la réflexion **[HYPOTHÈSE]**.
- Le nom du modèle local contient `thinking` (`.env`, dernière ligne `LLM_LOCAL_MODELE`, deux définitions, la seconde l'emporte) : trompeur, la réflexion est coupée par la requête.
- `CLAUDE.md`/R&D 06 §6 : « commencer avec thinking activé ». **Contradiction directe avec le code et avec le labo** (voir §6).

### 1.3 max_tokens, température

`max_tokens` : `options.maxTokens` > `LLM_MAX_TOKENS_<SKILL>` > `LLM_MAX_TOKENS` > `conversation-agent` 3000, `references-plan` 800 > 16384 (`execute.ts:124`, `config.ts:102-116`) **[CODE]**.

Température : `notes-entretien` 0,1 ; `references-plan` 0,1 (`worker/llm.ts:131`) ; `traduction-intent` et `retouche-prompt` 0,1 (`worker/h3ir.ts:84,149`). **Tous les autres : défaut du serveur**, inconnu de Cadence et non tracé (le labo parle de « température 1,0 », **[LABO]**).

Modèle : `run.options.modele` > `LLM_MODELE_<SKILL>` > choix de l'interface (`parametres.llm_modele`) > `LLM_LOCAL_MODELE` > `gemma4-26b-A4B` (`config.ts:67-69`, `worker/llm.ts:128`).

### 1.4 Compilateur Open H3 IR (paquet `open-h3-ir==0.4.1`)

Appels propres, hors `lib/llm` **[CODE]** :

- `chat_template_kwargs.enable_thinking=false` quand `thinking` est faux (`backend.py:395-397`). Défaut `H3IR_LLM_THINKING=False` (`config.py:75`), non défini ; `effort:"standard"` (`lib/h3ir/brief.ts:208`) donne `thinking_prose=False` (`service.py:646`). Réflexion coupée sur tous les appels.
- `max_tokens` 6000 à 20000 selon l'étape (`prose.py:146,865,942,989,1143`), défaut 16000 ; température 0 à 0,8 ; seed transmise.
- `H3IR_GUIDED_DECODING=1` forcé (`lib/h3ir/compiler.ts`).

## 2. Relances et boucles : toutes bornées

| Niveau | Déclencheur | Borne | Preuve |
|---|---|---|---|
| Renvoi d'une skill | hors schéma, JSON invalide, `finish_reason=length`, contrôle sémantique | **1** (`maxRenvois`) | `execute.ts:101,140-170` |
| Retouche de prompt | `verifierRetouche` | 2 essais, chacun avec son renvoi de schéma : 4 appels au pire | `worker/h3ir.ts:83-110` |
| Compilation H3 IR (Cadence) | `degraded`, `invalid`, 502 | **3** seeds | `lib/h3ir/compiler.ts` `MAX_TENTATIVES` |
| … dans le paquet | règles de `validate.py` | 2 tours de correction | `compile.py:46,485` |
| … sous le paquet | troncature, HTTP, JSON | `chat` 2 relances (budget ×1,75 plafonné), `json_call` 2 | `backend.py:371-420,480-540` |
| Installateur | sous-tâches échouées ou bloquées | 1 relance par étape | `lib/agents/creation.ts` `decider` (`essais < 1`) |
| Rendu vidéo | échec | `tentatives_max` = 2 | `lib/params.ts:18`, `worker/index.ts:361-368` |
| Appel LLM / image échoué | | aucune relance auto | `worker/llm.ts:18-24`, `worker/resume.ts` |
| Inventaire en lot | groupes de scènes | chaîne finie (`options.suite`) | `worker/agents/postProcessing.ts:330-347` |
| Entretien | chaque message auteur | `notes-entretien` puis `conversation-agent` (2 appels, 1 à 3 renvois possibles) | `postProcessing.ts:141-148` |
| Itération | geste auteur | agent → (prompts → images) → recompilation → rendu, une fois | `lib/tasks/requests-pilot.ts` |
| Flux muet / durée | | 5 min de silence, 10 min au total ; H3 IR 20 min par essai ; serveur injoignable 5 min | `config.ts:10-14`, `compiler.ts` |

**Aucune boucle infinie ni cascade trouvée.** Les spécialités ne s'appellent pas entre elles : les enchaînements sont du code (`postProcessing`, pilotes). C01, O04 et O12 sont globalement tenus.

Point de vigilance : la compilation H3 IR empile trois niveaux de relance (3 × [2 tours + relances internes]) sans budget global en appels ni en jetons ; seul le délai de 20 min par essai borne (60 min au pire) **[CODE]**. Backlog : 92 % en un essai, 87 s en moyenne (non revérifié).

## 3. Contrôles après sortie

### 3.1 Structurels (sûrs)

- Schéma Ajv 2020 (`lib/llm/validation.ts`), troncature et flux coupé détectés (`execute.ts:73`, `compatibleOpenAI.ts:196-204`).
- Codes d'assets, nombres de références, durées, récit présent, liaison du premier plan, un seul temps fort (`checks.ts`, `screenplay-checks.ts`, `inventory.ts:205-271`, `iteration-clip.ts:139-226`).
- Post-traitement en transaction : rien d'écrit si la conversion échoue (`worker/llm.ts:154-162`). Bonne réalisation de C04.

### 3.2 Jugements déguisés en erreurs (peuvent rejeter une sortie correcte)

Tous renvoient au modèle **[CODE]** :

| Contrôle | Skills | Méthode |
|---|---|---|
| plan vide / immobile / gestes répétés / phrases partagées | `scenario-scene` | regex sur le français (`lib/agents/stillness.ts:60-198`) |
| mots d'immobilité | `notes-entretien`, `inventaire-assets` | regex (`sheet.ts:706-720`, `inventory.ts:298-309`) |
| personnage nommé absent des références | `inventaire-assets` | correspondance de noms (`inventory.ts:317+`) |
| vocabulaire de caméra, fin au repos, renvoi à un plan, plus de 8 corrections | `relecture-scenario` | regex (`review.ts:93-160`) |
| durée totale hors tolérance | `scenario-episode` | somme (`screenplay-checks.ts`) ; mesure exacte, mais correction = jugement |

**[LABO]** `labo/audits/checks-audit.md` (70 premières réponses, 38 renvois sur `scenario-scene`, jugement d'un seul lecteur, Claude) : 29 renvois sur 38 sans alerte juste ; « gestes répétés » juste 4 fois sur 29, et 19 des 23 réponses renvoyées pour lui ajoutent un geste dicté par le message, absent de la demande ; « plan vide » 0 sur 12 ; 8 renvois suppriment des plans ; 38 appels sur 102 et 29 % du temps ; les contrôles de structure ne se sont jamais déclenchés. C'est le défaut le plus net du périmètre : il viole R03 (« une idée différente n'est pas nécessairement meilleure »), C07 et le chantier 06 §7, **et modifie silencieusement le récit voulu par l'auteur**. Non mesuré pour la relecture, l'inventaire, les notes.

Le commentaire `checks.ts:22-26` (« only CONTRACT ERRORS trigger a resend ; warnings are read in the review ») ne correspond pas au code pour ces familles.

### 3.3 Défauts du mécanisme de renvoi **[CODE]**

1. Le message dit toujours « ne respecte pas le schéma de sortie… Renvoie le JSON complet corrigé » (`execute.ts:60-67`), même pour une remarque de style ; il n'autorise pas à maintenir la réponse.
2. Réponse valide renvoyée pour une remarque, puis seconde réponse invalide : `renvois >= maxRenvois` → `ErreurLlm`, **la première réponse valide est perdue** (`execute.ts:140-168`). Contraire au commentaire de `checks.ts` (« the output is kept »).
3. La seconde réponse n'est pas recontrôlée, même moins bonne (`renvois < maxRenvois` faux).
4. Si le renvoi a servi au schéma, le contrôle sémantique n'est jamais joué.
5. Sur succès, `erreursValidation = null` et seule la dernière `sortieBrute` est gardée (`execute.ts:152,190`) : un renvoi réussi est **inauditable** en production.
6. Sur troncature, le renvoi rejoue avec le même `max_tokens` et ajoute la réponse tronquée au contexte ; ce surcoût n'est pas dans le budget de contexte.

## 4. Contexte, troncatures, cache

- **Aucun résumé ni troncature de l'entrée par l'exécuteur.** Conversation d'entretien passée en entier (`brief-input.ts:29-31`). Le prompt système contient règles, guides, exemples et schéma compact (`skills.ts:129-145`).
- **Troncatures silencieuses côté préparation [CODE]** : paroles de l'auteur 3000 caractères par message, 6000 au total, les plus anciens abandonnés (`context.ts:225-242`) ; intention des plans voisins 400, dernier shot 450 (`context.ts:251,767-768,815`) ; descriptions de candidats 160 (`references-clip.ts:17`) ; « reste à définir » 12 (`postProcessing.ts:95`). La première est la plus sensible : sur un long entretien, les intentions fondatrices sortent du contexte du scénariste sans le dire (contraire à C03 « ne pas tronquer silencieusement les contraintes importantes »).
- **Budget** (`budget-context.ts`) : estimation 4 caractères/jeton (skill + JSON de l'entrée + sortie attendue en dur), pour décider d'envoyer en parallèle ; un appel seul passe toujours. `LLM_CONTEXTE_TOTAL=44000`, `LLM_PARALLELE=1` en local : le garde-fou n'a alors aucun effet. Les images de la planche d'`iteration-plan` sont construites après l'estimation (`worker/index.ts:402` estime `agent_runs.entree`, qui ne porte qu'un descripteur) : sous-estimation. Dépassement : erreur du serveur (comportement de llama.cpp, **[HYPOTHÈSE]** sur l'absence de context-shift).
- **Cache de prompt** : aucun paramètre envoyé ; on compte sur le cache automatique de llama-server. Le chargeur ordonne les guides de variante après les exemples pour préserver le préfixe (`skills.ts:10-15`). `timings.cache_n/prompt_n` enregistrés.
- Le modèle choisi, la réflexion, le budget et le nombre de slots vivent dans quatre endroits (env, `parametres`, constantes TS, profil llama-swap).

## 5. Traces : base de référence possible, mais incomplète

Présent (`db/schema.ts:530-559`, `traces.ts`) : skill, fournisseur, nom court du modèle, statut, projet, messages (sans images), empreinte SHA-256 et taille du prompt système, sortie brute finale, réflexion, JSON, erreurs (échec seulement), renvois, jetons, cache/prefill, durée.

Manque **[CODE]** :

| Manque | Conséquence |
|---|---|
| Corps effectif (`enable_thinking`, `max_tokens`, température, autres champs), variante | impossible de prouver dans quelles conditions une trace a été produite |
| Réglages serveur : quantification, `ctx-size`, slots, échantillonnage par défaut, MTP, version llama.cpp | non comparable entre machines (R&D 06 §6) |
| Commit / version des skills | l'empreinte détecte un changement mais ne permet pas de retrouver un texte non commité |
| `finish_reason`, débits (`promptMs`, `predictedMs`, `draftN` lus mais non stockés), temps jusqu'au premier jeton, temps de chargement du modèle | coûts de swap non mesurables depuis les traces |
| Première réponse et alertes d'un renvoi réussi | qualité des contrôles inauditable |
| Lien trace → tâche/plan/demande (seul `agent_runs.trace_id`, une seule trace) | une tâche H3 IR produit plusieurs traces, une seule liée |
| **Appels internes du compilateur H3 IR** | l'étape LLM la plus lourde (`JETONS_COMPILATEUR_H3IR`) n'a aucune trace |
| Durée de vie | traces supprimées avec le projet (`project-deletion.ts:100`) ; aucun lecteur dans l'application |

## 6. Confrontation à la R&D

### 6.1 Matrice de conformité

| Réf. | Preuve | Statut | Conséquence | Action proposée | Risque / validation |
|---|---|---|---|---|---|
| C01 collaboration indirecte | enchaînements dans `postProcessing`/pilotes | compatible | rien à refondre | conserver | — |
| C03 contexte riche, pas de troncature silencieuse | §4 | partiel | intentions perdues sur long entretien | signaler les coupes, journaliser la taille ; faire porter les paroles structurantes par la fiche | moyen ; comparer sur un entretien long réel |
| C04 production / intégration | transaction `worker/llm.ts:154` | compatible (mais `postProcessing.ts` 617 lignes mêle intégration et lancement d'appels) | lisibilité | séparer « appliquer » et « enchaîner » | faible ; tests existants |
| C06 difficultés proportionnées | erreurs typées, échecs explicites, « rien n'est écrit » | partiel | une contradiction ne remonte pas comme telle : le modèle n'a pas de canal « besoin / impossibilité » commun ; perte de réponse valide (§3.3-2) | canal facultatif dans les sorties là où c'est utile ; corriger §3.3 | faible |
| C07 trois validations | §3.2 | **incompatible** (qualitatif automatique, au même rang que le structurel) | récit altéré, 29 % de temps (**[LABO]**) | deux niveaux : bloquant (certain) / information à l'auteur | moyen : défauts vidéo d'origine pouvant revenir ; duels gratuits proposés par le labo avant retrait |
| R03 convergence bornée | §2 | partiel : borné oui, motivé et ciblé non | renvois injustifiés | message de renvoi honnête et ciblé | faible |
| O06 déterminisme d'abord | budget, liaisons, références, annonce « prêt » en code | compatible, avec excès : des heuristiques regex font un travail de jugement | faux positifs | déterminisme pour les faits, pas pour l'appréciation | — |
| O11 résolution autonome proportionnée | installateur : relance puis échec explicite, écrasements jamais confirmés seuls | compatible | — | conserver | — |
| O12 exécution bornée | §2 | compatible ; pas de budget global sur H3 IR | pire cas 60 min | budget par demande (appels, durée), mesuré d'abord | faible |
| 06 §6 configurations enregistrées | §5 | **incompatible** | aucune référence reproductible depuis la prod | ajouter une colonne jsonb « réglages effectifs » + empreinte + commit | faible (migration additive) ; préalable à toute mesure |
| 06 §6 réflexion comme variable | `CORPS_SANS_REFLEXION` global, réglable par env | partiel | réglable par skill, mais non tracé, et neutralisé côté serveur sur RunPod | remonter le réglage dans un tableau par skill versionné | faible |
| 06 §7 sortie correcte non rejetée sur préférence | §3.2 | **incompatible** | voir C07 | idem | — |

### 6.2 Conserver / adapter / scinder / remplacer / retirer

- **Conserver** : `executerSkill` et l'interface `FournisseurLlm` (petite, testée, injectable) ; chargeur de skills avec variantes ; schéma + grammaire ; pilotes purs `decider`/`deciderIteration` ; FIFO LLM sans relance auto ; post-traitement transactionnel ; `BudgetContexte`.
- **Adapter** : renvoi (message, conservation de la dernière réponse valide, trace des deux réponses) ; traces (réglages effectifs, finish_reason, débits, lien tâche) ; table unique des réglages par skill (modèle, réflexion, température, max_tokens, sortie attendue, contrôle), aujourd'hui dispersés entre `config.ts`, `budget-context.ts`, `worker/llm.ts:131`, `worker/h3ir.ts`, `checks.ts` ; troncatures signalées.
- **Scinder** : `checks.ts` en « bloquant » et « signalement » ; `postProcessing.ts` en intégration et enchaînement.
- **Remplacer** : rien dans ce périmètre ne justifie une réécriture ni un orchestrateur, une bibliothèque de workflow ou une base de « besoins » générique.
- **Retirer** : renvoi « gestes répétés » (après les quatre duels proposés) ; `sansReflexion` (mort) ; `essais`/commentaires obsolètes (`validation.ts` « all six » schémas, `skills.ts` budget-context « 15 000 »).

### 6.3 Contestations de la R&D

1. **« Commencer les essais avec thinking activé »** (06 §6) : la production est sans réflexion, sur des mesures (`config.ts:75-79`, traces 2026-10-26, gemma 2026-10-07) et le labo du 27/11 (T0 préféré deux fois, de peu, 30 s contre 217 s ; deux scènes d'un film, une génération par version). Repartir avec réflexion partout serait une régression de latence. Le défaut doit rester « sans », la réflexion se gagne skill par skill. Divergence à faire arbitrer par l'auteur.
2. **« Laisser le modèle adapter son effort »** : `reasoning_budget` n'est pas honoré par le serveur (`config.ts:78`, constat du dépôt) ; seul un interrupteur on/off existe en pratique.
3. **C06 / C02 « besoins, hypothèses, contradictions » dans chaque sortie** : sous grammaire JSON et petit modèle local, chaque champ facultatif coûte des jetons et de la dérive ; l'ajouter seulement là où un consommateur existe **[HYPOTHÈSE]**.
4. **C03 « un seul appel » et « contexte riche »** : l'entretien fait déjà deux appels par message par conception (notes classées en code, puis réplique). Ce découpage est un acquis à ne pas fusionner au nom de C03 sans banc.
5. **R03 « budget de révisions »** : déjà satisfait par une borne de 1 ; un mécanisme de budget/suivi générique serait disproportionné. Le problème réel n'est pas le nombre de révisions mais leur **motif**.
6. **O12** : la borne existante est en nombre d'essais et en temps ; des budgets en jetons/coût n'apportent rien en local.

### 6.4 Référence mesurable avant migration

Possible aujourd'hui : renvois, invalides, durées, jetons, cache par skill depuis `agent_traces` (si les projets n'ont pas été supprimés) ; rejeu via le labo, qui garde chaque réponse brute. À faire d'abord : ajouter les champs du §5, figer un `.env` + profil serveur de référence, décider si `labo/` (branche non fusionnée, jeux ignorés par git) devient la base officielle.

### 6.5 Hors périmètre, noté au passage

`worker/index.ts:386-389` annonce que ComfyUI et le LLM travaillent en même temps (VRAM partagée), avec exclusivité seulement pour l'upscale et la création : contradictoire avec « les modèles ne cohabitent pas » de la synthèse R&D.
