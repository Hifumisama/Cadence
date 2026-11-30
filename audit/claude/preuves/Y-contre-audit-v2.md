# Y — Contre-audit de l'architecture cible v2

29 novembre 2026 · `main` @ `71fde4e` · lecture seule. Contre-auditeur indépendant ; aucun lien avec la rédaction de `02-architecture-cible.md`.

**Étiquettes** : [CODE] lu dans le dépôt · [R&D] corpus `audit/cadence-rd-0x` · [HYPOTHÈSE] non démontré · [NOTE] rapporté (mémoire, bilan) sans être rejoué.
**Citations de la v2** : `§x, l.N` = `audit/claude/02-architecture-cible.md`, ligne N.
**Abréviation** : `P/` = `.venv-h3ir/Lib/site-packages/h3ir/` (lu, non exécuté).

Rien n'a été exécuté : ni application, ni GPU, ni LLM, ni base.

---

## 0. Ce qui doit changer dans la v2, par gravité

| # | Gravité | Problème | Où |
|---|---|---|---|
| 1 | **Bloquant** | **Les gestes de l'auteur sur un plan, un clip ou une instruction ne sont protégés par rien.** Provenance et autorité ne couvrent que vision, caractéristiques, identités et événements. Avec la délégation par défaut « fabrication et réalisation appliquent », un « termine le film » peut réécrire en silence un plan retouché à la main. Aujourd'hui, la consigne de l'auteur est conservée par le code. C'est une **régression** sur le point même que craint l'auteur. | §2.2 l.120 ; V2 l.402 ; §6.3 |
| 2 | **Bloquant** | **Le banc H1 arrive trop tard et protège mal.** Il ne peut tourner qu'après le socle et la tranche (§11). Sa règle de décision accepte le retrait même si B perd une scène sur deux. La tranche prévue (une scène du 264, sans dialogue) ne teste pas les répliques, qui sont le premier risque de format. Enfin, rien ne dit quoi faire si H1 échoue deux fois : la bascule est alors bloquée (§10 conditionne le retrait à « H1 favorable »). | §8 l.332 ; §9 l.360 ; §10 l.375 ; §11 l.386-392 |
| 3 | **Élevé** | **Le coût du traducteur maison est sous-estimé.** Il tient en une ligne de la v2. Or les règles d'Open H3 IR reposent sur un échafaudage : brouillon déterministe (étiquettes, définitions, grille), fiches vision, résolution licence/style, réparations. Le paquet fait 13 327 lignes Python. Le sous-ensemble utile à `ref2va` ferait plusieurs milliers de lignes TypeScript à porter, avec des tests. | §5.1 l.222 ; `P/compile.py:457-468` |
| 4 | **Élevé** | **Aucune politique de dossier de contexte**, alors que la v1 en avait une (§5.3 de la v1 : priorités, `frame`/`author` jamais coupés, dépassement annoncé). La dramaturgie, la vision de réalisation et l'évaluation narrative « voient le film entier » sur 44 000 jetons, partagés entre les voies LLM. Le formulaire autorise 30 min. L'arbitrage « budget de contexte » demandé par `Z` §6.1-3 manque toujours. | §4 l.201 ; §7.1 l.295 ; V1-V7 |
| 5 | **Élevé** | **Les dépendances du récit ne sont pas suivies.** §2.3 ne couvre que plans, clips et prises. La prose des scènes suivantes dépend pourtant des états, de la dramaturgie et du plan d'information. Dans le scénario 4 (médaillon), une scène ultérieure qui mentionne le médaillon n'est jamais signalée. | §2.3 l.131-135 ; §7.4 |
| 6 | **Élevé** | **Les identités d'événement sont instables.** Une réécriture de scène recrée les événements. Les plans qui les couvrent, les `informations` (« événement 42 ») et les lignes de `dependances` perdent leur cible. C'est le défaut que `Z` §0-4 reprochait à la v1 (identifiant effacé par la réécriture LLM), déplacé d'un cran. | §2.1 l.112 ; §7.5 l.316 |
| 7 | **Élevé** | **Pas de liste de parité avant bascule.** Le critère de bascule ne compte que le retrait (§11 l.393). Il ne vérifie pas que les gestes utilisés aujourd'hui existent encore : retouche minimale d'un prompt, passage de nuit, upscale/finition, comparaison de prises, accroche, affiche, temps fort, ajout de plan ou de scène. **C'est exactement l'hybride à régressions que l'auteur redoute, dans l'autre sens.** | §10, §11 |
| 8 | Moyen | **Contradictions de flux.** (a) La vision de réalisation « voit le film entier », alors que la production hybride fait avancer chaque scène dès que ses prérequis sont prêts. (b) La dramaturgie ancre une révélation sur « l'événement 42 », qui n'existe pas encore quand elle tourne. (c) La flèche C6→R1 rend la vision de réalisation dépendante des identités, ce que la R&D ne demande pas. | §4 l.194-201 ; §7.5 |
| 9 | Moyen | **États dérivés sous-spécifiés.** Calcul « dans l'ordre du récit » : un flash-back casse la chronologie. Sans forme (entité, attribut, valeur), la « vue calculée » est une liste de phrases, et le scénario 4 (« porte le médaillon » change) n'est pas calculable par le code. | §2.1 l.105 ; §7.4 |
| 10 | Moyen | **Doubles sources de vérité possibles** : statut « proposé » sur l'objet **et** table `propositions` ; plan d'information de la dramaturgie **et** enveloppe « informations révélées » de l'écriture ; délégations dans `elements_vision` (texte extrait par LLM) **et** règles que le résolveur doit lire en code. | §2.1-2.2, §1.3, §6.3 l.289 |
| 11 | Moyen | **Oublis de la R&D et de `CLAUDE.md`** : évaluation croisée (accord C, R&D 06 §5) absente ; musique absente ; affiche (P14) absente ; voix off absente ; règle « ComfyUI déterministe, seed dans le JSON » non mentionnée ; règle des « deux ordres » non réécrite alors que le sens de `plans` s'inverse. | v2 entière (recherche : aucune occurrence) |
| 12 | Moyen | **Stratégie** : le socle générique passe avant toute preuve ; pas de budget ni de critère d'abandon de la branche ; piège de migration Drizzle si la nouvelle chaîne vise l'ancienne base ; préfixes ComfyUI à isoler même hors simultanéité ; travelling de 25 s fondé sur un chantier « latents » gelé. | §11 ; §7.3 |
| 13 | Faible | Points flous : « Planification » en gras (donc skill) mais « code d'abord » ; « un renvoi » (§3.2) contre « 2 tours » (§5.1) ; « rien ajouté » présenté comme bloquant alors qu'il n'est décidable que pour la parole, la musique et le texte à l'écran ; le mot « variante » désigne à la fois une variante C13 et une variante d'état. | §1.1 l.71 ; §3.2 l.169 ; §5.1 l.224 ; §2.1 l.106, §7.2 l.300 |

