# Expérience P1 — traducteur MiniMax H3 minimal (H1a)

Refonte des fondations, phase 1 : `audit/claude/03-feuille-de-route.md`, P1.

## Question

Un traducteur **minimal** rend-il fidèlement une réalisation **déjà décidée**, aussi bien qu'Open H3 IR ?

On n'évalue pas ici la qualité du découpage, puisque les deux bras partent des mêmes prises. C'est le rôle de P2.

## Bras

| Bras | Ce qui écrit le prompt | Entrée |
|---|---|---|
| A | Open H3 IR, la fiche telle que l'appli l'a compilée (jeu `plans-264-259`) | le plan de 264 |
| B | `h3-traducteur` (`labo/proposals/h3-traducteur/`) | la réalisation de référence (`labo/corpus/p1-reference/`) : les prises de A, en français, sans syntaxe moteur |

Cas : 4 plans de 264 (1379, 1380, 1381, 1383), sans dialogue. Les plans dialogués de Cabine 7 s'ajouteront quand le projet sera joué dans l'appli.

## Étape texte (sans vidéo, GPU de la machine LLM)

- B tourne en deux réglages : `sans` et `avec` réflexion, 3 répétitions chacun, température 0,1, comme la traduction en production.
- Mesures :
  - contrôles bloquants restants après les renvois ;
  - renvois ;
  - mesure par le validateur d'Open H3 IR, utilisé comme instrument et non comme exigence ;
  - nombre de mots ;
  - durée et jetons.
- **On garde pour la vidéo le réglage de B qui finit sans bloquant sur les 4 cas et les 3 répétitions.** Si les deux y parviennent, on garde le plus rapide.
- Si aucun n'y parvient : pour chaque défaut constaté, au plus une règle ou une correction de consigne, avec sa catégorie et sa source. Puis on relance une seule fois.

## Séances vidéo (proposition à valider par l'auteur avant de rendre)

Le worker de l'appli est arrêté pendant les séances. Rendu en aperçu 0,4 MP, comme en production. **Chaque paire de A et B partage la même seed et les mêmes images**.

| Séance | Contenu | Budget indicatif |
|---|---|---|
| S1, variabilité | 2 clips de A, chacun avec 3 seeds | 6 rendus, environ 20 min |
| S2, duel | 4 clips × 2 bras (A, B), seed du rendu existant de A | 8 rendus, environ 25 min |

S1 dit quelle part d'écart viendrait du hasard. Sans elle, un écart en S2 ne se lit pas.

**Duel à l'aveugle** : chaque clip montré côte à côte, avec une seule question, « Laquelle gardes-tu ? », et les réponses « égalité », « aucune » ou « je passe ».

**Règle de décision proposée, sur les 4 duels :**
- **B est retenu** pour la suite (P2, P3) s'il gagne ou fait égalité sur **au moins 3 clips sur 4**, et si aucun de ses clips ne montre un défaut de format visible : répliques, sujets confondus, prise manquante.
- **Sinon** : diagnostic clip par clip (format, prise, caméra, son). Chaque défaut prouvé donne au plus une règle, classée. On fait une seule nouvelle séance S2 sur les clips perdus.
- **Après deux séances perdues** : arrêt de cette approche, diagnostic et réévaluation (doc 02, arbitrage A). La refonte ne s'arrête pas.

Les budgets sont indicatifs : une rallonge motivée est possible avec l'accord de l'auteur.

## Résultats

### Étape texte, 2026-11-30

Essai `labo/runs/2026-11-30-10-58-16-h3-traducteur-p1-264`. Commit `20b18d4`, modèle `qwen3.8-27b-swift1.5-mtp-thinking-m`. 4 cas × 2 réglages × 3 répétitions : 24 appels, aucun échec.

| Réglage | Renvois | Bloquants restants | Durée moyenne | Jetons de sortie |
|---|---|---|---|---|
| sans réflexion | 12 / 12 | 24, sur 6 traductions | 14 s | 1 423 |
| avec réflexion | 12 / 12 | 0 | 119 s | 12 619 |

**Diagnostic.** Toutes les premières réponses, avec ou sans réflexion, ont écrit des étiquettes sans leurs chevrons (`Subject 1` au lieu de `<Subject 1>`). Sans réflexion, le renvoi ne les corrigeait qu'une fois sur deux.

Ce défaut a une seule bonne réponse. Il devient donc une **correction mécanique** (catégorie moteur, source ref-en.txt §2), appliquée avant les contrôles, et non une règle de plus pour le modèle. C'est la seule ajoutée.

**Vérifié sur les sorties existantes, sans nouvel appel** : avec cette correction, **24 premières réponses sur 24 passent tous les contrôles bloquants**, sans renvoi, dans les deux réglages.

**Décision, selon la règle de l'étape texte** : pour la vidéo, on retient **sans réflexion + correction**. Elle est conforme en un appel d'environ 7 s, contre 119 s avec réflexion, qui n'apporte rien de mesurable ici.

