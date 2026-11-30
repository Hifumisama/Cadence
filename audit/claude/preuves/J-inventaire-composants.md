# J — Inventaire des composants pour une reconstruction du noyau

`main` @ `71fde4e`, lecture seule, 2026-11-29.

Hypothèse de travail : noyau créatif refait sur une branche dédiée, base et environnement isolés, Open H3 IR retiré, pas d'hybride durable.

Lignes comptées **hors tests**, par `wc -l`. Les tailles des composants mêlent TSX et CSS lorsque le dossier contient sa feuille de style.

**Catégories**
- **TQ** : réutilisé tel quel.
- **AD** : réutilisé adapté (le motif est gardé, le contrat change).
- **RE** : remplacé.
- **SU** : supprimé.

## 1. Totaux

| Catégorie | Code TS/TSX (hors CSS) | Interface (composants + pages) | Autres |
|---|---|---|---|
| **TQ** | ≈ 5 400 | ≈ 760 (ui, llm, layout, api) | CSS globale 5 372 ; workflows ≈ 2 200 ; deploy/gpu ≈ 700 ; scripts ≈ 420 |
| **AD** | ≈ 13 400 | ≈ 8 500 (assets, conception, montage, tâches, projets) | — |
| **RE** | ≈ 14 700 | ≈ 7 400 (clip, scénario, brief) | skills ≈ 2 800 lignes de SKILL.md + annexes ; `db/schema.ts` |
| **SU** | ≈ 1 100 | — | `VID_REF2VA.json` 765 ; venv et requirements d'Open H3 IR |

Lecture : environ **40 % du code TypeScript est à remplacer**, autant à adapter, et **15 % se garde tel quel**. Ce dernier bloc est l'infrastructure : moteurs, LLM, médias, file d'attente.

Tout ce qui touche au noyau créatif (connaissances, skills, contexte, intégration, chaîne de fabrication) change. La valeur réutilisable est technique.

## 2. Réutilisé tel quel (TQ)

| Chemin | Lignes | Raison | Couplage à surveiller |
|---|---|---|---|
| `worker/comfyui/` : `httpClient`, `types`, `stubClient`, `stubPng`, `output`, `limiter`, `wsDecoding`, `wsTracking`, `index`, `imageMapping`, `mappingThreeSteps` | ≈ 1 075 | client ComfyUI derrière une interface, stub sans GPU, suivi WebSocket, injection testée dans les graphes | `mapping.ts` importe `lib/clips/clip-checks` (constantes) ; les dossiers de latents et les préfixes de sortie sont nommés par id de plan |
| `lib/llm/` : `compatibleOpenAI`, `config`, `skills` (chargeur à variantes), `types`, `validation`, `variants`, `stream-partial`, `budget-context`, `traces`, `model-chosen` | ≈ 950 | exécution LLM générique, schéma strict, flux, traces | `traces.ts` et `model-chosen.ts` écrivent dans `agent_traces` ; table à reprendre telle quelle |
| `worker/` : `availability`, `cancellation`, `gpu`, `gpu-lock`, `llamaSwap`, `log`, `waiting`, `scheduler` | ≈ 480 | sondes, verrou, libération mémoire, journal, choix entre tâches (règles pures) | `availability` lit et écrit `parametres` |
| `worker/montage-export.ts` | 93 | ffmpeg sur un instantané de segments | table `montage_exports` |
| `lib/media.ts`, `thumbnails*.ts`, `relative-time`, `validation/args`, `testing/test-db`, `params` | ≈ 430 | chemins de médias, vignettes, validation, base de test jetable | `params` contient un réglage mort (`duree_plafond_secondes`) |
| `lib/styles/` + `db/seed-styles.ts` | ≈ 760 | bibliothèque de styles et aperçus | table `styles` |
| `lib/renders/` : `contact-sheet`, `image-grid`, `gpu`, `gpu-verification`, `unreachable-servers*`, `video-steps` | ≈ 320 | planche contact, grille d'images, vérification GPU | — |
| `lib/clips/diff-words.ts`, `lib/agents/similar-codes.ts` | 100 | utilitaires purs | — |
| `db/index.ts`, `db/migrate.ts` | 31 | connexion, migrateur | journal de migrations à recommencer (§6) |
| `app/api/media`, `app/api/llm/statut`, `app/layout.tsx`, `app/page.tsx`, `app/llm` | ≈ 270 | service des médias, état du LLM, liste des projets | `layout.tsx` mentionne encore « Les Yeux de Rubis » |
| `components/ui/`, `components/llm/` | ≈ 490 | icônes, barre du haut, badges | `TopbarTabs` : les onglets changeront de contenu |
| `app/globals.css` | 5 372 | identité visuelle (anthracite, écarlate et or) | classes croisées entre écrans |
| `workflows/image-refs/*`, `VID_Generation(_suite)`, `VID_UPSCALE`, `VID_Finition(_suite)` | ≈ 2 200 | graphes moteur | les variantes `_suite` sont notées « non testées en réel » |
| `deploy/gpu/` (sauf nœuds REF2VA et Open H3 IR), `scripts/{gpu-verifier,llm-try,llm-task,styles-apercus,docker}` | ≈ 1 100 | infrastructure | `worker-entrypoint.sh` migre au démarrage |