Ce qui est **juste** et doit rester : séparation événement / plan / clip / prise (§1.2 l.86) ; contrôles bloquants contre signalements sans renvoi (§3.2) ; pas d'automate de cycle de vie, engagement déduit (§2.2 l.125) ; impacts en comptes réels, jamais estimés par le LLM (§2.3 l.139) ; liste de retrait explicite (§10) ; « échec explicite, sans brouillon de repli » (§5.1 l.222) ; arrêt par défaut après les aperçus (§6.3 l.287) ; « réussite ≠ code conservé » (§11 l.394). La v2 ne reproduit pas la v1 : pas de repli « absent = ancien comportement », pas de `plans` pivot.

---

## 1. Couverture

### 1.1 Les huit points de GPT (`retours-gpt-auteur-2026-11-29.md:7-16`)

| Point | Traité ? | Remarque |
|---|---|---|
| 1. Audit technique validé | oui (renvoi aux preuves) | — |
| 2. Défauts / besoins / modalités / migration distingués | **partiel** | Les défauts actuels ne réapparaissent qu'en V4 (correctifs sur `main`). Aucune section ne dit lesquels (D1-D10, C13) sont **résolus par construction** dans le nouveau noyau ni lesquels doivent l'être explicitement : D9 vit dans `worker/index.ts`, classé « adapté » (`J` §3). |
| 3.1 Séparation logique ; « étudier `plans` conservée comme clips techniques » | **partiel** | La séparation est faite. L'option demandée (garder `plans` = clips) n'est pas étudiée : la v2 fait l'inverse, `plans` devient le plan de cinéma (§2.1 l.107). Sur une base neuve, c'est défendable. Mais le nom change de sens par rapport au code, à `CLAUDE.md` (« Deux ordres »), au `GLOSSARY.md` et à la mémoire : à signaler, et à renommer (`plans_cinema`, ou `clips` pour l'ancien sens dans les textes). |
| 3.1 « Comparer au coût cumulé de la consolidation » | faible | §9 l.354 : « élevé d'un coup ; environ 40 % remplacé ». Le coût cumulé de B n'est pas chiffré. Acceptable : l'auteur a tranché. |
| 3.2 Missions du chantier 02 | oui | §1.1. Voir §2.3 ci-dessous pour les missions mal bornées. |
| 3.3 Pas de base générique ; états accessibles, pas reconstruits ; prose ≠ seule représentation | oui en principe | Les états sont « dérivés », mais leur forme manque (§0-9). |
| 3.4 Open H3 IR A / B / C | oui, réinterprété | A et C deviennent les bras du banc H1. B (« compilation guidée par une vision ») n'est pas étudié : cohérent avec le retrait voulu par l'auteur. |
| 4. Principes = besoins ; bancs = comment ; réflexion expérimentée dès la conception ; évaluation croisée | **partiel** | H5 couvre la réflexion. **L'évaluation croisée n'apparaît nulle part** (aucune occurrence de « croisée » ni de « GPT » dans la v2). Seul le vote vidéo à l'aveugle de l'auteur subsiste. |
| 5. Orchestration par objectifs, à partir des demandes existantes ; production hybride | oui | §6.3, §5.2 l.238. |
| 6. Livrable en huit sections et six scénarios | oui | Tous présents. Lot 0 à part : oui (§11 l.385). |

### 1.2 Précisions de l'auteur (`retours…:20-26`)

- Retrait d'Open H3 IR, reprise des décisions de réalisation par Cadence : **oui**.
- Branche isolée, base isolée, `main` stable : **oui**.
- Liste explicite de ce qui disparaît : **oui** (§10).
- « Compatibilités temporaires avec conditions de retrait » : **mal exploité**. Seul l'import est envisagé comme compatibilité (§10 l.364). Or c'est précisément l'outil qui sortirait de l'impasse « H1 défavorable » (voir §6).
- « Une source de vérité par domaine » : oui en tableau, mais voir les doublons du §2.1 ci-dessous.
- Crainte d'un hybride à régressions : traitée **côté architecture** (pas d'ancien chemin), mais **pas côté fonctionnalités** : sans liste de parité, la bascule supprime des gestes que l'auteur utilise (§0-7).

