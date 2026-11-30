# Audit B — Skills et responsabilités

29 novembre 2026, lecture seule sur `main` (71fde4e) ; labo lu via `git show labo-qualite:…`. Aucun appel LLM ni GPU, aucun code modifié.

Étiquettes : **[CODE]** lu dans le dépôt · **[TESTÉ]** mesuré (par cette lecture, ou par le labo / un ADR, alors cité) · **[HYPOTHÈSE]** à vérifier.
Familles R&D : **A** accompagnement · **N** narrative · **D** diégèse · **AR** artistique · **R** réalisation · **F** fabrication.
Abréviation : `skills/x:12` = `agents/skills/x/SKILL.md:12`.

## 1. Vue d'ensemble

13 skills, aucun n'appelle un autre : l'enchaînement est dans le code (`lib/agents/service-*.ts`, `worker/agents/postProcessing.ts`, `worker/h3ir.ts`). **[CODE]** La collaboration indirecte (C01) et la séparation production / intégration (C04 : sortie JSON → `propositions` → appliqueurs) **existent déjà**.

Poids du système assemblé (SKILL + guides + schéma), mesuré avec `chargerSkill` **[TESTÉ]** (≈ 4 caractères par jeton, estimation) :

| Skill | Variante | Caractères | ≈ jetons | Entrée (préparation) |
|---|---|---|---|---|
| prompt-asset | image / affiche | 45 826 | 11 457 | `context.ts:86-181`, brief entier inclus |
| prompt-asset | generation / edition | 39 697 / 35 868 | 9 925 / 8 967 | idem |
| notes-entretien | – | 33 092 | 8 273 | conversation entière + fiche (`sheet.ts:621-636`) |
| conversation-agent | – | 31 721 | 7 931 | historique + fiche + note d'état |
| scenario-scene | – | 26 305 | 6 577 | 9 400 à 14 900 car. sur 9 scènes du labo **[TESTÉ]** |
| scenario-episode | – | 23 443 | 5 861 | `context.ts:303-371` |
| inventaire-assets | – | 20 522 | 5 131 | tous les plans (tronqués), registre, brief |
| iteration-plan | – | 19 779 | 4 945 | `context.ts:676-775` |
| relecture-scenario | – | 17 667 | 4 417 | épisode entier |
| traitement-episode / accroche / references-plan | – | ≈ 7 500 | ≈ 1 900 | courtes |
| retouche-prompt / traduction-intent | – | 6 927 / 5 376 | 1 732 / 1 344 | courtes |

Contexte serveur : `LLM_CONTEXTE_TOTAL=44000` dans `.env` (ligne 37), partagé entre les appels parallèles (`lib/llm/budget-context.ts`). **[CODE]**

Réglages communs **[CODE]** :
- La réflexion est **coupée pour tous les skills** par défaut (`lib/llm/config.ts:75-91`) et le `.env` lu ne définit aucun `LLM_CORPS*`. La motivation est mesurée (commentaire `config.ts:75-78`, traces gemma-4 et Swift).
- Trois skills simulent un brouillon par un champ `reflexion` dans le schéma (conversation-agent, prompt-asset, accroche).
- Un renvoi automatique au plus, sur défaut de schéma ou « contrôle sémantique » (`lib/llm/execute.ts:140-147`, `lib/llm/checks.ts`).
- Températures à 0,1 : notes-entretien, references-plan (`worker/llm.ts:131`), traduction et retouche (`worker/h3ir.ts:114,167`).

## 2. Fiche par skill

### 2.1 scenario-scene (attention particulière)

**Missions réellement exercées** :
- N : écriture des événements, gestes, répliques (`skills/scenario-scene:65-74`, `126-135`).
- N/D : suivi de l'état du monde plan à plan, « The state of the world » (`:76-84`).
- R : découpage en plans, regroupements, densité de coupes, temps fort, chorégraphie, échelle des actions (`:37-47`, `:49-61`, `:95-122`).
- F : durées 4-10 s, définition « A plan is **one video generation call** » (`:39`), choix `suite`/`coupe` en fonction du rendu (`:86-93`, `:84`), contournements du modèle vidéo (`:51` « The video model animates what you write »), limite de six images (`:99`), anticipation des assets (`:107`), format des répliques pour le découpeur du code (`:130`).