## 3. Réutilisé adapté (AD)

| Chemin | Lignes | Motif gardé | Ce qui change |
|---|---|---|---|
| `lib/tasks/` : `requests`, `requests-task`, `requests-shared`, `requests-pilot`, `tasks`, `queries-tasks`, `cancellation*` | ≈ 1 530 | **demande à étapes** stockée en base, une ligne du clic au résultat, annulation | Les étapes deviennent un plan d'opérations calculé depuis un **objectif** (film, séquence, scène, plan, clip, ressource), au lieu de quatre listes écrites en dur. Imports à couper : `agents/types`, `clips/clip-sheet`, `agents/batches`, `agents/creation` |
| `worker/index.ts` | 564 | boucle des voies, tâche vidéo en trois étapes, rejeu borné, annulation | Lit et écrit `plans` et `jobs` en direct et assemble le prompt depuis `plan_prompt_sections` (`construireSubmissionInput`). À scinder : boucle (garde) et tâche « clip » (nouvelles tables, instructions moteur fournies par l'adaptateur). **Plus gros couplage technique** |
| `worker/images.ts`, `llm.ts`, `resume.ts`, `progress.ts`, `purge.ts`, `continuity.ts` | ≈ 800 | file image avec candidats, file LLM, reprise, progression, purge, raccord | Changement de tables. `llm.ts` dépend de `agents/references-clip` et `worker/agents/preparation` (à retirer) |
| `lib/llm/execute.ts` | 207 | exécution de skill, renvoi borné | Classes de contrôle (bloquant / signalement), première réponse conservée |
| Propositions : `proposal-db`, `review`, `checking`, `changes`, `scope`, `runs`, `batches(-pure)`, `service-proposals`, `service-retry`, `service-shared`, `appliers/common`, `appliers/index`, `agents-display`, `ranks`, `queries-agents` | ≈ 2 100 | **sortie → proposition → revue → application**, verrou de portée, lots | Garde de relecture à l'application ; cibles = nouvelles connaissances ; appliers spécifiques réécrits (voir RE) |
| Entretien : `sheet`, `sheet-db`, `sheet-display`, `chat-change`, `chat-questions`, `chat-sequence`, `chat-synopsis`, `chat-trace`, `choice`, `palette`, `hook`, `service-conversation`, `sequence-display` | ≈ 1 900 | conversation, fiche avec provenance **vérifiée par citation**, cartes | Sortie vers cadre, vision et monde avec provenance complète, `delegue` compris, à la place du brief monolithique |
| `lib/projects/design*.ts`, `project-deletion.ts` | ≈ 660 | le formulaire = le cadre | Écrit la connaissance « cadre » ; la suppression suit les nouveaux dossiers de médias |
| `lib/assets/*` (17 fichiers) | ≈ 990 | candidats, adoption explicite, sources d'édition, lots, codes d'assets | Un asset devient la **référence visuelle d'une identité** (personnage, lieu, objet, état). Le prompt n'est qu'une instruction moteur dérivée. Adoption automatique conditionnelle |
| `lib/posters/*`, `lib/agents/{poster,poster-clap,asset-attempt}.ts` | ≈ 690 | affiche depuis les identités retenues | Sources = identités validées |
| `lib/montage/*` | ≈ 575 | **deux ordres**, entrées 0..n par clip, rognage non destructif | Les entrées pointent vers un clip et sa prise retenue (nouvelle table) ; défaut de rendu corrigé |
| `lib/clips/` : `chains`, `clip-checks`, `clip-continuity`, `clip-link`, `clip-order`, `prompt`, `references`, `clip-sheet`, `clip-references` | ≈ 840 | chaîne de raccords, contrôles de durée et d'emplacements, états d'essai | Les constantes vont au module de capacités ; l'assemblage du prompt va à l'adaptateur moteur ; les chaînes `suite` relèvent du plan de fabrication |
| `app/` : assets, montage, demandes, tâches, agents, nouveau, affiches, projets ; pages assets, affiche, montage, démarrage | ≈ 2 500 | gestes de l'auteur, Server Actions | Nouvelles cibles |
| `components/assets`, `design`, `conception`, `montage`, `tasks`, `projects`, `images`, `posters`, `agents` | ≈ 8 500 | **récupérables visuellement** (§7) | Données et actions à rebrancher |
| Skills `conversation-agent`, `notes-entretien`, `accroche-scenariste`, `retouche-prompt` | ≈ 450 lignes de SKILL.md | entretien, accroche, retouche minimale | Sorties vers les nouvelles connaissances ; `retouche-prompt` devient une méthode de l'adaptateur moteur |

## 4. Remplacé (RE)

| Chemin | Lignes | Remplacé par |
|---|---|---|
| `db/schema.ts` (tables noyau : `projects`, `episodes`, `scenes`, `plans`, `plan_prompt_sections`, `plan_prompt_versions`, `plan_refs`, `assets`, `jobs`, `briefs`, `conceptions`, `creations_projet`) | 795 au total | Nouveau schéma par domaine : cadre/vision, entités et états, récit, identités et références, réalisation (vision, plans cinéma), fabrication (clips, instructions, prises, sélection), montage, observations. **Repris presque tels quels** : `agent_traces`, `agent_runs`, `styles`, `parametres`, `montage_exports`, `asset_generations(_sources)`, `demandes`, `propositions(_changements)` |
| `lib/agents/context.ts` | 845 | constructeurs de dossiers par mission (priorités, coupes déclarées) |
| `lib/agents/{brief,brief-db,brief-input}.ts` + `brief-schema.json` | ≈ 840 | connaissances cadre, vision et monde, avec autorité et provenance par élément |
| `lib/agents/{conversion,skeleton,sheets,view-operations/*}` | ≈ 1 240 | conversion des sorties de chaque mission vers les nouvelles connaissances |
| `lib/agents/appliers/{clip,sheet,asset,brief,structure}.ts` | ≈ 830 | intégrateurs par domaine, avec garde de relecture |
| `lib/agents/{treatment,screenplay-checks,stillness}.ts`, `lib/llm/checks.ts` | ≈ 510 | dramaturgie et contrôles reclassés (certains bloquants, d'autres signalements) |
| `lib/agents/{inventory,inventory-db,registry,references-clip}.ts` | ≈ 920 | monde (entités consolidées, lien stocké), identités, choix des références par la fabrication |
| `lib/agents/{iteration-clip,iteration-notes}.ts`, `lib/clips/{iteration-application,iteration-text}.ts` | ≈ 450 | itération par niveau (clip, plan, scène), autorité bornée |
| `lib/agents/{creation,creation-db,creation-task,creation-view}.ts`, `worker/creation.ts`, `lib/projects/phase.ts` | ≈ 730 | orchestration par objectifs |
| `lib/agents/service-{clips,episodes,assets,dispatch}.ts`, `types.ts` | ≈ 1 370 | services par domaine ; `types.ts` (508, centre de gravité de 64 modules) découpé |
| `worker/agents/{postProcessing,preparation}.ts` | ≈ 710 | intégration commune (43 imports aujourd'hui) |
| `lib/h3ir/{preparation*,references-clip*,references-write,brief,brief-clip,retouch,music,dialogue-language}.ts` | ≈ 1 370 | **planificateur de fabrication** et **adaptateur MiniMax H3 maison**. Techniques à reprendre : choix des références par le code avec repli LLM, rôles par type d'asset, musique imposée par le code, séparation des répliques |
| `lib/clips/{intent,intent-reading,screenplay-view,queries-*,stale-*,additions-in-progress}.ts` | ≈ 710 | lecture des répliques et des états depuis le récit structuré ; péremption par références |
| `lib/tasks/requests-{sheets,iteration,additions}.ts` | ≈ 740 | types d'objectifs |
| `lib/queries.ts`, `lib/renders/{job-retry,renders}.ts` | ≈ 500 | requêtes par domaine ; prises et sélection |
| `app/plans/actions.ts`, `app/scenario/actions.ts`, `app/creation/actions.ts`, pages scénario, tournage, brief, création | ≈ 1 190 | actions par domaine |
| `components/clip`, `screenplay`, `scenario` (CSS), `brief`, `plan` | ≈ 7 400 | écrans récit, réalisation et fabrication (§7 pour ce qui se récupère) |
| Skills `scenario-scene`, `scenario-episode`, `traitement-episode`, `relecture-scenario`, `inventaire-assets`, `references-plan`, `prompt-asset`, `iteration-plan` | ≈ 2 300 lignes de SKILL.md + guides et schémas | missions R&D 02 : dramaturgie, écriture, évaluation, correction ciblée, consolidation du monde, conception d'identité, réalisation, traduction moteur. Règles nées des défauts du moteur à **déplacer vers l'adaptateur**, pas à perdre |

## 5. Supprimé (SU)

| Chemin | Lignes | Raison |
|---|---|---|
| `lib/h3ir/{compiler,conversion,engine,engine-db,engine-language,settings,result}.ts`, `worker/h3ir.ts`, `scripts/h3ir/*`, `requirements-h3ir.txt`, `.venv-h3ir/` | ≈ 800 | retrait d'Open H3 IR |
| Skill `traduction-intent` | ≈ 50 + schéma | n'existe que parce qu'Open H3 IR ne repère que des mots anglais |
| `workflows/video-generation/VID_REF2VA.json`, les parties mortes de `worker/comfyui/mapping.ts` (`injecterValeurs`, `cablerSortie`) et les nœuds associés dans `deploy/gpu` | 765 + ≈ 140 | n'est plus soumis |
| `lib/agents/page-agent.ts`, `lib/renders/resolution-video.ts`, `lib/agents/fixtures/plan-h3/*` | ≈ 160 | code mort ou périmé |
| Colonnes `scenes.genre`, `plans.creativite` (temps fort : à reprendre comme intention de réalisation), `plan_refs.retention`, `duree_montage_secondes`, `megapixels` hérités | — | sans équivalent dans le nouveau schéma, ou remplacées |

## 6. Couplages qui bloquent une réutilisation telle quelle

1. **`worker/index.ts`** lit `plans`, `jobs`, `plan_prompt_sections` et la continuité, et assemble lui-même le prompt H3. La boucle et la soumission se réutilisent, pas la tâche.
2. **Identifiants de plan dans les chemins** : `media/plans/<id>/`, préfixes ComfyUI `cadence_p<id>_r<n>` (`worker/index.ts:226`), latents `h3_latents/<dossier>` (`mappingThreeSteps.ts:55-61`), route `/montage/[uuid]`.
3. **`lib/agents/types.ts`**, importé par 64 modules, mêle les types de propositions et ceux du noyau. Il faut le scinder avant de réutiliser la mécanique de propositions.
4. **`lib/llm/checks.ts`** importe huit modules d'agents. Il est remplacé ; le reste de `lib/llm` est indépendant.
5. **Open H3 IR** est importé par 32 fichiers hors de `lib/h3ir` : actions, composants clip et scénario, appliers, `context.ts`, `lib/tasks/requests*`, `design.ts`, `postProcessing`. Son retrait touche donc tout le noyau, ce qui est cohérent avec une reconstruction et ruineux dans une consolidation.
6. `mapping.ts` → `lib/clips/clip-checks` : constantes à déplacer dans le module de capacités.
7. `lib/assets/generation-adoption.ts` → `lib/agents/poster-clap` : dépendance de l'affiche à couper.

## 7. Ce qu'implique une base isolée

- **Schéma neuf** : un nouveau dossier de migrations qui repart de 0000, sans les 90 migrations historiques. Fixer dès le départ la règle de datation et le test « base migrée = schéma ». C'est aussi l'occasion de retrouver `db:generate` avec des instantanés propres.
- **Semis** : `db/seed-styles.ts` réutilisable tel quel.
- **Médias** : un `MEDIA_ROOT` distinct. Obligatoire, car les chemins dépendent des identifiants internes et les deux bases en auraient de communs.
- **GPU partagé** : la même machine ComfyUI et llama-swap servirait les deux workers. Les noms de sortie (`cadence_p<id>`) et les dossiers de latents **entreraient en collision** entre les deux bases : il faut un préfixe d'environnement.
  - Les files restent séparées par base, mais ComfyUI n'a qu'une seule file : les deux versions s'attendraient l'une l'autre sans le savoir.
  - Le plus simple est de ne pas faire tourner les deux workers en même temps.
- **Un seul worker par base** : chaque environnement a son worker (`worker/resume.ts` considère tout « en cours » comme orphelin).
- **Projets existants** : la bascule finale demande soit un import (nouveau → ancien impossible ; ancien → nouveau par script), soit « nouveaux projets seulement » et une version actuelle gardée en lecture. À décider.
- **Prod** : la branche ne publie rien. Les images ne se construisent que sur `main`, donc rien à faire tant que la branche n'est pas fusionnée.

## 8. Interface récupérable visuellement (logique à rebrancher)

| Composant | Lignes | Réutilisation |
|---|---|---|
| Formulaire `/nouveau` : `StartupAssistant`, `DesignAssistant`, `DesignRibbon`, `Stopwatch`, `LanguageBoard`, `MusicStage`, `SceneStyle`, `Slider`, `Scenes`, `ProgressScene`, `ClapScene` + `conception.css`, `demarrage.css` | ≈ 2 300 | presque tel quel : le cadre ne change pas |
| Cartes de l'entretien : `ChatChange`, `ChatQuestions`, `ChatSequence`, `ChatSynopsis`, `FilmSynopsis`, `FilmSequence`, `ScreenplayScene` | ≈ 830 | visuel gardé, données vers vision et récit |
| Montage : `Montage`, `TableMontage`, `Inspector`, `Manual`, `usePlayback` | ≈ 1 480 | presque tel quel (deux ordres, rognage) |
| Assets : `AssetWorkshop`, `AssetSheet`, `AssetsRegistry`, `AssetCard`, `AttachedImages`, `MediaZoom`, `AddAssetForm`, `UploadFileForm` | ≈ 3 000 + CSS | atelier d'identité ; candidats et adoption gardés |
| Tâches : `TasksIndicator`, `TasksProvider` | ≈ 700 | panneau unique des demandes |
| Fabrication : `AttemptsBoard`, `RendersComparison`, `RendersTracking`, `DurationCursor`, `ClipsFilmstrip`, `PromptBlock` (vue technique), `AssetPickerModal` | ≈ 1 100 | prises, comparaison, niveau technique de la transparence |
| Récit : `ReadingView`, `DragDrop`, `AddScene`, `EditSceneButton` | ≈ 900 | vue Lecture et réordonnancement, à rebrancher sur le récit et les plans cinéma |
| Projets, affiches, `Topbar` | ≈ 800 | tel quel ou presque |

**À refaire** : `ScreenplayView` (773), `ClipIntention` (508), `ClipDraft`, `ClipScreenplayPanel`, `GenerateSheet`, `ReferencesCheckboxes` et `BriefFolder`. Leur logique, plan = clip = fiche H3, est précisément celle qui disparaît.