### 1.3 Principes R&D oubliés, rétrogradés ou caricaturés

| Réf. | Statut R&D | Dans la v2 | Verdict |
|---|---|---|---|
| R&D 06 §5 évaluation croisée | **accord explicite (C)** | absente | **Oubli d'un accord explicite** |
| P02 / C08 « déléguée » = autorité ; validation créative ≠ engagement | accord | Autorité binaire auteur/délégué. Rien ne dit ce que devient une création déléguée **retenue** par l'auteur : reste-t-elle « délégué » (Cadence peut la changer) ou devient-elle « auteur » (verrouillée) ? | **À préciser** : c'est le cœur de P02 |
| R02 construction réciproque, R03 « enrichissement compatible : intégrer » | accord (B) | L'écriture « crée dans sa scène ; propose le reste » (§1.1 l.60). Le médaillon perdu, qui touche les scènes suivantes, devient une proposition. Mais V2 (l.402) dit que le récit **applique** tant qu'aucune prise n'en dépend. | **Contradiction interne**, et R02 affaibli si l.60 l'emporte |
| P13 « personnage et lieu principaux : piste, pas règle universelle » | piste acceptée | Étape fixe du flux (§4 l.185) | Légère rigidification (film sans personnage principal) |
| P14 affiche | accord | absente | Oubli (les briques `lib/posters` sont « adaptées » dans `J` §3, sans mission ni dépendance dans la v2) |
| P17 son, musique | accord | « Progression sonore » dans la vision ; **aucun porteur de la musique** du cadre jusqu'à la section `non_diegetic_music` (aujourd'hui remplacée par le code, `lib/h3ir/music.ts`, `I` §1 étape 14) | **Oubli**, avec une régression probable du comportement actuel (ADR 0001 : « discrète » ou « présente » donne la musique du brief) |
| P05 « accroche existante compatible, à préserver » | accord | `accroche-scenariste` dans la liste de retrait (§10 l.376), sans mission nommée pour la remplacer | Risque de perte d'une fonction appréciée |
| P01 temporalité (« intervalle diégétique ») | cadre d'analyse | États calculés « dans l'ordre du récit » | Flash-back non traité |
| C03 contexte riche, coupes déclarées | accord | Aucune règle de priorité ni de dépassement (sauf scénario 1) | Recul par rapport à la v1 |

Aucun accord explicite n'est **contredit** frontalement. Deux sont **oubliés** (évaluation croisée ; protection de l'auteur étendue à toutes ses décisions, au sens de P01/C05, voir §0-1).

---

## 2. Cohérence interne

### 2.1 Sources de vérité en double

1. **Propositions.** §2.2 l.122 met un statut « proposé / retenu / écarté » sur l'objet lui-même. §2.1 l.110 garde une table `propositions` (et `changements`). §2.4 l.146 dit qu'une variante « est » une proposition. Il faut choisir : soit la variante est une **ligne** au statut « proposé » (et `propositions` ne sert qu'aux modifications d'objets existants), soit c'est un **changement** dans `propositions` (et l'objet n'a pas de statut). Garder les deux, c'est deux vérités pour « qu'est-ce qui est proposé ».
2. **Information au spectateur.** La dramaturgie écrit `informations` (§1.1 l.59, §7.5). L'écriture de scène déclare « informations révélées » dans l'enveloppe (§2.1 l.112). Proposition : la dramaturgie porte l'**intention** (« révélé dans la séquence S ») ; l'enveloppe porte le **fait** (l'événement qui révèle) ; un contrôle en code compare les deux et signale l'écart. Une seule table, deux colonnes (prévu, réalisé).
3. **Délégations.** Rangées dans `elements_vision` (§2.1 l.102), donc extraites d'une conversation par un LLM, alors que le résolveur, code pur (§6.3 l.277), doit les lire comme des règles. Il faut une structure fermée (domaine → appliquer / proposer), réglée par un geste de l'auteur, distincte des éléments de vision.
4. **Musique.** Cadre (`projets.cadre`), vision de réalisation (« progression sonore ») et plans (« son ») : sans porteur désigné de la musique non diégétique, chacun peut l'écrire.

### 2.2 États dérivés : vraiment non contradictoires ?

Oui **par construction** (pas de stockage, donc pas de double vérité), à trois conditions que la v2 n'écrit pas :
- **Forme** : un changement d'état doit être `(entité, attribut, valeur, événement)`. Sinon le calcul se réduit à concaténer des phrases (« perd le médaillon ») et le scénario 4 (« porte le médaillon » change pour toutes les scènes suivantes) n'est pas calculable par le code.
- **Ordre** : l'ordre diégétique, pas l'ordre de présentation, s'il y a un flash-back. Il faut au moins un champ « moment diégétique » par scène, nul par défaut (= ordre du scénario).
- **Dépendance** : un artefact qui lit un état dérivé doit enregistrer les **lignes sources** lues (caractéristiques et changements), pas « l'état », qui n'a pas de révision (§2.3 l.133 : « états lus »).

### 2.3 Missions mal bornées

- **Consolidation du monde** (l.63) : « code d'abord ; LLM seulement pour extraire ce que l'écriture n'a pas déclaré ». Le code ne peut pas savoir ce qui n'a pas été déclaré. Soit l'appel LLM tourne à chaque scène (un appel caché), soit jamais. Proposition : l'écriture **doit** déclarer ses entités dans l'enveloppe ; la consolidation est du code (identifiant, rapprochement exact) ; une ambiguïté (« le garde » / « le garde forestier ») devient une question, pas un appel.
- **Planification technique** (l.71) : en gras, donc skill, mais « code d'abord ». À trancher : du code, avec une remontée en cas d'impossibilité. Aucun appel LLM n'est nécessaire pour grouper des plans selon des capacités.
- **Traduction moteur** (l.72) : une seule mission pour la vidéo MiniMax H3 et pour les images (H3 Image selon la mémoire [NOTE]). Ce sont deux adaptateurs et deux consignes : à écrire comme tels.
- **Diagnostic, niveau « fabrication »** (§6.2 l.263) : « nouvelle instruction ». La v2 retire `retouche-prompt` (l.376) sans dire si l'instruction est **retouchée** ou **retraduite**. Une retraduction complète change tout le prompt, donc tout le rendu, pour une correction locale (« le dragon trop loin »). C'est une régression sur la boucle d'itération actuelle (`I` §5.9 : `retouche-prompt` + `verifierRetouche`, « retouche minimale d'un prompt qui marche »). Il faut garder la retouche minimale comme méthode de l'adaptateur (c'était la position de `J` §3).
- **Adaptation** (l.70) et **remontées** (§1.3) : hors d'un objectif en cours, une remontée de la planification (« 25 s impossible ») reste rangée en proposition **pour la réalisation**, mais personne ne lance la réalisation (l.94 : l'intégration ne déclenche rien). Ce n'est pas faux (c'est R03), mais il faut le dire : sans objectif, la remontée attend l'auteur.

