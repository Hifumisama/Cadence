# Expérience P2 — découpage de scène (H1b)

Refonte des fondations, phase 1 : `audit/claude/03-feuille-de-route.md`, P2.

## Question

À partir d'une scène écrite, le **découpage Cadence**, suivi de la **planification des clips par le code**, produit-il d'aussi bons plans que les choix de prises d'Open H3 IR ?

Les deux bras passent par **le même traducteur (P1)**, réglé sans réflexion et avec ses deux corrections (chevrons, lexique). L'écart mesuré vient donc du découpage seul.

## Ce qui est construit (sans GPU)

| Pièce | Où | Rôle |
|---|---|---|
| skill `decoupage` | `labo/proposals/decoupage/` | Il reçoit la scène écrite, le cadre, les identités (codes) et le profil du moteur. Il rend des **plans** : lieu, sujets, valeur et angle tirés du **vocabulaire fermé**, mouvement, durée, raccord (`continu` ou `ellipse`), action visible, son, répliques mot pour mot. Il ne fait pas de clips. |
| contrôles | `labo/src/missions/decoupage.ts` | **Contrat** : identités connues, vocabulaire fermé, chaque réplique dite une seule fois, mot pour mot et dans l'ordre. **Matériel** : aucun plan plus long qu'un clip, le profil de la tranche n'ayant pas de continuation. **Signaux** : plan de moins de 1,2 s, scène à plus de 20 % de sa durée visée. |
| planification | `planClips` | **Code pur** (doc 02, §4). Un nouveau clip commence à une ellipse, à un changement de lieu, ou quand le plan suivant ferait déborder les 10 s. Un clip trop court est allongé à 4 s. Les images sont numérotées dans l'ordre : sujets, puis lieu. |
| lexique | `labo/src/missions/lexicon.ts` | Le même vocabulaire pour le découpage, qui le choisit, et pour le traducteur, qui le rend. |
| jeux et commandes | `labo/src/p2.ts` | `p2-dataset`, `p2-traductions`, `p2-rendus` |

## Cas (`p2-decoupage`)

| Cas | Scène | Durée visée | Bras A (Open H3 IR) |
|---|---|---|---|
| 264-s1 | Pied à terre sur l'île | 15 s | clips 1379 et 1380 |
| 264-s2 | La découverte de la falaise | 40 s | clips 1381 à 1384 |
| cabine-7-s1 | Intérieur de la cabine, 4 répliques | 45 s | aucun : étape texte seulement |
| cabine-7-s2 | Le toit, l'avalanche, 4 répliques | 45 s | aucun : étape texte seulement |

**Entrées.**
- **264** : la prose de chaque scène, c'est-à-dire les descriptions des plans de l'appli mises bout à bout en un seul bloc, pour ne pas souffler les coupures de l'appli.
- **Identités de 264** : celles des clips de référence de P1. Les deux bras décrivent donc les personnages et les décors avec les mêmes mots.
- **Bras A** : 1382 et 1384 ont été réécrits à la main depuis leurs fiches, comme 1379 à 1383 pour P1.
- **Cabine 7** : identités écrites par Claude (`labo/corpus/cabine-7/identites.json`). Elles seront remplacées par celles de l'appli quand l'auteur aura joué le film.

## Étapes

1. **Texte** : 4 cas × sans ou avec réflexion × 2 répétitions, soit 16 appels, température 0,7, environ 15 min sur la machine LLM.
   - Mesures : bloquants, renvois, signaux, durée, jetons.
   - Ensuite, lecture par Claude des découpages, faits d'abord : événements perdus ou ajoutés, plans illisibles, caméra sans intention, nombre de clips planifiés.
   - On retient le réglage qui ne laisse aucun bloquant ; à égalité, le plus rapide, sauf défaut de jugement prouvé à la lecture.
2. **Traduction** : les clips A et B de 264, par le traducteur P1. Quelques minutes.
3. **Vidéo**, sur accord de l'auteur, en commençant par une sonde, comme pour P1.
   - **Sonde** : 264-s1, 15 s, soit 2 clips A et environ 2 clips B, environ 12 min de GPU. Un même rang de clip partage la même seed dans les deux bras.
   - **Suite si c'est encourageant** : 264-s2, environ 4 clips × 2, environ 25 min.
   - **Duel à l'aveugle, scène jouée d'un bout à l'autre**, les clips d'un bras mis bout à bout. Une seule question : « Laquelle gardes-tu ? ».