**Reçoit** **[CODE]** `context.ts:471-483` : brief entier (dont **tous** les moments du film, alors que la scène ne doit montrer que les siens), épisode, registre (vide à la création : `"[]"` sur les 9 entrées du labo **[TESTÉ]**), paroles de l'auteur (plafonnées), traitement, état d'entrée et de sortie, états voisins.
**Invente / décide** : gestes, textures, découpage, durées, liaisons, temps fort, répliques au besoin ; listés dans `inventions`.
**Écrit** : `plans[].{titre, description, liaison, dureeSecondes, tempsFort}`. `description` est la seule mémoire : narration, état, fin, intention, répliques et consignes de l'auteur dans un même texte.
**Doit reconstruire** : la géographie des lieux et les états des personnages (aucune entrée structurée ; seuls `etatEntree`/`etatSortie` en prose).

**Problèmes** :
- **Contraire à R07 dans sa définition même** : plan = appel de génération (`:39`, et `skills/scenario-episode:43`). Les 10 s du moteur gouvernent la dramaturgie (`:61`, `:93`, `:134`). **[CODE]**
- Tensions internes : « group rather than split » (`:39`) contre « Do not be afraid to cut » (`:93`) ; mouvement obligatoire (`:53-55`) contre « A place left to breathe » (`:121`). Liste déjà établie par le labo (`scenario-skills-analysis.md` §3). **[TESTÉ]** (lecture du labo)
- Contrôle d'immobilité par motifs de mots (`lib/agents/stillness.ts`, `lib/llm/checks.ts:73-91`) : le labo mesure **29 renvois sur 38 sans alerte juste**, et après « gestes répétés » 19 réponses sur 23 ajoutent un geste dicté par le message, absent de la demande et de l'auteur (`labo-qualite:labo/audits/checks-audit.md`). **[TESTÉ]** Jugement d'un seul lecteur, non à l'aveugle, sur 3 films et sans vidéo. C'est un écrasement silencieux de la vision (R01, R03).
- Le message de renvoi dit toujours « ne respecte pas le schéma de sortie » (`lib/llm/execute.ts:60-66`), même pour une remarque de style. **[CODE]**

### 2.2 scenario-episode (épisode entier, scène ou plan à insérer, plan à corriger)

Mêmes missions que scenario-scene, avec de grands blocs copiés (`What a description holds`, `liaison`, répliques, paroles). Quatre portées dans un seul système.

- **Les films de moins de 90 s n'ont pas les mêmes règles** **[CODE]** : sous `SEUIL_TRAITEMENT_SECONDES = 90` (`lib/agents/treatment.ts:12`), c'est ce skill qui écrit. Il n'a ni la section « Movement », ni la règle du temps fort, et **son schéma n'a pas de champ `tempsFort`** (0 occurrence, contre 1 dans scenario-scene). La pose automatique du temps fort (ADR 0001, décision 4) n'a donc pas lieu sur les films courts. Le contrôle d'immobilité n'y est pas appliqué non plus (`checks.ts:92-100`).
- Contradiction avec scenario-scene : « Static plan **without intention** … give it an intention (a wait, a held tension) » (`:94`) contre « No pose held longer than 2 seconds » (`skills/scenario-scene:54`). **[CODE]**
- Correction d'un plan : reçoit la description de **tous** les autres plans (`context.ts:565`). **[CODE]**

### 2.3 traitement-episode