### 2.4 Boucles

Bornées sur le papier : budget de 2 révisions par objectif (l.94), garde qui renvoie « à relire » (l.158). Un cas reste ouvert : **garde négative en série**. Pendant un « termine le film », chaque geste de l'auteur fait échouer la garde des opérations en vol, et le résolveur les replanifie. Le budget en appels borne ce cas, à condition que la replanification consomme ce budget : à écrire.

### 2.5 Métadonnées

- **Inutile à ce stade** : rien de flagrant. Le tableau §2.2 est déjà sobre.
- **Manquantes** :
  - autorité et provenance sur **plans, clips, instructions** (§0-1) ;
  - « moment diégétique » (§2.2 ci-dessus) ;
  - **identifiant stable d'événement** à travers les réécritures (§0-6) ;
  - **seed** dans l'instruction (règle `CLAUDE.md` : « la seed se fixe dans le JSON d'appel API ») : la v2 dit seulement « instantané complet » (l.135).
- **Granularité des révisions** : par ligne. Toute retouche de la vision de réalisation, de la DA ou du cadre (langue) rend **tous** les plans « à réexaminer », puisqu'ils en dépendent (l.133). C'est conforme à C12, mais c'est le « mur d'alertes » que `Z` §5.2-4 signalait déjà, à nouveau sans réponse. Proposition : afficher par **cause** (« la vision a changé : 84 plans ») plutôt que par artefact, et ne pas faire dépendre les plans du cadre au-delà de ce que le découpage lit réellement.

### 2.6 Dépendances : le risque de la « taxonomie à la main »

La table `dependances` (l.129) pose le même risque que les empreintes de la v1 (`Z` §5.2-5) : une source oubliée donne un faux « à jour ». **Remède simple** : un seul constructeur de dossier par mission, qui renvoie avec le dossier la liste `(source, révision)` qu'il a réellement lue. L'intégration l'enregistre. Aucune déclaration écrite à la main par mission : la dépendance est un sous-produit de la lecture.

---

## 3. Faisabilité sur le LLM local

Contexte [CODE] : `LLM_CONTEXTE_TOTAL=44000`, divisé par `LLM_PARALLELE` (`worker/index.ts:56-57`, 1 par défaut). Appel médian de 17 s, p90 de 89 s, sans réflexion (`preuves/G` §3). Avec réflexion : 125 à 217 s par scène (`G`, labo).

### 3.1 Appels par scène (5 plans) [HYPOTHÈSE, ordre de grandeur tiré du code et des preuves]

| Étape | Aujourd'hui | v2 |
|---|---|---|
| Écriture | `scenario-scene` 1 (+ un renvoi fréquent : 29 sur 38 injustifiés, `B` §2.1) | écriture 1 (+ ≤ 1 renvoi bloquant) |
| Monde | — | 0 à 1 (voir §2.3) |
| Découpage | dans l'écriture et dans Open H3 IR | **+1** par scène (+ ≤ 1) |
| Par plan ou clip | `traduction-intent` 1 + rédaction 1 + 0 à 2 corrections, jusqu'à 3 essais (`I` §1) ; vision par image nouvelle (cache) | traduction 1 + 0 à 2 corrections par **clip** (moins de clips que de plans si des prises internes sont groupées) ; observation 1 par image adoptée |
| **Total typique** | ≈ 11 à 22 | ≈ 6 à 14 |

