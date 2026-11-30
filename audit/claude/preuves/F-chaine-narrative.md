# F — Chaîne narrative → plan → clip → montage

Audit en lecture seule, `main` @ `71fde4e`, 2026-11-29. Aucun GPU ni LLM lancé.
Étiquettes : **[CODE]** lu dans le dépôt · **[TESTÉ]** exécuté ou mesuré dans une trace du dépôt · **[HYPOTHÈSE]** non démontré.
[TESTÉ] de base : `typecheck` OK, `npm test` 855 réussis / 0 échec / 9 ignorés (exécuté pendant cette session). Les mesures de qualité citées viennent de `essais/` (dossier local, traces non rejouées).

## 1. La chaîne réelle, étape par étape

| # | Étape | Entre | Sort / stocké | Perdu ou reconstruit |
|---|---|---|---|---|
| 1 | Entretien (`conversation-agent`, `notes-entretien`, `lib/agents/sheet.ts`) | messages, formulaire | `agent_conversations.fiche`, puis `briefs.contenu` (JSON) | Les statuts `fourni/deduit/delegue/incertain` existent par section (`brief.ts:statutDeSection`) ; « a_valider » est rabattu sur « deduit ». |
| 2 | Traitement (`traitement-episode`, seulement > 90 s : `treatment.ts:SEUIL_TRAITEMENT_SECONDES`) | brief, paroles de l'auteur, registre | `scenes.titre/fonction/ambiance` + `scenes.traitement` (intention, etatEntree, etatSortie, durée, moments) | Les `inventions` deviennent des avertissements de proposition (`conversion.ts:depuisTraitement`), pas une provenance attachée aux connaissances. Sous 90 s : **aucun traitement, aucun état d'entrée/sortie**. |
| 3 | Scénario (`scenario-episode` ou `scenario-scene`) | brief extrait, registre, paroles, traitement, voisines | `plans.titre/description/liaison/dureeGenerationSecondes/creativite` | Tout tient dans **une prose** : actions, géographie, états, répliques `NOM : « … »`, « Consigne de l'auteur : … ». « Pourquoi ce plan » noyé dans le texte. Durées réajustées par le code (`ajusterDureesScene`). |
| 4 | Inventaire / références (`inventaire-assets`, `lib/h3ir/references-clip.ts`, `references-plan`) | descriptions, registre | `assets`, `plan_refs` (slot = `<Picture N>`) | Le code **relit la prose** pour retrouver personnages, objets, décor (correspondance de mots). Connaissance reconstruite, non transmise. |
| 5 | Brief Open H3 IR (`brief.ts`, `brief-clip.ts`) | description, `scenes.ambiance`, images de référence + leur description, répliques, durée, seed, temps fort | `BriefIn` : `intent, assets, seconds, megapixels, dialogue, shots, creativity, effort, seed` (`brief.ts:42-53`) | **Non transmis** : clause de style, brief (arc, genre, ton), titre/fonction/traitement de la scène, plan précédent, `liaison`, identité vocale. `grep clauseStyle\|liaison\|precedent` dans le chemin de compilation : 0 occurrence. |
| 6 | Traduction (`traduction-intent`) puis compilation (`worker/h3ir.ts`, `scripts/h3ir/compiler.py`) | intent FR | 6 sections H3 | Le découpage en shots, la caméra, le cadrage, la lumière, le paysage sonore sont **décidés ici**, plan par plan, par le paquet. Le résultat structuré du compilateur (plan de shots) n'est pas conservé : seules les sections texte et le manifeste (`reduireEnveloppe`). |
| 7 | Écriture de la fiche (`appliers/sheet.ts:ecrireFiche`) | sections, refs | `plan_prompt_sections`, `plan_prompt_versions`, `plan_refs`, `plans.ficheDescription` | La musique compilée est **remplacée** par celle du brief (`sheet.ts:111-116`, `music.ts:sectionMusique`) : seule connaissance globale réinjectée. |
| 8 | Rendu (`worker/index.ts:construireSubmissionInput`) | sections assemblées (`prompt.ts:assemblerPrompt`), refs, seed, durée, fps, 0,4 MP | `jobs` (promptUtilise, dureeUtilisee, seedUtilisee, descriptionUtilisee, raccordJobId, continuite, latentDossier) | Bonne trace du « produit ». La durée réelle du fichier n'est pas mesurée ni stockée. |
| 9 | Continuité (`continuity.ts`, `queries-continuity.ts`, `chains.ts`) | liaison `suite`, rendu retenu du précédent | latent (Motion Context) ou dernière image + 2 lignes ajoutées au prompt soumis (`clip-continuity.ts:sectionsAvecRaccord`) | La fiche a été écrite **sans savoir** qu'elle continuait un autre plan ; le raccord est posé après coup. Le précédent est le précédent dans l'ordre du scénario. |
| 10 | Montage (`lib/montage`, `montage_entrees`) | rendus | entrées (plan, rendu choisi, rognage), export ffmpeg | Aucune information de réalisation : ordre, choix du rendu, rognage. Durée affichée = nominale (`queries-montage.ts`, `dureeUtilisee`). |

