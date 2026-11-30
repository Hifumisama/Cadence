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

À venir.