N (découpe dramaturgique, répartition des moments, poids) + D (états d'entrée / sortie) + R (ambiance). Ne fait ni plans ni secondes (`skills/traitement-episode:12,33`) ; le code calcule les durées. **Le mieux délimité des skills d'écriture.** Limite : `etatEntree`/`etatSortie` ne vont qu'au rédacteur de scène et à son contrôle de liaison ; ni l'inventaire, ni la fiche vidéo, ni l'itération ne les reçoivent (grep sans résultat dans `lib/h3ir`, `review.ts`, `inventory*.ts`). **[CODE]**

### 2.4 relecture-scenario

N (évaluation) + D (registre d'état « ledger », `skills/relecture-scenario:28-34`) + R (fin en mouvement, immobilité). Corrections minimales, 8 au plus, motivées : conforme à R03. Problèmes :
- Lancé **systématiquement** par l'installateur (`lib/agents/creation.ts:24`), contre « évaluation ponctuelle » (R01, C07). **[CODE]**
- Reçoit les alertes du détecteur de mots avec **obligation** de les traiter (`skills/relecture-scenario:24`, `context.ts:521-522`). Risque identique au renvoi, non mesuré.
- Texte périmé : l'en-tête parle d'« end-of-plan states » supprimés (`:3`) ; le critère `motif` désigne deux défauts différents (`:43` et `:47`). **[CODE]**

### 2.5 conversation-agent (attention particulière)

A (compréhension, stimulation, confrontation, arbitrage de l'entretien) + N (synopsis, moments, temps fort) + AR (palettes, tenues, lieux, musique, titre).
- Bonne conformité à P05/P06/P08 dans le texte : pas de pression (`:29-33`), délégations bornées (`:88`), changement signalé avant d'écraser (`:45-54`), la fin n'est annoncée que par le code (`:91`).
- **Tension avec P06** : l'entretien vise ensuite « what gets drawn » : tenues, lieux, effets, changements de tenue (`:58`, `:87`). Le critère de suffisance réel est la complétude d'une fiche (`essentielsManquants`, `detailsAPreciser`, `ficheComplete` dans `sheet.ts`), pas « une première proposition possible ». **[CODE]** Le bouton « Terminer l'entretien » atténue.
- « How it ends » demandé avant le scénario et 1 moment par 10 s (`:71`) : la granularité technique remonte jusqu'à l'entretien (R07).
- Doit deviner la suffisance : il lit des notes de l'application en français, contrat implicite par chaînes exactes (`:85-90`).
- Ne gère que la portée projet ; aucune conversation globale après la création (les portées episode/plan/asset sont « courtes », `service-conversation.ts:89,185`). **[CODE]**

### 2.6 notes-entretien

A (extraction, provenance avec citation vérifiée par le code) + D (personnages, lieux, éléments) + AR (clause de style, tenue, nuancier, musique) + N (`arc`, `moments`, titre). **C'est le meilleur embryon de C08/C09 du dépôt** : `dit` / `delegue` / `invente` avec citation (`skills/notes-entretien:36-45`).
- Il **crée** des connaissances alors que sa mission annoncée est de noter (« you fill in », règle 8 `:68` ; score musical `:80` ; clause `:65`) : greffier et concepteur cumulés.
- **La provenance se perd à la bascule** : `ficheVersBrief` réduit tout à `fourni` / `deduit` (`lib/agents/sheet.ts:647`) : « délégué » disparaît. **[CODE]**
- Règle périmée : la clause de style « placed at the start of every video description » (`:65`). Or le code ne l'injecte pas dans la vidéo (`lib/clips/prompt.ts:15-19`) et `lib/h3ir/` ne lit jamais `clauseStyle`. **[CODE]** Le style vidéo ne repose donc que sur les images de référence et ce qu'Open H3 IR en tire.

### 2.7 inventaire-assets

D (entités, états dérivés) + AR (descriptions canoniques) + F (choix des références de chaque plan, plafond de 6, ordre, contournements : vfx jamais inventé, keyframe interdite).
- **Lit des plans tronqués à 400 caractères** : `sansEtatDeFin(p.description).slice(0, 400)` (`lib/agents/context.ts:815`). **[CODE]** La médiane mesurée d'une description est de 126 mots (labo), soit environ 700 à 800 caractères en français **[HYPOTHÈSE]** pour la conversion. La fin du récit, les répliques et la « Consigne de l'auteur », écrites en dernier, sont donc souvent hors champ, alors que le skill demande d'ordonner les références par locuteur (`skills/inventaire-assets:81`). Contraire à C03 (aucune troncature silencieuse).
- Mélange une décision durable (quelles entités existent) et une décision technique par plan (quelles images partent au moteur).

### 2.8 references-plan

F pure, repli quand le code hésite (`lib/h3ir/preparation.ts:52`). Bon exemple de « code d'abord, LLM sur doute ». Autorise des `keyframe` manquantes (`references-clip.ts:21`), alors qu'inventaire-assets les interdit (`skills/inventaire-assets:51`). **[CODE]**

### 2.9 prompt-asset (attention particulière)

AR (conception) + F (rédaction moteur), cumul le plus net avec scenario-scene :
- **Invente l'identité** quand la description est pauvre : âge, genre, tenue à trois couches, signature de silhouette (`skills/prompt-asset:47`, `:89-95`). La décision reste **dans un prompt anglais propre au moteur** ; « You do not modify the canonical description » (`:143`). **[CODE]** L'identité retenue par l'image n'est donc pas une connaissance indépendante du moteur : contraire à R06 et P12, et une contradiction avec la description canonique reste possible. Seule la remarque `description-vague` la signale.
- Décide aussi la méthode de production (`:71-83`), écrit les affiches (composition, ton, titre : `:108-129`), les cartes (`:106`), les essais libres d'image (`:35-41`).
- La règle de méthode est en partie imposée par le code (`editionImposee`, `context.ts:119`) **et** réexpliquée au modèle (`:75`).
- Les sections « affiche », « carte », « essai » sont dans SKILL.md : chargées pour **toutes** les variantes (le filtre `variantes` ne porte que sur les guides, `lib/llm/skills.ts:120-125`). **[CODE]**
- Contexte surdimensionné : brief entier (arc, moments…) pour un accessoire (`context.ts:91,131`) ; `plansQuiLeCitent` limité à 8 sans ordre (`:100-105`).
- Couplage moteur assumé et légitime (guides H3 Image, `<Picture N>`), mais aux mêmes lignes que la conception.

### 2.10 traduction-intent

F pure, déterminée par un défaut d'Open H3 IR (il ne repère que des mots anglais). Bien bornée. À garder tant que le compilateur l'exige.

### 2.11 retouche-prompt

F, modification minimale d'un prompt qui marche, avec vérification par le code et refus explicite (`worker/h3ir.ts:100-142`). Conforme à O10 et R09. À conserver.

### 2.12 iteration-plan (attention particulière)

F (diagnostic) + R (intention, durée, temps fort) + N (réécrit ce qui se passe, répliques) + D/AR (assets manquants avec leur description, que l'application crée et génère : `:69`).
- Conforme à R11, O09, O10 : à la demande, levier minimal, abandon après trois causes, sources de vérité listées, nouvelle fiche recompilée. **À conserver dans son principe.**
- **Autorité non bornée** : `nouvelleDescription` remplace le texte du scénario (`:53`). Rien ne distingue une précision de mise en scène d'un événement supprimé (R09) ; le code ne bloque que les fragments et n'émet qu'une alerte pour une réplique perdue (`iteration-clip.ts:199-206`). **[CODE]**
- **Contexte manquant** (`context.ts:758-773`) : ni ambiance de scène, ni style, ni brief, ni paroles de l'auteur, ni état d'entrée / sortie. La fidélité à la vision (R01) ne peut pas être évaluée.
- Contradictions **[CODE]** :
  - « A request about a precise camera move … goes in the intent » (`:41`) contre « No camera, lens or framing words: those belong to the settings » (`:57`) ;
  - l'exemple diagnostique « Créativité sobre » (`:106`), valeur supprimée par l'ADR 0001, et pose `extreme` sur un simple suivi de caméra, contre « Never as a first answer to a calm plan » (`:40`) ;
  - le lexique parle encore de « two settings » (`references/guide-lexique-diagnostic.md`, introduction).

### 2.13 accroche-scenariste

A (ouverture, trois pistes). Recouvre `lib/agents/hook.ts` (accroche écrite en code avec 10 pistes, pour les projets non conçus). Déjà envisagé pour fusion (BACKLOG, « Rework des skills »).

## 3. Transversal

### 3.1 Ce qu'aucun skill n'exerce

- **Vision de réalisation (P16, R)** : inexistante. Les scénaristes ont interdiction de cadrer (`skills/scenario-scene:47`) ; le cadrage est décidé par Open H3 IR **plan par plan**, à partir de : narration + ambiance de scène, images, durée, répliques, temps fort (`lib/h3ir/brief.ts:131-147, 191-210`). **[CODE]** Il ne reçoit ni le film, ni le plan précédent, ni le titre de scène (retiré volontairement, `brief.ts:208`).
- **Son (P17)** : la musique du brief est collée par le code (`lib/h3ir/music.ts`), bonne pratique. Les champs `voix` et `gestuelle` des personnages n'atteignent pas la vidéo, sauf le drapeau « voix off » (`brief-clip.ts`, `codesEnVoixOff`). **[CODE]** Bruitages et silences sont laissés au compilateur.
- **Diégèse (R04, R05)** : pas d'états persistés. Chaque skill la reconstruit depuis la prose (scénariste, relecture « ledger », iteration « plansVoisins », shots extraits du prompt `context.ts:248-294`).
- **Information au spectateur (P08)** : aucune règle ni champ explicite ; seule `menace` en relecture s'en approche.

### 3.2 Troncatures silencieuses **[CODE]**

| Où | Limite | Effet |
|---|---|---|
| `context.ts:225-241` `parolesDeLAuteur` | 3 000 car. par message, 6 000 au total, **les plus anciens abandonnés** | le pitch d'ouverture, souvent le plus riche, part en premier ; un scénario fourni (jusqu'à 20 000 car. acceptés, `service-conversation.ts:21`) est coupé à 3 000. Contraire au parcours « scénario fourni » (R&D 05 §3) |
| `context.ts:815` inventaire | 400 car. par plan | voir 2.7 |
| `context.ts:767-768` iteration | 400 car. par voisin | marqué « … », acceptable |
| `references-clip.ts:23` | 160 car. par candidat | assumé |

La vue « contexte utilisé » montrée à l'auteur ne signale aucune de ces coupes.

### 3.3 Règles dupliquées et leurs contradictions

| Règle | Endroits | État |
|---|---|---|
| Format et règles d'une description, liaison, répliques | scenario-scene, scenario-episode, relecture, iteration (copies) | divergent (2.2) |
| Pas d'immobilité | notes, conversation, scene, relecture, inventaire + `stillness.ts`, `sheet.ts:706-720`, `inventory.ts:146` | dite 5 fois et contrôlée 3 fois ; contredite par scenario-episode |
| 4-10 s | scene, episode, relecture, iteration + `DUREE_GENERATION_MIN/MAX` | cohérent ; à porter par le code seul (variable injectée) |
| Au plus 3 locuteurs | scene, episode | BACKLOG : sans fondement connu |
| Gabarit 4 vues / 3 vues | `prompt-asset:87-89` + `lib/assets/sheet-templates.ts` | le code ajoute **et** retire ; le skill doit seulement ne pas l'écrire : cohérent |
| Règles des états d'assets | inventaire (`:40-43`), references-plan, iteration, prompt-asset + `registry.ts`, `asset-state.ts` | keyframe contradictoire (2.8) |
| Clause de style « en tête de chaque description vidéo » | notes-entretien | **faux** par rapport au code |

### 3.4 Couplage MiniMax H3 dans des connaissances créatives

Durée 4-10 s, « plan = génération », `suite` = reprise par latent, « fin en geste inachevé » (scene `:84`), interdiction de l'immobilité motivée par le moteur (`:51`), limite de 6 images comme raison de découper (`:99`), vfx jamais en image, aucune keyframe. Ces règles sont **issues de défauts réels** : elles doivent être déplacées, pas jetées. **[CODE]**

En sens inverse, la couche moteur est déjà bien isolée : `traduction-intent`, `retouche-prompt`, `lib/h3ir/`, guides H3 de prompt-asset.

## 4. Découpage cible des missions LLM

Principe : **pas d'agent par famille, pas d'appel ajouté par plan**. On sépare d'abord les *textes* (guides par variante, coût nul) et on ne scinde des *appels* que sur preuve.

Contraintes retenues : modèle local, 44 000 jetons partagés ; le banc « découpage technique » du 16/11 a été abandonné (la prose gagne 3/3 en vidéo, le format en champs appauvrit l'écriture, BACKLOG « Refusé ») : **la description reste de la prose** ; toute connaissance structurée en est **dérivée**, jamais imposée à l'écriture. **[TESTÉ]** (banc cité, non re-vérifié ici)

| Mission | Appel | Changement | Coût d'appels |
|---|---|---|---|
| Ouverture | accroche → mode « premier tour » de conversation-agent | fusionner (faible priorité) | 0 |
| Entretien | conversation + notes (2 par message) | **garder les deux** ; fusion non testée | = |
| Structure | traitement-episode | garder ; tester de l'étendre aux films courts | +1 sous 90 s, à mesurer |
| Écriture | **un seul skill `scenario`** (modes scène / insertion / correction de plan) | fusionner scene + episode ; noyau narratif + annexes par mode ; contraintes de production en annexe courte et en code | = |
| Relecture | relecture-scenario | garder ; à la demande ou sur signal certain ; plus d'obligations issues du détecteur | ≤ |
| Registre et références | inventaire-assets | garder en un appel ; corriger la troncature ; références par plan calculées par le code en premier | = |
| Doute de référence | references-plan | garder (repli rare) | = |
| Identité + prompt d'image | prompt-asset | **scinder le texte** : socle + guide par type (personnage, décor, prop/vfx, carte) + `affiche` en variante ; la sortie rend aussi les traits décidés (en français) pour enrichir la fiche de l'asset | = |
| Traduction, compilation, retouche | inchangés | adaptateur moteur | = |
| Diagnostic d'itération | iteration-plan | garder ; ajouter ambiance, cadre, mot de l'auteur utile ; marquer « change un événement ou une réplique » | = |

Ordre conseillé (risque croissant) : 1) troncatures ; 2) renvois (suivre la proposition du labo, après ses 4 duels gratuits) ; 3) textes périmés et contradictoires ; 4) découpe textuelle de prompt-asset ; 5) unification des scénaristes (banc vidéo d'abord, la comparaison S0/S1 est déjà préparée dans `labo/handoff/video-comparison-session.md`) ; 6) vision de réalisation (banc, voir §6).

## 5. Conserver / adapter / scinder / remplacer / retirer

- **Conserver** : chargeur de skills à variantes ; sortie JSON → proposition → revue → application ; provenance avec citation (notes) ; traduction-intent ; retouche-prompt ; references-plan en repli ; la prose comme support du scénario ; traitement-episode ; contrôles exacts (schéma, liaison, temps fort unique, codes d'assets) ; durées et gabarits posés par le code.
- **Adapter** : iteration-plan (autorité, contexte, contradictions) ; inventaire-assets (troncature) ; relecture (déclenchement, signalements) ; conversation-agent (critère de suffisance) ; `parolesDeLAuteur`.
- **Scinder** (texte, pas forcément appel) : prompt-asset ; règles narratives / contraintes de production dans l'écriture.
- **Remplacer** : scene + episode par un skill à modes.
- **Retirer** : le renvoi « gestes répétés » (après la vérification proposée par le labo) ; les règles périmées citées ; à terme accroche-scenariste.

## 6. Contestations de la R&D

1. **P16, vision globale de réalisation** : principe juste, mais la forme naïve (un paragraphe de style glissé au compilateur) est précisément ce que l'ADR 0001 a retiré après l'avoir vu perdre **4 paires sur 4** à l'aveugle. Ne pas ajouter de directive de mise en scène dans la fiche sans banc. Piste moins risquée : la vision agit sur des **décisions discrètes** (rythme, liaison, temps fort, ambiance de scène) déjà consommées par le code. **[HYPOTHÈSE]**
2. **R07, plan ≠ clip** : aucun besoin démontré dans l'usage actuel (un travelling de 25 s n'est pas un cas rencontré dans les traces lues). Introduire l'entité « clip technique » toucherait le schéma, le montage, le rendu et les skills. Commencer par retirer la *définition* technique des textes créatifs, garder la relation 1:1, et écrire le contrat qui permettrait 1:N plus tard. Les plans à coupes internes couvrent déjà N plans cinématographiques pour 1 clip.
3. **C03, contextes riches** : avec 6 000 à 11 000 jetons de système et 44 000 partagés, la marge est faible. Le problème constaté est l'inverse et plus simple : des coupes aveugles sur la matière de l'auteur à côté de règles redondantes. Raccourcir les instructions avant d'enrichir les entrées.
4. **R&D 06 §6, « commencer avec thinking activé »** : contredit des mesures du dépôt (timeouts, 110 à 150 s par appel) et le labo (version actuelle sans réflexion préférée de peu, 30 s contre 217 s). Le traiter comme une variable de banc, défaut inchangé.
5. **R02/R03, convergence** : le principal risque de boucle n'est pas entre responsabilités mais dans le renvoi automatique, borné à 1 mais qui modifie l'œuvre sans trace (première réponse et alertes non conservées, labo §4).
6. **R04/R05, gestion de la diégèse** : ne justifie pas un skill. `etatEntree`/`etatSortie` existent ; les transmettre aux consommateurs est moins cher qu'un modèle d'états. **[HYPOTHÈSE]**
7. **P14** (affiche fidèle) : déjà fait (image du personnage en source, `prompt-asset:120`). Rien à refondre.

## 7. Matrice de conformité

| Réf. | Preuve | Statut | Conséquence | Action | Risque | Validation |
|---|---|---|---|---|---|---|
| R01 fidélité distribuée | renvois qui dictent des gestes (`checks-audit.md`) ; troncatures §3.2 ; iteration sans brief | partiel | vision altérée ou ignorée | renvois limités au certain ; plus de coupes | défauts de mouvement qui reviennent | 4 duels du labo, puis rendu |
| R02 réciprocité | traitement → scènes en parallèle, sans retour | partiel | le scénariste ne peut pas proposer de revoir la structure | rien maintenant (`notes` existe) | faible | – |
| R03 convergence | 1 renvoi max ; relecture 8 corrections | partiel | borné mais pas motivé ni tracé | garder 1re réponse et alertes | faible | test unitaire |
| R04 création distribuée, consolidation | `inventions` → avertissements de revue (`conversion.ts:193`), non persistées | partiel | inventions indistinguables après application | conserver la provenance utile | modèle de données | audit A / données |
| R05 caractéristique / événement / état | prose seule ; états d'assets durables seulement | partiel | continuité reconstruite par chaque skill | transmettre les états du traitement | contexte en plus | comparaison de fiches |
| R06 indépendance artistique | identité inventée dans `promptGeneration` | incompatible (assets) / compatible (vidéo : description FR + adaptateur) | changer de moteur perd des décisions | faire remonter les traits décidés en français | divergence à arbitrer | 5 assets relus par l'auteur |
| R07 plan ≠ clip | `scenario-scene:39` | incompatible | 10 s dans la dramaturgie | sortir la contrainte du texte créatif, garder 1:1 | qualité vidéo | banc vidéo |
| R08 montage prévu / effectif | hors skills (`montage_entrees`) | compatible | – | conserver | – | – |
| R09 périmètres | iteration réécrit le récit | partiel | événement modifié sans arbitrage | marquer et montrer le diff narratif | une confirmation de plus | essai auteur |
| R10 accessibilité | aucun skill à choisir par l'auteur | compatible | – | conserver | – | – |
| R11 analyse à la demande | planche jamais automatique (`context.ts:770`) | compatible | – | conserver | – | – |
| P05 entretien maturation | `conversation-agent:21-43` | compatible (texte) | – | conserver | – | test auteur en attente (BACKLOG) |
| P06 suffisance | complétude de fiche, détails dessinables | partiel | entretien potentiellement long | séparer « peut créer » de « détails à préciser » | assets plus génériques | durée d'entretien mesurée |
| P07 scénario cinéma | actions observables exigées | compatible | – | conserver | – | – |
| P08 information au spectateur | aucune règle explicite | non vérifié / absent | récits à révélation non pilotés | cas de corpus avant toute règle | règle en plus | banc « révélation » |
| P13 exploration réutilisable | personnage + lieux puis dérivés ; pas de socle artistique | partiel | cohérence par clause texte | hors périmètre skills | – | – |
| P14 affiche | `prompt-asset:120` | compatible | – | conserver | – | – |
| P15 progression visuelle | `ambiance` par scène | partiel | pas de progression pensée | champ du traitement, si banc | voir §6.1 | banc |
| P16 vision globale | §3.1 | incompatible | cohérence de mise en scène non gérée | banc avant tout | élevé (ADR 0001) | aveugle, plusieurs plans liés |
| P17 son | musique par le code ; voix perdues | partiel | timbre non maîtrisé | décision produit | – | écoute |
| C01 indirecte | orchestration en code | compatible | – | conserver | – | – |
| C02 anatomie | entrées / schémas ; « besoins » via `notes`, `remarques`, `inventions` | partiel | besoins en texte libre | ne pas généraliser | – | – |
| C03 contexte riche | coupes §3.2 | partiel | matière de l'auteur perdue | corriger, puis budgéter par skill | dépassement 44 k | test de préparation + jetons mesurés |
| C04 production / intégration | propositions + appliqueurs | compatible | – | conserver | – | – |

## 8. Limites de cet audit

- Lecture seule ; aucune qualité de sortie jugée ici. Les taux de renvoi viennent du labo (non re-vérifiés, un seul lecteur).
- Tailles d'entrée mesurées seulement pour scenario-scene ; les autres ne sont pas chiffrées (aucune lecture de `agent_traces`).
- Non lus en entier : `sheet.ts`, `inventory.ts`, `conversion.ts`, `review.ts`, `chat-*.ts` (lecture ciblée).
- Hors périmètre, à signaler : `.env` contient deux lignes `LLM_LOCAL_MODELE` (21 et 35), seule la dernière devrait compter.