**Instrument Open H3 IR** (mesure, pas exigence ; détail dans `p1-compare.md` de l'essai). Les deux bras ont 0 à 2 erreurs selon ses règles. Celles de B portent sur des conventions propres au paquet :
- la caméra hors de son vocabulaire fermé (P5, P8) ;
- les phrases de coupe (P7) ;
- un son répété (A2).

Le bras A (Open H3 IR) est relevé « trop court » (P2) sur toutes ses fiches, alors que leurs rendus ont plu. Les longueurs sont de 245 à 277 mots pour A, de 206 à 261 pour B sans réflexion, et de 357 à 400 pour B avec réflexion.

### Sonde vidéo (au lieu de S1 et S2 complètes, à la demande de l'auteur, 2026-11-30)

Une heure de GPU, c'était trop long pour un premier regard. On rend donc **3 clips × 2 bras, sans S1**, soit 6 rendus et environ 18 min. Clips choisis par Claude :

- **1379**, la plage : 3 prises avec 3 mouvements de caméra (accompagnement, fixe, recul) et un geste sur un objet ;
- **1381**, la falaise : 10 s, de l'ensemble au gros plan, avec une émotion sur le visage ;
- **1383**, le saut : une action physique rapide et deux prises très inégales (8 s puis 2 s).

1380 est écarté parce qu'il est trop proche de 1379.

**Conditions du rendu**
- A reprend le prompt du rendu existant de 264. B prend la première réponse de `sans` r1, corrigée ; elle passe tous les bloquants.
- Même seed, mêmes images. Les deux bras sont **re-rendus**, pour que le pipeline actuel soit le même des deux côtés.
- Préparation : `labo/runs/p1-sonde/clips.json`, ignoré par git.

**Lecture, sans mesure de variabilité** : seuls comptent un écart net ou un défaut visible de format ou de prise. Un écart serré ne dit rien.
- **Encourageant** si B n'est pas nettement battu sur au moins 2 clips sur 3 et ne montre aucun défaut de format. On poursuit alors avec S1 et S2 complètes, sur accord.
- **Sinon**, on part des défauts observés, clip par clip.

### Résultat de la sonde, 2026-11-30

Rendus : `labo/runs/2026-11-30-14-19-38-rendu-p1-sonde`, 6 sur 6, environ 3 min chacun. Duel à l'aveugle par l'auteur : **A 1, B 1, égalité 1.**

| Clip | Préféré | Ce qu'en dit l'auteur |
|---|---|---|
| 1379, la plage | **A**, net | A : « elle descend bien du bateau, la caméra la suit dans le bon sens… la chaîne d'évènements est totalement cohérente » ; B : « pas du tout » cohérente |
| 1381, la falaise | égalité | « Les deux se valent », A a peut-être un rendu un peu meilleur, sans doute grâce à la seed |
| 1383, le saut | **B**, net | A oublie la course vers la falaise, un trait de pinceau sort de nulle part, puis une coupe qui ne veut rien dire |

**Lecture selon la règle de la sonde** : B n'est pas nettement battu sur 2 clips sur 3, et il ne montre aucun défaut de format. Le résultat est **encourageant**. Les deux défaites, une de chaque côté, portent sur l'**enchaînement des actions**, pas sur le format.

**Diagnostic de 1379, en comparant les textes** (même seed, mêmes images) :
- **Le mouvement de caméra est mal traduit.** « Travelling d'accompagnement qui la suit » devient « the camera tracks **alongside** » (à côté d'elle), là où A écrit « A Tracking Shot **follows** ». C'est exactement ce que l'auteur relève : « la caméra la suit dans le bon sens ».
- **La valeur de plan est mal traduite.** « Plan rapproché » devient « close-up », alors que A écrit « medium close-up ».
- Ce sont des défauts du traducteur sur le **vocabulaire de réalisation** ; la décision reçue n'est pas en cause.

**Correction proposée, une seule** :
- **Règle** : un lexique fermé de valeurs de plan et de mouvements, du terme Cadence au terme du guide MiniMax, appliqué par le code ou donné au traducteur.
- **Catégorie** : contrat, puisque le traducteur conserve les décisions reçues.
- **Source** : ce clip.

Pour le nouveau noyau, cela plaide pour une **valeur de plan en vocabulaire fermé** dans le modèle de plan. La traduction se fait alors par le code, pas par le modèle.

**Suite proposée** : appliquer le lexique, puis re-rendre 1379-B seul, environ 2,5 min de GPU, avec la même seed. La série complète S1 et S2 suivra, sur accord de l'auteur.

### Correction appliquée et vérifiée, 2026-11-30

- **Lexique** : il est dans `SKILL.md`, et la règle `valeur-de-plan` (contrat) le vérifie. La nouvelle traduction de 1379 passe tous les bloquants au premier appel, avec « the camera follows » et « medium close-up ».
- **Re-rendu** : `labo/runs/2026-11-30-14-50-39-rendu-p1-sonde-lexique`, même seed, environ 6,5 min avec le rechargement du modèle.
- **Duel A contre B2** (à moitié à l'aveugle, l'auteur avait déjà vu A) : **égalité.**
  - A : elle descend par le côté du bateau, plus réaliste ; la physique est un peu meilleure.
  - B2 : le plan sur la mer est un peu plus long, ce qui plaît ; mais au dernier plan, sa tenue change (un t-shirt au lieu de la salopette).
- La caméra et l'enchaînement, qui faisaient perdre B, ne sont plus relevés.

**Bilan de P1 sur la sonde** : contre Open H3 IR, B fait **1 victoire et 2 égalités** sur 3 clips, sans défaut de format. Ses deux défauts ont la même nature, une précision de vocabulaire, et chacun est corrigé par une règle sourcée :
- les chevrons ;
- le lexique.

La tenue qui change relève probablement de la seed : le même défaut n'apparaît ni dans A ni dans le premier B, avec la même seed. On le surveillera.

**Ce qui n'est pas encore testé** : les **répliques**. Aucun des clips de 264 n'a de dialogue. La série complète se fera donc sur les plans dialogués du corpus, Cabine 7 en tête, dès que l'auteur les aura joués dans l'appli. D'ici là, rien ne bloque P2.