### Constats structurants

1. **[CODE] La clause de style n'atteint jamais le compilateur.** `brief-schema.json` (champ `style.clause`) annonce qu'elle est « added as is at the start of every video description » ; le code ne le fait nulle part. `prompt.ts:20-23` dit l'avoir écartée au rendu faute d'effet mesurable, en supposant que la fiche porte déjà le style. Ses seuls consommateurs sont les images (assets, affiches) et le contexte d'agents. **[TESTÉ]** `essais/audit-fiches-2026-11-24/README.md` : ligne de style réécrite à chaque plan (~9 fiches sur 21 contraires au brief ; 117 premières lignes distinctes sur 120). Le lien de cause à effet est très probable mais **[HYPOTHÈSE]** tant qu'aucun banc n'a comparé avec style figé.
2. **[CODE] Le compilateur ignore la continuité.** Ni plan précédent ni `liaison` dans `EntreeBrief` (`brief.ts:72-81`). **[TESTÉ]** même audit : 2 raccords `suite` non tenus sur 21 ; cartographie 259 (F3, F4) : fin en pose finale avant un `suite`, arc caméra « pour établir » sur un plan `suite`.
3. **[CODE] Il n'existe aucune vision globale de réalisation.** Aucun champ, aucun skill, aucun service. Ce qui en tient lieu : `style.clause` (images seulement), `scenes.ambiance` (transmise à la compilation), `brief.musique` (recopiée), « Consigne de l'auteur » (dans la prose d'un plan), le booléen temps fort. La mise en scène est décidée fiche par fiche par un compilateur qui ne voit qu'un plan. P16 / R&D §9 : **incompatible**.
4. **[CODE] La distribution de l'information (P08) n'a aucune représentation** : rien dans le schéma du brief ni dans le traitement sur ce que le spectateur ou un personnage sait.
5. **[CODE] Les états diégétiques (P10) n'existent qu'à l'échelle de la scène** (`traitement.etatEntree/etatSortie`, films > 90 s), et ne sont pas mis à jour quand on édite les plans. Entre plans : seul le dernier temps de la prose (la ligne « État en fin de plan » a été retirée le 2026-11-08, `intent.ts:10-12`).
6. **[CODE] Son.** Répliques : dans `plans.description` (regex `LIGNE_REPLIQUE`, dupliquée dans `h3ir/brief.ts:94` et `clips/intent.ts:519`), puis `<d>` dans la fiche ; plus d'entité (migration 0062). Ambiances et bruitages : inventés par le compilateur (`overall_soundscape`). Musique : une chaîne au brief + intention de conception. **Voix : aucun chemin vers la vidéo** — le brief Open H3 IR filtre les références audio (`brief.ts:148`), le worker n'envoie que `picture` et `video` (`index.ts:130-135`) ; la voix du brief ne sert qu'à détecter la voix off par regex (`conversion.ts:codesEnVoixOff`).
7. **[CODE] Sources de vérité.** `plans.description` est l'intention, `plan_prompt_sections` le prompt moteur éditable à la main et par « retouche ». Deux représentations modifiables séparément ; l'écart est détecté (`intentionChangee`, `stale-clips.ts`), jamais résolu automatiquement : bon comportement. En revanche une modification du style, de l'ambiance de scène, de la description d'un asset ou de la voix ne marque rien périmé tant que la fiche n'est pas recompilée (périmé = date du fichier d'asset, prompt, durée, description, raccord).
8. **[CODE] Prévu / produit** : bien distingués au niveau fabrication (`jobs`, `rendu_retenu_id`, deux ordres scénario/montage). `duree_montage_secondes` est en revanche forcée égale à la durée de génération (`sheet.ts` fin d'`ecrireFiche`, `app/plans/actions.ts:384`) : colonne sans sens propre.

## 2. « Plan » = « clip » = « unité de scénario » ?

**[CODE] Oui : une seule ligne `plans`** porte l'unité narrative (titre, description, scène, ordre), l'intention de réalisation (consigne, temps fort, liaison), la fabrication (durée 4-10 s, fps, mégapixels, seed, statut, rendu retenu) et sert d'ancre au prompt H3, aux références, aux tâches et au montage. Le commentaire `schema.ts:119-141` l'assume (« LA table pivot »).

La correspondance n'est pourtant pas strictement 1:1 en pratique :
- **plusieurs plans cinéma dans un clip** : les `[Shot N]` de `detailed_description` (non persistés comme objets) ;
- **un plan continu sur plusieurs clips** : une chaîne de liaisons `suite` (`chains.ts`), règle explicite du skill (`scenario-scene`, « suite is the exception… runs past the 10-second limit »).

La R&D (R07/O08) est donc **implicitement à moitié là**, sans identité pour le « plan cinématographique ».

### Coût d'une séparation en base

**[CODE]** Inventaire (`planId|planUuid|plans.id|plans.uuid`, hors tests, `app components lib worker`) : **626 lignes dans 75 fichiers** — `lib/agents` 145, `app/plans` 81, `lib/clips` 74, `lib/tasks` 54, `components/clip` 49, `lib/h3ir` 43, `lib/montage` 33, `components/screenplay` 25. Plus 113 requêtes `from/join/update(plans)`.
Ancres structurelles : 5 FK en cascade (`plan_prompt_sections`, `plan_prompt_versions`, `plan_refs`, `jobs`, `montage_entrees`), des cibles sans FK (`demandes.cible_id`, `agent_conversations.cible_id`, `proposition_changements.cible_ref` = uuid), les dossiers `media/plans/<id>/`, les dossiers de latents nommés par plan, les préfixes ComfyUI `cadence_p<id>_r<n>`, la route `/montage/[uuid]`.

## 3. Couplage au moteur

| Lieu | Couplage **[CODE]** | Gravité |
|---|---|---|
| Skills `scenario-scene` / `scenario-episode` | « A plan is **one video generation call** of 4 to 10 seconds », 6 images max, « suite » défini par les dernières images et le son du rendu, fin de plan « en plein geste » pour le modèle, au plus 3 locuteurs | **Fort** : le récit est écrit au format du moteur (P07, O07) |
| `clip-checks.ts:64-67`, `treatment.ts`, `brief-schema` | 4-10 s gravés dans la durée des plans | Moyen : constantes centralisées, faciles à déplacer |
| `brief.ts:ROLE_PAR_TYPE`, `MAX_REFS_VISUELLES`, `traduction-intent` | adaptateur | Normal : c'est sa place |
| `plan_prompt_sections` (6 sections H3), `<Subject N>`, `<Picture N>`, `<d>` | stockés comme donnée principale du plan, édités par l'interface et par `retouche-prompt`, relus par `context.ts:dernierShotLisible` (le **prompt H3 du plan voisin est relu** par l'agent d'itération) | Moyen : instruction de fabrication lue comme connaissance |
| `inventaire-assets` règles 2, 8, 11, 13 | choix de registre dictés par le comportement du modèle vidéo | Faible à moyen |

Les identités (`assets.description`) et le brief restent eux indépendants du moteur, avec `prompt_generation` séparé : **bonne base pour R06**.

## 4. Exemple réel

Cartographie du projet 259 (`essais/cartographie-259/problemes.md`) **[TESTÉ, trace]** : S1 (≈ 50 s sur 100 immobiles, écrit par le scénario) → F4 (le compilateur, sans contexte, compense par un arc caméra sur un corps figé, puis 6 s de gros plan immobile). T2 (« elle n'enveloppe pas » rattaché à la mauvaise scène) → scène contradictoire transmise telle quelle. L'audit des 22 fiches conclut : actions et répliques fiables (21/21, 4/4), défauts venant surtout **d'entrées contradictoires que le compilateur arbitre en silence** et du style non figé. Cela soutient C04/C06 (signaler les contradictions avant fabrication) davantage qu'une refonte des agents.

Les fixtures `lib/agents/fixtures/plan-h3/` datent de l'ancien skill retiré : à ne pas prendre comme référence.

## 5. Évolutions proposées

### A. La plus petite (recommandée)

Aucune séparation de table. Ordre par rapport bénéfice/risque :

1. **Contexte de compilation complet** (code seul, pas de migration) : passer au brief Open H3 IR le style (clause ou ligne figée par le code, comme la musique), et pour un plan `suite` la fin du plan précédent. Banc avant/après obligatoire (GPU) : le précédent essai de style injecté **au rendu** était sans effet, ce n'est pas le même point d'injection. Coût faible.
2. **Contrôle de contradiction avant compilation**, déterministe là où possible (moment de la journée ambiance ↔ référence de décor, référence manquante d'un locuteur), en avertissement non bloquant. Coût faible à moyen.
3. **Vision de réalisation en texte** : un champ film (dans `briefs.contenu`) et un champ `scenes.realisation`, nullables, produits une fois avec vue d'ensemble, lus par le compilateur et l'itération. Une migration additive, un skill (ou une sortie de plus du traitement — à étendre aux films ≤ 90 s). Coût moyen ; **valeur à prouver** : l'ADR 0001 a montré que le « style de mise en scène » ajouté au compilateur perdait 4/4. Banc à l'aveugle obligatoire avant tout.
4. **Nommer sans créer** : décider que `plans` = **unité de tournage (clip)** ; le « plan continu » = une chaîne `suite` ; les plans cinéma = les shots. Vue de relecture « shots » dérivée de la fiche (déjà évoquée au BACKLOG), lecture seule. Coût faible (vocabulaire, une vue).
5. Séparer les règles moteur du skill de scénario dans un bloc de « capacités » injecté par le code (durées, nombre d'images, sens de `suite`). Coût faible en code, **banc** requis (toute réécriture de ce skill est sensible).

Compatibilité : additif, projets existants intacts. Retour arrière : retirer le champ / le drapeau d'injection.

### B. Plus ambitieuse

Nouvelle table d'intention (`plans_realisation` : scène, ordre, intention, durée voulue, consignes) **au-dessus** de `plans`, qui devient le clip. Relation : un plan de réalisation → 1..n clips (clé nullable `plans.plan_realisation_id` + rang) ; le cas « un clip, plusieurs plans » reste dans les shots. Migration de données triviale (1:1), FK existantes inchangées.
Coût réel : pas le schéma, mais l'interface et les agents (scénario, itération, vue Lecture, ordre, montage, péremption) qui devraient choisir lequel des deux niveaux ils manipulent — une bonne partie des 626 lignes à relire. **Ordre de grandeur relatif : A = 1 ; B ≈ 4 à 6** ([HYPOTHÈSE], estimation de lecture, non mesurée).
Variante écartée : relation N-N plan ↔ clip (≈ 8+ fois A), sans besoin démontré.
**Déclencheur pour passer à B** : un cas réel où l'auteur doit diriger un plan continu > 10 s comme un seul objet, ou plusieurs shots d'un clip indépendamment.

## 6. Matrice de conformité

| Réf. | Statut | Preuve | Action | Risque / validation |
|---|---|---|---|---|
| P07 scénario au service du cinéma, sans fixer l'exécution | **Partiel** | prose d'actions visibles, interdit caméra/lumière ; mais règles moteur et mouvement imposées | sortir les capacités moteur du skill | qualité du scénario : banc |
| P08 information au spectateur | **Incompatible** (absent) | aucun champ ni règle de skill | champ libre au traitement, seulement si un récit à révélation l'exige | tester sur le cas « révélation » du corpus |
| P10 états diégétiques | **Partiel** | `traitement.etatEntree/Sortie`, rien sous 90 s, non tenus à jour | fournir l'état d'entrée au compilateur ; pas de nouveau stockage | dérive après édition |
| P16 vision globale avant découpage | **Incompatible** | compilation plan par plan sans contexte | A.3 | ADR 0001 : banc d'abord |
| P17 son pensé avec l'image | **Partiel** | répliques et musique tenues ; paysage sonore inventé par plan, voix sans chemin | décider le sort de la voix ; ambiance sonore par scène | GPU |
| P18 montage prévu / effectif | **Compatible** (effectif) / Partiel (prévu) | `montage_entrees`, deux ordres, rognage | supprimer ou redéfinir `duree_montage_secondes` | migration plus tard |
| R07 / O08 plan ≠ clip | **Partiel implicite** | `plans` unique ; shots et chaînes `suite` | A.4 ; B sur preuve | — |
| R08 montage intentionnel | **Compatible** | montage non destructif | conserver | — |
| O07 quatre niveaux | **Partiel** | exécution bien isolée (`jobs`, adaptateur `lib/h3ir`) ; intention et instruction H3 mêlées dans `plans` et les skills | A.5 | — |
| C10 sources identifiables | **Partiel** | description vs sections H3 ; écart détecté | dire laquelle fait foi après retouche | retouche à la main |
| C11 prévu / produit | **Compatible** | `jobs.*Utilise`, rendu retenu | ajouter la durée mesurée (`ffprobe` déjà présent) | faible |

## 7. Conserver / adapter / scinder / remplacer / retirer

- **Conserver** : conversion sortie → proposition en code pur ; calcul des durées par le code ; `lib/h3ir/brief.ts` comme adaptateur pur ; choix des références par le code avec repli LLM ; Open H3 IR (ADR 0001, 8/8) ; musique imposée par le code ; détection de péremption ; deux ordres et montage non destructif ; raccord éphémère ; traces par essai.
- **Adapter** : brief de compilation (style, précédent, plus tard réalisation) ; traitement à généraliser aux films courts si A.3 retenu ; périmètre de péremption.
- **Scinder** : dans `scenario-scene`, narration vs capacités du moteur vs règles de mouvement/raccord ; `scenario-episode`/`scenario-scene` partagent de larges blocs identiques (factoriser, cf. BACKLOG).
- **Remplacer** : rien à l'échelle d'un composant.
- **Retirer** : `scenes.genre` (morte, `schema.ts:110-112`) ; `duree_montage_secondes` à terme ; chemin des références audio s'il n'est pas réactivé.

## 8. Contestations de la R&D

1. **R07/O08 en N-N** : disproportionné aujourd'hui. Aucun cas observé dans `essais/` ne vient de la confusion plan/clip ; les défauts viennent d'entrées pauvres ou contradictoires.
2. **« La réalisation pense le film avant le découpage » (P16)** : le dépôt contient une mesure contraire partielle — un style de mise en scène injecté a dégradé 4/4 (ADR 0001), et le découpage technique écrit à l'avance a perdu 3/3 (BACKLOG, 2026-11-16). La vision globale doit être **descriptive, courte et prouvée**, pas une grammaire de plus.
3. **Indépendance totale du scénario vis-à-vis du moteur** : la R&D la veut, mais écrire en unités de 4-10 s avec des fins en mouvement est ce qui fait marcher les rendus. Rendre ces règles **remplaçables** est raisonnable ; les retirer ne l'est pas.
4. **P07 « détails de costumes et lumière hors scénario » et P10 « état complet fourni »** se heurtent : les descriptions autoportantes répètent ou oublient l'état. Préférer un état d'entrée par scène fourni par le code à une représentation diégétique.
5. Les documents R&D ne mentionnent ni Open H3 IR ni l'ADR 0001 : la « réalisation » existante est un **compilateur tiers** qui écrit et décide. Toute frontière réalisation/fabrication doit partir de ce fait : chez Cadence, elles sont aujourd'hui dans le même appel.

## Hors périmètre, à signaler

- Bug F1 de la cartographie 259 (course au lancement d'une fiche en parcours rapide) : à vérifier s'il est corrigé (non examiné ici).
- `lib/h3ir/references-write.ts` et `lib/clips/clip-continuity.ts` exportent chacun une fonction `emplacementLibre` différente.