À l'échelle du film, la v2 ajoute : dramaturgie 1 (+ une par séquence si le film est long), vision de réalisation 1, DA 1 à 2, conceptions d'identité. **Sans réflexion, le volume d'appels n'est pas pire qu'aujourd'hui** : c'est un bon point. **Avec réflexion** sur dramaturgie, vision et découpage (H5), compter 2 à 4 min de plus par scène : acceptable pour une scène, lourd pour « termine le film » sur un film de 10 min [HYPOTHÈSE].

### 3.2 Taille des dossiers [HYPOTHÈSE, à 3,5 à 4 caractères par jeton]

| Mission | Entrée estimée | Risque |
|---|---|---|
| Traducteur H3 | consigne avec guide intégré : `P/prompts/compose.v2.txt` = 27 922 car., dont environ 24 000 de spécification avant `END SPECIFICATION` (l. 349) ≈ 7 000 jetons ; + fiches, identités, plans, **2 images** | ≈ 12 à 16 k : tient |
| Découpage | consigne (avec la consigne de métier de `compose.v2`, ≈ 4 000 car.) + vision + événements de la scène (l'entrée actuelle de `scenario-scene` fait déjà 9 400 à 14 900 car., `B` §1) + états + identités + géographie + plan d'information | ≈ 12 à 20 k : tient avec **une** voie LLM, serré avec deux |
| Dramaturgie, scénario fourni de 30 000 car. | ≈ 8 500 jetons de matière + consigne + **sortie longue** (séquences, arcs, informations, propositions d'écart) | tient pour 30 000 car. ; **pas pour 30 min** (plafond du formulaire, commit `b2e3386`) : 50 à 60 000 car. ≈ 15 à 17 k de matière seule |
| Vision de réalisation et évaluation narrative (« film entier ») | toute la prose du récit | film de 2 min : oui ; **film de 10 min (prochain défi de l'auteur [NOTE])** : 60 à 100 plans, prose de 30 000 à 60 000 car. ≈ 9 à 17 k + dramaturgie + consigne : limite. **Aucune stratégie de résumé n'est prévue** |

Conséquence : il faut, **avant la tranche**, une règle de dossier par mission : priorités, ce qui ne se coupe jamais, et dépassement annoncé avec un résumé montré. La v1 l'avait (§5.3) ; la v2 l'a perdue. La vision de réalisation devrait lire **la dramaturgie et un résumé par scène**, pas toute la prose. Cela lève aussi la contradiction avec la production hybride (§0-8a).

**Granularité V3 (« une action ou une réplique ») et sortie** : une scène de 10 à 20 événements, chacun avec prose et enveloppe JSON, donne une sortie de 3 à 6 k jetons par appel, sous grammaire JSON et sur un petit modèle local. C'est le terrain du banc perdu 3/3 (`01` §6-14). L'enveloppe ne parle que du récit (§2.1 l.114) : l'argument est recevable, mais **la granularité « par réplique » rapproche dangereusement du format perdu**. Commencer par l'événement au sens de « temps fort de la scène » (3 à 6 par scène), pas par réplique.

### 3.3 Le traducteur Cadence peut-il égaler Open H3 IR ?

**Ce qui joue pour** [CODE] : la tâche devient plus étroite. Open H3 IR décide nombre de prises, coupes, caméra, gestuelle et son dans le même appel qui écrit (`I` §4). Dans la v2, ces décisions arrivent toutes faites du découpage, et le traducteur ne fait qu'exprimer. Le paquet a lui-même mesuré qu'une écriture libre bat un gabarit (`P/repair.py:1-20`, cité par `I` §6). La boucle « erreurs seulement, 2 tours » est petite (`P/compile.py:47`, `:485-512`).

**Ce qui joue contre** [CODE] :
1. **Les règles ne sont pas autonomes.** `_verify` (`P/compile.py:457-468`) répare puis valide en s'appuyant sur `draft_plan.target` (grille de durée), les `labels` du câblage, les `definitions` tirées des fiches vision, `style.phrase` (résolution licence/style), les répliques et `task_types`. Porter « environ 45 règles » suppose donc de porter aussi :
   - le brouillon déterministe : `draft.py` 242 lignes, `plan.py` ;
   - les fiches vision et leur cache : `analyse.py` 649 lignes ;
   - la résolution licence et style : `licence.py` 351 lignes, `style.py` ;
   - les réparations : `repair.py` 571 lignes, 15 fonctions ;
   - le sous-ensemble utile de `validate.py` (1 886 lignes).

   Le paquet entier fait **13 327 lignes** Python. Le portage réaliste est un **chantier à part entière**, pas une ligne du §5.1.
2. **Double traduction.** Découpage en français, vocabulaire de cinéma, puis prose H3 en anglais au vocabulaire de caméra fermé. Chaque passage peut perdre la précision du geste. Le « décrire au lieu de diriger » (`I` §6, troisième risque) est réel.
3. **Le contrôle de primauté de l'image est mal classé** (§5.1 l.224). Dans le paquet, c'est une **résolution suivie d'un signalement** (`P/compile.py:310-323` : « reported, never silently resolved »), pas un contrôle bloquant : savoir si un texte contredit une image demande un jugement. Même chose pour « rien ajouté qui ne soit dans l'entrée » : bloquant pour la parole, la musique et le texte à l'écran (Q1/Q2), pas en général.

**Atout sous-exploité** : le paquet contient `golden/` et `evalloop/` (vus dans `P/`). Ces jeux sont un **oracle de conformité** pour le portage TypeScript, à rejouer en test sans GPU, ce qui prolonge l'idée de `I` §6 (`validate()` comme instrument).

**Verdict** [HYPOTHÈSE] : égaler le **format** est faisable, au prix d'un portage de quelques milliers de lignes, avec l'oracle. Égaler le **rendu** dépend surtout du découpage (H4), et ni la v2 ni les preuves ne permettent de le prédire.

---

## 4. Scénarios d'épreuve

### 4.1 Les six du §7

**1. Scénario long fourni (30 000 car.)** — *casse sur la segmentation.*
- Qui découpe le document en scènes et en événements ? La v2 ne le dit pas : la dramaturgie « propose la structure », l'écriture « conserve ». Il faut un **ancrage** de chaque événement sur un passage du document (positions de début et de fin), sinon « fourni, auteur » sera collé sur une **paraphrase** du LLM, ce qui est une fausse provenance.
- La vérification mot pour mot des répliques est faisable en code (recherche dans `documents_auteur`) : bon point.
- « Chaque écart est une proposition » : sur un texte de 30 pages, c'est un mur de propositions. Il faut un regroupement par séquence (R&D 05 §6 : avertissements proportionnés).

**2. Écailles nacrées** — *tient, avec deux trous.*
- La retraduction complète des gros plans change tout le prompt (§2.3 ci-dessus). Garder la retouche minimale.
- Un clip enchaîné (`suite`) refait casse le raccord du suivant : c'est signalé (l.268), d'accord. Le mot « variante » mélange variante C13 et variante d'état (l.106, l.300) : à séparer dans le `GLOSSARY.md`.

**3. Travelling de 25 s** — *repose sur un moteur qui n'existe pas encore.*
- « Continuation par latent » relève du chantier « latents/chaîne », marqué futur et « à ne pas lancer sans demande » [NOTE mémoire]. Les graphes `_suite` sont « non testés en réel » (`J` §2).
- Le profil réaliste de la tranche est donc « sans continuation » : la planification remonte, et sans objectif personne ne tranche (§2.3).
- « Au montage, c'est un plan » : l'unité de `montage_entrees` n'est pas définie. Un plan de 25 s couvre 3 clips ; un clip à prises internes couvre plusieurs plans. Il faut des entrées de la forme (prise, début, fin) rattachées à un plan, et **réécrire la règle « Deux ordres » de `CLAUDE.md`**, ce que la v2 doit signaler, comme le demande `CLAUDE.md` (« Décisions d'architecture »).

**4. Le médaillon gardé** — *muet sur le récit.*
- Les plans des scènes suivantes sont bien « à réexaminer ».
- Mais la **prose** des scènes suivantes (« elle serre la place vide du médaillon ») ne l'est pas : §2.3 ne suit aucune dépendance du récit.
- « Les prises sans la fille restent valides » suppose que chaque plan liste ses participants : à ajouter au contrat du découpage.

**5. Révélation à la fin** — *contradiction d'ordre.*
- « Événement 42 » ne peut pas être écrit par la dramaturgie, qui précède l'écriture. Et une réécriture de scène renumérote les événements (§0-6).
- Intention et fait sont à séparer, voir §2.1-2.
- Le seul garde-fou réel est l'évaluation narrative « à la demande », sur tout le film, donc limitée par le contexte (§3.2).

**6. « Fabrique la scène 3 », puis « termine le film »** — *tient, mais le résolveur est surdimensionné et sous-spécifié.*
- Les sorties LLM changent ce qui est nécessaire ensuite : le découpage introduit un accessoire, donc une identité, des images, une adoption. Le plan d'opérations ne peut donc pas être calculé d'avance. Il faut une **résolution incrémentale** après chaque opération, et un budget affiché qui reste une **estimation** (médianes × opérations connues).
- La v2 ne dit pas si un blocage local (un clip en échec) arrête tout le film ou seulement sa branche. Pour un passage de nuit, il faut **continuer les branches indépendantes** et lister les blocages au matin.

### 4.2 Scénarios ajoutés

**A. L'auteur retouche un plan à la main, puis demande « termine le film »** — *casse (gravité bloquante, §0-1).*
- Le plan n'a ni provenance ni autorité (§2.2 l.120). Le découpage tourne par scène.
- Si la scène est « à réexaminer » pour une autre raison, sa nouvelle sortie remplace le plan retouché sous la délégation « réalisation applique » (V2).
- Même problème pour une instruction retouchée dans la vue technique.

Correction : provenance et autorité sur **toute** connaissance que l'auteur peut toucher. Toute mission reçoit les éléments « auteur » de son périmètre comme **entrées figées**, avec un contrôle bloquant « repris tels quels » (généralisation de la règle des répliques mot pour mot).

**B. Une scène sans aucun personnage** (paysage, objet) — *tient.*
- Le découpage reçoit le lieu, des états vides, pas d'identité de personnage.
- Le traducteur produit des `subject_definitions` à partir du lieu.
- Seul accroc : l'étape fixe « personnage et lieu principaux d'abord » (§4 l.185) ne doit pas bloquer le résolveur pour un film sans personnage principal (P13).

**C. Film sans dialogue avec voix off** — *casse.*
- Le contrôle bloquant « pas de dialogue si "sans dialogue" » (§3.2 l.169) rejettera une narration.
- Le cadre (4 choix) ne distingue ni voix off ni langue de narration.
- L'enveloppe `repliques` n'a pas d'attribut in/off.
- Le format H3 a pourtant sa forme pour la voix off (`I` §3a : clause « sans mouvement des lèvres »).

Il faut soit un choix explicite au cadre, soit une connaissance de vision (« narration en voix off »), qui lève l'interdit pour ce seul locuteur.

**D. Échec répété du moteur** (ComfyUI qui expire ou échoue en mémoire, traducteur qui échoue deux tours) — *partiellement muet.*
- Le traducteur échoue explicitement : bien.
- Le rendu vidéo : la v2 réutilise la boucle (« rejeu borné »), mais D9 (pas d'interruption ComfyUI au délai, `worker/index.ts:300-303`) doit être corrigé dans la brique adaptée, pas hérité.
- Le diagnostic n'existe que sur signalement de l'auteur (l.74). Un échec **technique** répété n'est donc classé par personne. Il faut une classification en code des échecs d'exécution (délai, mémoire, sortie absente, refus d'instruction), avec des reprises distinctes.

**E. Flash-back** — *casse le calcul des états* (§2.2) : la petite fille porte le médaillon dans un souvenir placé après la perte.

---

## 5. Sur-ingénierie et sous-ingénierie

### 5.1 Ce qui peut être plus simple sans trahir la R&D

| Élément | Proposition |
|---|---|
| Résolveur générique (7 cibles × 5 points d'arrivée, §6.3) | **Recettes par cible**, comme les `demandes` actuelles (`J` §3) : scène → découpage → planification → traductions → images → aperçus. Re-résolution après chaque étape. O04 demande des prérequis reconnus, pas un chaînage arrière générique. |
| 32 tables indicatives (§2.1) | Pour la tranche : `sequences` = champ de `scenes` ; `relations` = caractéristiques de type « relation » ; `observations` = champs de la prise ; `intentions_scene` = champ de la scène côté réalisation ; `changements` à fusionner avec `propositions_changements`. |
| `dependances` + révisions + garde | À garder, mais **alimentés automatiquement par le constructeur de dossier** (§2.6). |
| Mission « Consolidation du monde » (LLM) | Code seul + questions (§2.3). |
| Mission « Orientation d'une demande » | Hors tranche : la conversation globale vient après. |
| Direction artistique « prescriptive puis descriptive » | Une seule passe dans la tranche ; la forme descriptive après le banc. |

### 5.2 Ce qui manque pour que la tranche soit réalisable

1. **Contrats concrets** des missions de la tranche (écriture, découpage, traduction, observation) : schéma JSON de l'enveloppe d'événement, du plan (avec participants), de l'instruction (avec seed).
2. **Profil de capacités MiniMax H3** écrit : durée 4-10 s, grille 17k+5, 24 i/s, 0,4 MP, 6 images, continuation = aucune dans la tranche. La v1 l'avait (§5.5).
3. **Algorithme de planification** plans → clips : regroupement par lieu, continuité et transition ; durées sur la grille ; seuil de remontée.
4. **Forme des changements d'état** et ordre diégétique.
5. **Identité stable des événements** à travers les réécritures, ou acceptation explicite de « toute réécriture rend la scène entière à réexaminer ».
6. **Politique de dossier** et budget par mission (§3.2).
7. **Unité du montage** (§4.1-3).
8. **Interface minimale** de la tranche : adopter une image, voir et retenir une prise. Elle n'est pas listée ; or le banc H1 exige des votes vidéo.
9. **Traces de référence** : réglages effectifs, commit, première réponse conservée (v1 §5.6, `C` §5). La v2 n'en dit rien.
10. **Point d'entrée de la tranche** : partir d'un **scénario fourni** (`documents_auteur`), pas de l'entretien. Sinon il faut reconstruire l'entretien, adapté et lourd (`J` §3, ≈ 1 900 lignes), avant la première mesure. Cela teste aussi le scénario 1.

---

## 6. Stratégie de reconstruction

### 6.1 Risques

- **Socle avant preuve.** L'ordre « 1. socle, 2. tranche, 3. bancs » (§11 l.387-389) construit l'intégration, les révisions et les contrats génériques avant de savoir si le découpage et le traducteur tiennent. **Réordonner** :
  - **0** : prototypes H1 et H2 **dans le labo** (branche `labo-qualite`), sur la matière actuelle de 264 et 269. On y essaie un skill de découpage, un traducteur minimal (avec `validate()` du paquet comme instrument) et le bras C (sortie du découpage passée à `scripts/h3ir/compiler.py`). Ni schéma ni socle.
  - **1** : tranche **mince**, avec seulement les tables qu'elle touche.
  - **2** : socle généralisé.

  Le bras C n'oblige alors pas à bâtir sur la branche un adaptateur Open H3 IR, c'est-à-dire précisément le couplage qu'on retire.
- **Branche longue sans borne.** `Z` §4.5 demandait un budget global et un point d'étape ; la v2 dit « à contenir par une tranche » (§9 l.355) sans durée ni critère d'abandon. Il faut une borne (nombre de séances) et une **issue écrite d'avance** si la tranche échoue.
- **Piège de migration** [CODE `Z` §1-14, `drizzle-orm/pg-core/dialect.js:62`]. Une migration n'est jouée que si la dernière date en base est antérieure à la sienne. Si la nouvelle chaîne (datée de maintenant) vise par erreur une base qui contient l'ancien journal (dernière entrée au 2026-12-13), **elle est sautée en silence**. Il faut une base **nommée différemment** (pas seulement « séparée ») et une assertion au démarrage (table de version du noyau présente).
- **Un seul ComfyUI** [CODE `J` §6-2, §7].
  - « Pas en même temps » (§11 l.384) ne suffit pas. Le worker retrouve ses sorties par préfixe `cadence_p<id>_r<n>` (`worker/index.ts:226`) et les identifiants se recouvrent entre les deux bases : la reprise (`worker/resume.ts`) peut ramasser la sortie de l'autre environnement. Il faut un **préfixe d'environnement**, même en alternance.
  - Si la prod (`main`, Watchtower) utilise la même machine GPU distante [NOTE mémoire], « pas en même temps » veut dire **arrêter le worker de prod** pendant chaque séance de la branche. C'est une contrainte d'usage à dire à l'auteur.
- **Données et corpus.** V1 dit « ne pas importer ». Mais la tranche et H1 utilisent 264 et 269, qui vivent dans l'ancienne base : il faut au moins une **saisie manuelle** de leur matière comme scénario fourni (ce qui sert aussi de test du scénario 1). Et « sauvegarde consultable » veut dire garder un **tag d'image** de l'ancienne application, son compose, sa base et son `MEDIA_ROOT` : à écrire.

### 6.2 Conditions de bascule à ajouter

1. **Liste de parité fonctionnelle**, établie maintenant depuis `preuves/E` : chaque geste actuel est soit présent, soit retiré **avec l'accord de l'auteur**.
2. H1 et H2 au seuil fixé par l'auteur (voir §7).
3. Un film court complet produit sur la branche, du scénario à l'export.
4. Les règles de `CLAUDE.md` réécrites (deux ordres, sens de `plans`, déterminisme et seed).
5. Une restauration de l'ancienne application vérifiée.

### 6.3 Ce qui manque avant d'écrire le plan de migration

Réponses aux arbitrages du §7 ci-dessous ; contrats et profil de la tranche (§5.2) ; issue en cas d'échec de H1 ; liste de parité ; budget de la branche ; protocole d'alternance des workers ; choix du corpus de la tranche **avec dialogue**.

---

## 7. Arbitrages V1-V7

| # | Avis |
|---|---|
| V1 projets existants | Bien posé. À compléter : saisie du corpus de banc ; ancienne application gardée exécutable (tag, base, médias). |
| V2 délégations par défaut | Bien posé, mais **incomplet** : ajouter « ce que l'auteur a retenu ou retouché devient autorité auteur, sur tous les domaines » (§0-1). Résoudre aussi la contradiction avec §1.1 l.60 (récit « propose le reste »). |
| V3 granularité du récit | **Pas une question pour l'auteur** : c'est l'objet de H2 et H9. La recommandation « par action ou réplique » est risquée (§3.2). Décider par défaut « temps forts de la scène », et laisser H2 trancher. |
| V4 correctifs sur `main` | **Ne mérite pas l'auteur** : D1 et C13 sont des défauts qui abîment ses films (`Z` §6.2). Les corriger va de soi ; seul le volume de temps détourné de la branche se discute. |
| V5 langue des tables | **Ne mérite pas l'auteur** : `CLAUDE.md` tranche déjà (français). À ranger en « Décidé par défaut », contestable d'un mot. |
| V6 géographie | Défaut raisonnable : « Décidé par défaut ». |
| V7 voix | Défaut raisonnable : « Décidé par défaut ». |

**Arbitrages manquants, qui méritent l'auteur** :

1. **Seuil de H1 et issue en cas d'échec.** La règle actuelle (`I` §7 : retrait si B ≥ A sur une scène sur deux) admet une perte. Vu la crainte de régression, l'auteur doit choisir entre « parité exigée » et « retrait quoi qu'il arrive ». Il doit aussi choisir, **d'avance**, la suite si H1 échoue deux fois. Exemple : adaptateur Open H3 IR **temporaire** derrière l'interface moteur, avec condition de retrait. C'est permis par sa propre précision sur les compatibilités temporaires, mais contraire à l'orientation, donc à lui de trancher.
2. **Budget et borne de la branche**, et usage de `main` pendant ce temps (le film de 10 min [NOTE] se fait-il sur l'ancien noyau ?).
3. **Budget de contexte** pour une matière longue : résumé montré, découpage par séquence, autre modèle, refus (`Z` §6.1-3, toujours ouvert).
4. **Évaluation croisée** : la garder dans les bancs (accord C) ou la réduire au vote de l'auteur, avec la raison (`04` §6).
5. **Liste de parité** : quels gestes actuels l'auteur accepte de perdre à la bascule.
6. **Voix off et narration** dans le cadre.

---

## 8. Limites

- Aucune exécution ; les comptes d'appels et les tailles de dossier sont des estimations [HYPOTHÈSE] tirées des preuves B, G, I et de la taille des fichiers du paquet.
- Le paquet Open H3 IR a été lu en partie (`compile.py:270-549`, tailles des fichiers et des consignes) ; le nombre de lignes à porter est un ordre de grandeur.
- La mémoire de l'auteur (chantier latents gelé, machine GPU partagée, film de 10 min) est citée comme [NOTE], non vérifiée.
- `labo/` et les preuves A, C à H n'ont été relus que là où ils servaient un verdict.