## Règle de décision proposée

- **Le découpage Cadence est retenu** pour P3 s'il gagne ou fait égalité sur les scènes jouées, et si aucune ne montre de défaut de découpage visible : événement perdu, plan illisible, enchaînement incohérent, caméra contraire à l'intention.
- **Sinon** : diagnostic plan par plan (prises, durées, caméra, cohérence). Chaque défaut prouvé donne au plus une règle, classée. On essaie une seule autre forme.

## Résultats

### Étape texte, 2026-11-30

Essai `labo/runs/2026-11-30-15-20-26-decoupage-p2-decoupage`. Commit `d270923`. 16 appels, aucun échec.

| Réglage | Renvois | Bloquants restants | Durée de scène hors cible (> 20 %) | Durée moyenne | Jetons de sortie |
|---|---|---|---|---|---|
| sans réflexion | 5 | 0 | **3 sur 8** (264-s1 : 25 et 23 s pour 15 ; 264-s2 : 50 s pour 40) | 22 s | 2 000 |
| avec réflexion | 2 | 0 | 0 sur 8 | 82 s | 7 100 |

**Les renvois.**
- **5 sur 7 venaient de mon contrôle, pas du modèle.** Le modèle range parmi les sujets un décor visible au fond, par exemple la falaise vue depuis la source. C'est légitime, et cela donne une image de plus au clip. Contrôle corrigé.
- **Les 2 autres sont de vrais défauts :**
  - une identité inventée (`OBJ_cle_commande`, la clé de Marc) : bloquant à juste titre ;
  - des répliques écrites avec les guillemets du scénario autour (« « Vous saviez. » »). Il n'y a qu'une bonne réponse, d'où une **correction mécanique** `repliques-sans-guillemets`, avec sa source.

  Avec la correction du contrôle et celle-ci, il ne reste qu'un seul renvoi sur 16 premières réponses.

