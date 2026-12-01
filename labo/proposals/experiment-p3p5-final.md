# Expérience P3+P5 — la chaîne Cadence complète contre `main`

Refonte des fondations, fin de phase 1 : `audit/claude/03-feuille-de-route.md`, révision du 2026-11-30.

**Écrite avant tout appel et tout rendu**, pendant la nuit autonome du 2026-11-30. Les choix marqués « défaut » sont réversibles et repris dans le [rapport de nuit](../handoff/12-rapport-nuit.md).

> **Avant de voter, ne lis pas la section « Résultats » plus bas** : elle dit ce que contient chaque bras.

## Question

La chaîne Cadence complète vaut-elle `main` (Open H3 IR) sur le film 264 ? Le verdict conditionne le retrait d'Open H3 IR.

## Bras

| Bras | Texte | Rendus |
|---|---|---|
| A | `main` : les fiches de plans de l'app (jeu figé `plans-264-259`, plans 1379 à 1390) | selon la page (voir ci-dessous) |
| B | écriture P4 → vision de réalisation (P5) → découpage P2 → planification par le code → traducteur P1 | rendus cette nuit |

Les deux bras partent du même récit (le traitement de 264, jeu `duration-259-261-264`), des mêmes 11 images de référence, de la même musique, et visent les mêmes durées de scène : **15, 40 et 58 s** (celles des plans de l'app).

### Deux pages pour un seul duel

Les rendus de `main` datent du 18/11. Le même prompt avec la même seed ne donne plus la même vidéo (vérifié sur 1379 : PSNR 20 dB entre le rendu d'origine et le re-rendu du 30/11). Cause probable, non isolée : l'encodeur de texte vidéo a changé le 23/11 (`3ab8691`).

| Page | Bras A | Ce qu'elle mesure |
|---|---|---|
| **« même pipeline »** (recommandée) | les 12 prompts de `main`, re-rendus cette nuit, mêmes seeds, continuations comprises | la chaîne de texte seule |
| « rendus d'origine » (prévue par la passation) | les 12 rendus existants de `main` | `main` tel qu'il a produit le film, ancien encodeur compris |

**Tu n'en joues qu'une.** La recommandée évite qu'un écart vienne de l'encodeur.

Les plans 1382, 1383, 1388 et 1389 sont des « suite » : leur rendu prolonge le latent du clip précédent. Le re-rendu de A fait de même. Le bras B n'a pas de continuation (profil de la tranche).

## La vision de réalisation (P5)

Une mission, un appel par film, avec réflexion (défaut) : `labo/proposals/vision-realisation/`.

- **Elle lit** : le cadre, le propos du film, et pour chaque scène son titre, sa fonction, son résumé, son ambiance, sa durée et les mots de l'auteur. Pas la prose.
- **Elle rend** : un parti pris (2 à 3 phrases), 2 à 4 fils qui relient les plans, et pour chaque scène une phrase de rythme, une de caméra, une de son.
- **Le découpage la reçoit** et l'applique sans ajouter d'événement ni passer outre ses propres règles.

Pas de bras « sans vision » (fusion décidée de P3 et P5).

## Choix entre répétitions (fixés d'avance, faits sur le texte)

| Étape | Répétitions | Critères, dans l'ordre ; à égalité, r1 |
|---|---|---|
| écriture | 2 chaînes entières | aucun bloquant ; chaque événement visible dans un temps ; durées à ±20 % ; mots de l'auteur suivis (ton aventureux de la scène 2) |
| vision | 1 | prise telle quelle, sauf bloquant |
| découpage | 2 par scène | aucun bloquant ; chaque événement montré, aucun ajouté ; durée à ±20 % ; aucune caméra contraire à l'intention (destination cadrée) ; moins de clips |
| traduction | 1 | conforme, première réponse corrigée par le code |

Un rendu par clip. Une panne technique se relance une fois et se signale ; un résultat décevant se garde.

## Règle de décision (proposée, à confirmer avant de jouer)

Duel à l'aveugle, 3 scènes jouées d'un bout à l'autre, une question : « Laquelle gardes-tu ? ».

C'est la recommandation de l'arbitrage A (doc 02 §12), étendue aux 3 scènes :

- **Cadence vaut `main`** s'il gagne ou fait égalité sur **chacune des 3 scènes**, sans défaut de format visible (sujets confondus, texte parasite, prise manquante).
- « Aucune » compte comme une égalité. « Je passe » laisse la scène non jugée : pas de verdict.
- **Sinon** : diagnostic scène par scène (écriture, vision, découpage ou traduction). Aucun re-rendu sans toi ; une dérogation reste possible, comme pour P2.

## À surveiller

- Chaque événement visible, et le ton demandé (P4).
- Le découpage signale les contradictions au lieu de les réparer (P2).
- La scène 3 : 1387 à 1390 portent la fresque et le titre à l'écran.

## Budget

Environ 30 clips (12 pour A re-rendu, 15 à 18 pour B), à 3 min : **environ 1 h 30 de GPU**, et moins de 20 min de LLM.

## Résultats

Nuit du 2026-11-30, modèle `qwen3.8-27b-swift1.5-mtp-thinking-m`, commit `719f6d1`.

### Texte du bras B

| Étape | Essai (`labo/runs/`) | Appels | Bloquants | Renvois | Retenu |
|---|---|---|---|---|---|
| écriture | `p3p5-chaines-2026-11-30-23-05-54.json` | 6 | 0 | 3 | **r1** : r2 perd l'événement du titre à l'écran |
| vision | `2026-11-30-23-06-20-vision-realisation-p3p5-vision` | 1 | 0 | 0 | prise telle quelle |
| découpage | `2026-11-30-23-06-53-decoupage-p3p5-decoupage` | 6 | 0 | 0 | **r1 partout** (égalité sur les critères) ; 2, 6 et 7 clips |
| traduction | `2026-11-30-23-17-15-h3-traducteur-p3p5-traduction` | 15 | 0 | 0 | 15 conformes (correction des chevrons appliquée aux 15) |

**Ce qui tient.**
- Tous les événements sont montrés, les durées de scène sont exactes (15, 40, 58 s).
- Les deux découpages de la scène 3 **signalent une contradiction** de l'écriture (le pinceau posé, puis tenu) sans la réparer.
- La caméra bouge avec une intention ; les marches sont filmées de dos ou de côté.

**Défauts vus sur le texte avant rendu, non corrigés** (corriger B après coup aurait faussé le duel) :

| Défaut | Étage | Risque visible |
|---|---|---|
| le clip final demande « le titre du film » sans en donner les mots | écriture (le titre du film ne passe pas dans la prose) | **lettres inventées à l'écran** (B scène 3, dernier clip) |
| la fresque terminée garde l'image du mur **effacé** (`DEC_mur_de_pierre_aux_fresques`) ; r2 prenait le mur peint | découpage (état du décor) | fresque mal rendue ou absente (B scène 3) |
| l'ambiance de toute la scène 3 (trois lieux) est répétée dans chaque clip | planification par le code (ambiance par scène) | lumière ou décor parasites |
| « le bâton à la main » sur le rocher, repris de la clairière | écriture | accessoire sans cause |
| un temps de **0 s** porte le titre | écriture, contrôle manquant | aucun ici : le découpage lui a donné sa place |
| la consolidation signale deux fois un pinceau « laissé » dans la clairière, alors qu'il est rangé dans le sac | consolidation (`world.ts`) | faux positifs |
| descriptions du traducteur de 106 à 215 mots (guide : 350 à 500) | traducteur (signal) | non prouvé |

### Rendus

Essai `labo/runs/2026-11-30-23-19-30-rendu-p3p5` : **27 clips sur 27**, 1 h 14 de GPU, aucune panne ni relance. Contrôle technique : pistes vidéo et son présentes, aucune image noire ni silence prolongé. Claude n'a pas regardé les vidéos du duel.

| Scène | A (re-rendu) | B |
|---|---|---|
| 1 | 15,3 s, 2 clips | 15,3 s, 2 clips |
| 2 | 38,7 s, 4 clips dont 2 « suite » | 41,6 s, 6 clips |
| 3 | 57,5 s, 6 clips dont 2 « suite » | 59,5 s, 7 clips |

**Déterminisme confirmé sur le pipeline actuel** : le plan 1379 re-rendu cette nuit est identique au pixel près au re-rendu du 30/11 en journée (PSNR infini), contre 20 dB face au rendu d'origine du 18/11.

### Duel

Joué par l'auteur le 2026-12-01 sur la page **« même pipeline »**, la règle telle que proposée ci-dessus.

| Scène | Choix | Ce que l'auteur en dit (résumé) |
|---|---|---|
| 1 | **A** | A est cohérente ; dans B, la peintre sort de l'eau puis ne fait plus rien |
| 2 | égalité | les deux se gardent : A a plus de liant, B montre mieux le décor |
| 3 | **A** | de peu ; les plans et les transitions de B n'ont pas de logique entre eux |

**Verdict : la chaîne Cadence ne vaut pas encore `main`** (0 victoire, 1 égalité, 2 défaites). Open H3 IR reste (ADR 0001).

### Diagnostic

Fait après le vote, sur les textes et quelques images extraites des clips. Sans GPU ni LLM.

| Constat | Scène | Étage | Preuve | Solidité |
|---|---|---|---|---|
| le mur à fresques surgit en fin de clip, hors de son lieu | 3 | **planification par le code** : l'ambiance de toute la scène, qui nomme les trois lieux, part dans chaque clip | les 3 premiers clips de B finissent sur ce mur, et leur prompt le nomme | forte. `main` fait de même sur son premier clip (plan 1385), dont le prompt nomme aussi le mur |
| la peintre émerge de l'eau | 1 | **écriture** : elle ajoute une sortie de l'eau que l'événement (mettre pied à terre) ne dit pas | texte écrit, découpage, prompt et image concordent | forte ; aucun contrôle ne le voit (événements en texte libre, ADR 0004) |
| des plans longs et uniques : elle « ne fait rien après » ; peu de liant | 1, et probablement 3 | **découpage** (ou la vision) | B : 15 clips, **15 plans**, 7,8 s par plan ; A : 12 clips, 35 plans, 3,2 s par plan. Scène 1 : les gestes sont faits vers 3 s, puis image tenue | le fait est certain ; **la cause n'est pas isolée** (la vision demande des plans larges, lents et contemplatifs) |
| des lettres inventées en guise de titre | 3 | écriture puis découpage : les mots du titre ne passent pas | dernier clip de B | forte ; défaut de format, prévu avant rendu. L'auteur ne le cite pas |

Les défauts 1 et 4 figuraient dans la liste établie avant rendu. Les défauts 2 et 3 n'y étaient pas.

**Ce que le duel ne dit pas** : l'apport de la vision seule ; la valeur de la chaîne une fois ces défauts corrigés.

**Aucune correction ni re-rendu sans l'auteur** (règle de décision).