**Lecture des découpages (Claude, faits d'abord).**
- **Fidélité : bonne dans les deux réglages.** Événements dans l'ordre, rien d'ajouté, répliques de Cabine 7 toutes dites une seule fois, chacune dans un plan qui montre le locuteur.
  - Sur Cabine 7, sans réflexion, la scène 2 est bien construite : plan large sur l'avalanche, gros plan avec lent rapprochement sur « Vous saviez. », ellipse vers l'intérieur pour la radio.
- **Défauts de jugement, à surveiller en vidéo :**
  - **Caméra presque toujours fixe**, dans les deux réglages. Exemple : la descente du bateau en plan d'ensemble fixe (264-s1, avec réflexion), là où Open H3 IR la suivait en travelling.
  - **Durées uniformes avec réflexion** : 9 plans de 5 s sur Cabine 7 s1, 5/5/5 s sur 264-s1. La durée ne suit pas l'action.
  - **Plans surchargés** : jusqu'à quatre gestes en 5 s (264-s1, avec réflexion, plan 1).
- **Planification par le code** : 264-s2 donne **6 à 8 clips** pour 40 s, contre 4 pour Open H3 IR. Le découpage écrit des plans de 5 à 7 s, et deux plans tiennent rarement dans 10 s. Il en résulte moins de coupes à l'intérieur d'un clip et davantage de rendus. Ce n'est pas un défaut prouvé : c'est à juger en vidéo.

**Réglage retenu : avec réflexion.** C'est le seul qui tient la durée de la scène, ce qui décide du nombre de clips et de la longueur du film. 82 s par scène reste acceptable pour une mission lancée une fois par scène. Les durées uniformes et la caméra fixe sont notées comme défauts candidats, à confirmer en vidéo avant toute règle.

**Sonde vidéo proposée** : 264-s1, découpage `avec` r1, soit 15 s en 2 clips (10 s avec 2 plans, puis 5 s). Bras A : 1379 et 1380, soit 8 s et 7 s. Les seeds sont partagées par rang. 4 rendus, environ 12 min.

### Sonde vidéo, 264-s1, 2026-11-30

**Traductions.** Essai `labo/runs/2026-11-30-15-56-52-h3-traducteur-p2-traduction` : 25 clips, A et B, scènes de 264 et de Cabine 7.
- Les 18 clips sans dialogue sont conformes.
- Les **7 clips dialogués** de Cabine 7 ont tous écrit leurs répliques sans la langue (`<d>Vous saviez.</d>`, ou `<d>French …</d>`), et le renvoi ne les a pas corrigés.
- D'où une correction mécanique dans le traducteur, `langue-des-repliques`. La langue vient de l'entrée, et la réplique est retrouvée par ses mots. Résultat : **24 premières réponses sur 25 conformes**, et la dernière l'est après son renvoi.
- À surveiller : le locuteur est parfois nommé « Marc (S1) » au lieu de `<Subject N> (S1)`. Ce n'est pas une règle tant que la vidéo ne montre pas de voix mal attribuée.

**Rendus.** `labo/runs/2026-11-30-16-02-49-rendu-p2-sonde-s1`, 4 clips en 10 min. Chaque bras est mis bout à bout en une scène de 15 s.

**Duel à l'aveugle de l'auteur : B (découpage Cadence) gagne, nettement.**
> « La cohérence générale est meilleure, bien meilleure sur la 2 ! On va dans le bon sens, le bateau est nickel, on va bien vers la forêt, juste du coup le plan 2 est un peu court. C'est ce qui est dommage. Mais sinon c'est top ! »

**Lecture.**
- **Le gain porte sur la cohérence de la scène entière**, ce que P2 cherchait à mesurer.
- **Le défaut relevé confirme un défaut candidat de l'étape texte : les durées uniformes.** Le découpage avec réflexion donne 5/5/5 s. Le passage en forêt tient donc en un clip de 5 s, contre 7 s pour Open H3 IR, ce qui est trop court pour l'action qu'il porte : écarter une branche, avancer, accélérer.
- C'est un défaut prouvé en vidéo. Il donne droit à **une correction de consigne** : la durée d'un plan se déduit de ce qu'il contient, environ 1,5 à 2 s par geste, et le temps d'une réplique, sans être répartie à parts égales. On l'appliquera avant la scène suivante.

**Selon la règle** : encourageant, B gagne sans défaut de format. Prochaine étape, sur accord de l'auteur : 264-s2, avec la correction des durées.

**L'auteur ajoute : « dans la vidéo 2, la caméra est un peu trop statique également ».** Le second défaut candidat de l'étape texte, la caméra presque toujours fixe, est donc confirmé.

**Corrections appliquées au skill `decoupage`, une par défaut prouvé :**
1. **Durées** : la durée d'un plan découle de son contenu, à raison d'environ 1,5 à 2 s par geste, plus le temps des répliques (environ 2,5 mots par seconde), plus un temps pour qu'un regard porte. Jamais un partage égal.
2. **Caméra** :
   - un **lexique fermé de mouvements** : fixe, travelling d'accompagnement, avant, arrière ou latéral, panoramique, mouvement de grue, caméra portée ;
   - chacun avec son usage, et le plan fixe présenté comme un choix ;
   - le champ `mouvement` commence par un type, ce que vérifie la règle `vocabulaire-ferme` (contrat) ;
   - le traducteur reçoit le terme anglais de chaque type.

**Suite** : relancer le découpage avec réflexion sur 264-s1 et 264-s2 (texte), vérifier les durées et les mouvements, puis lancer une sonde vidéo sur 264-s2.

### Découpage corrigé, 2026-11-30

Essai `labo/runs/2026-11-30-16-20-39-decoupage-p2-decoupage`, avec réflexion, 264-s1 et 264-s2 × 2 répétitions. 0 renvoi, 0 bloquant. Les durées de scène sont exactes : 15 s et 40 s.

- **Les durées varient** désormais selon le contenu, de 2,8 à 6 s. On n'a plus de 5/5/5.
- **La caméra bouge avec une intention** :
  - accompagnement de dos sur les marches ;
  - travelling avant jusqu'au visage sur l'émerveillement ;
  - grue montante sur la découverte de la falaise ;
  - caméra portée sur le saut ;
  - panoramique ou travelling latéral sur les motifs de la clairière.

  Le plan fixe redevient un choix : la pierre et le pinceau, le plan d'ensemble d'ouverture.
- **Planification** :
  - 264-s1 r1 donne 3 clips (9, 4 et 4 s), r2 en donne 2 (10 et 6 s) ;
  - 264-s2 r1 donne 7 clips d'un plan (des plans de 5 à 6 s ne tiennent pas à deux), r2 en donne 5.
  - **Retenu pour la vidéo : r2**, parce que ses clips regroupent mieux les plans. Ce choix entre deux répétitions est annoncé ; il n'est pas fait à l'aveugle.
  - À noter pour la suite : la planification par le code dépend beaucoup des durées. Deux plans de 5,5 s font deux clips. Une marge de tolérance, ou un découpage qui connaît la limite de 10 s, sont des pistes à mesurer, pas encore des règles.

**Traductions** : `labo/runs/2026-11-30-16-27-14-h3-traducteur-p2-traduction-v2`, 13 clips (A et B, deux scènes), conformes du premier coup, sans renvoi.

**Rendus** : 13 clips, les deux bras des deux scènes, re-rendus avec les mêmes seeds par rang. Rendus avec l'accord de l'auteur, donné à l'avance pendant son absence.

**Duel à l'aveugle de l'auteur** (`labo/runs/2026-11-30-16-29-39-rendu-p2-v2/lecture-p2`, scènes jouées d'un bout à l'autre).

| Scène | Gagnant | Ce qu'en dit l'auteur |
|---|---|---|
| 264-s1, la plage | **A** (Open H3 IR) | « Les mouvements de caméra sont plus cohérents […] on descend du bateau, on regarde où l'on est tombé, puis on part en direction de la forêt […] pas dans la vidéo 1, avec le personnage qui se dirige vers la mer. » |
| 264-s2, la falaise | **B** (Cadence) | « J'adore l'idée de ne pas montrer la jeune artiste tout de suite […] montré le décor, puis fait entrer le personnage dedans. » La caresse de la falaise puis le regard au loin font la transition vers le ruisseau ; le travelling dans le ruisseau rend la scène vivante. Le tracé des symboles est peut-être « un tout petit peu mieux géré » en A ; l'orbite du saut est « un poil ridicule, mais amusant ». |

**Selon la règle : pas encore retenu.** B gagne la scène longue, mais perd la plage avec un défaut de découpage visible (enchaînement incohérent). D'où un diagnostic plan par plan.

**Diagnostic de la plage (B, découpage r2).**
- **Plan 3 : 3 s pour cinq gestes** : le vent, l'inspiration avec la tête qui tourne, poser le sac, le fermer, se redresser et partir vers la forêt. La consigne des durées (1,5 à 2 s par geste) n'a pas été suivie ici. Le plan est en outre « travelling d'accompagnement, **de face** » : la caméra est devant elle, donc la forêt est dans son dos et hors champ. MiniMax n'a que la mer à l'image et l'y fait aller. A filmait ce même moment en plan large avec un léger recul.
- **Défaut prouvé : caméra contraire à l'intention.** Suivre de face quelqu'un qui va vers un lieu cache ce lieu. **Une correction de consigne** (skill `decoupage`, « A living camera ») : garder la destination dans le cadre, en suivant de dos ou de côté, ou en montrant le lieu d'abord ; ne jamais suivre de face quelqu'un qui marche vers quelque chose.
- La surcharge du plan relève d'une consigne existante non suivie : pas de nouvelle règle tant qu'elle ne se répète pas.
- **Hors découpage : le bateau coupé, dans les deux bras.** Aucun des deux bras n'a d'image du bateau : les références sont la jeune femme et la plage. Le moteur l'invente à chaque clip. C'est une lacune des identités, à porter à P3 (assets) : un objet qui joue dans l'action a besoin de sa référence.

**Suite** : refaire le découpage de 264-s1 avec la correction (texte, sans GPU), vérifier le plan de départ vers la forêt, puis re-rendre le seul bras B de la plage (2 clips, environ 5 min, mêmes seeds) et le remettre en duel contre le même A.

### Seconde forme, plage seule, 2026-11-30

**Découpage** : `labo/runs/2026-11-30-19-46-33-decoupage-p2-decoupage`, commit `9cc8f73`, 264-s1 × 2 répétitions, 0 renvoi, 15 s pile.
- **Direction réglée** : tous les départs sont filmés de dos, la forêt dans le cadre.
- **Recul** : les durées sont retombées à 5/5/5 s dans les deux répétitions, et la caméra est presque partout un accompagnement de dos.
- r1 perd le bateau (« hors de l'eau ») et le regard vers la végétation. **r2 retenue**, parce qu'elle garde tout. Ce choix est annoncé.

**Traduction** : `…-19-56-33-h3-traducteur-p2-traduction-v3`, bras B seul. **Rendu** : `…-19-57-56-rendu-rendu-p2-v3-plage`, 2 clips en 5 min, mêmes seeds, contre les mêmes clips A.

**Duel de l'auteur : A gagne encore.**
> « Pourquoi dans la vidéo 2 elle reprend le sac qu'elle vient de reposer ? »

Plus aucune remarque sur la direction.

**Diagnostic : la contradiction vient du texte de départ.**
- La prose de l'appli dit « elle pose le sac au sol, le referme, puis se redresse et avance vers la forêt », puis, dans la forêt, « le sac toujours en main ».
- Le découpage a recollé les deux en **ajoutant un geste** : « le reprend en main ». Ce geste rend la contradiction visible.
- A l'évite par hasard de découpe : le sac posé à la fin d'un clip, le sac en main au début du suivant.
- **Défaut prouvé, à deux étages :**
  1. **En amont, le scénario se contredit.** C'est l'affaire de l'évaluation narrative (P8) ou d'un contrôle de cohérence des objets, et non du découpage.
  2. **Le découpage invente un geste pour réparer.** Une correction de consigne possible : une contradiction de la scène se **signale** (champ d'alerte), elle ne se répare pas par une action ajoutée. Non appliquée : la règle n'autorise qu'une seule autre forme.

**Bilan selon la règle écrite** : B gagne la falaise (40 s) et perd deux fois la plage (15 s), sur deux défauts différents, prouvés et diagnostiqués. Le critère « gagne ou fait égalité sur les scènes jouées » n'est pas rempli. La décision revient à l'auteur (voir la conversation du 2026-11-30).

## Décision de l'auteur, 2026-11-30

**Le découpage Cadence est retenu pour P3**, par dérogation motivée à la règle écrite. Il gagne la scène longue sur ce qu'il est censé apporter (mise en scène, transitions). Les deux défauts de la plage sont diagnostiqués, et le second vient du texte de départ.

**Suites nommées, sans nouveau duel :**
1. **Contradiction de la scène** : le découpage la signale au lieu de la réparer par un geste. La cohérence des objets (un objet posé, puis tenu) est portée à P8 et P3.
2. **Le bateau** : un objet qui joue dans l'action a sa référence (P3, assets).
3. **Durées 5/5/5** : à surveiller, ce n'est pas un défaut prouvé.

L'auteur ne veut plus de duels à répétition : la suite se juge sur les faits d'abord, et les duels sont réservés aux seules décisions qui en dépendent.

**Suite 1 faite (commit `581ff2d`)** : champ `alertes` dans la sortie du découpage, remonté en signal `scene-contradictoire` (pratique, non bloquant).
- **Vérification sur le texte** (`labo/runs/2026-11-30-21-12-20-decoupage-p2-decoupage`, 264-s1 × 2, 0 renvoi) : les deux répétitions **nomment la contradiction du sac**, en citant le texte, et **n'ajoutent plus de geste**.
- **Effet de bord bienvenu** (r2) : le bateau, qui n'a pas de référence, reste « hors champ ».
- Durées : r1 donne 5/5/5, r2 donne 5/4/4/2. On continue de surveiller.

**Image de référence des objets d'action (le bateau) : abandonnée** par l'auteur le 2026-11-30. Il sait qu'elle sera prise en compte correctement ; ce n'est pas un chantier.
