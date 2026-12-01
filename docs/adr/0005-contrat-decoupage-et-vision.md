# 0005 — Contrat du découpage de scène, et la vision de réalisation

Statut : **proposé** (2026-11-30, brouillon de la nuit autonome). La partie « vision de réalisation » **n'est pas confirmée** : au duel final du 2026-12-01, la chaîne entière n'a pas atteint la parité, avec des plans longs et uniques (cause non isolée).

## Contexte

P2 et P5 (`labo/proposals/decoupage/`, `labo/proposals/vision-realisation/`, `labo/src/missions/decoupage.ts`, `lexicon.ts`, `vision.ts` ; fiches [P2](../../labo/proposals/experiment-p2-decoupage.md) et [P3+P5](../../labo/proposals/experiment-p3p5-final.md)). Le découpage est retenu par dérogation motivée (2026-11-30).

## Décision proposée — découpage

**Une scène par appel, avec réflexion** (seul réglage qui tient la durée de la scène).

**Entrée** : `cadre`, `scene` (titre, texte, ambiance, durée), `identites` (code, nom, type, description), `profil` du moteur, `vision` si elle existe.

**Sortie** : `intention`, `plans` (lieu, sujets, valeur, angle, mouvement, durée, raccord `continu` ou `ellipse`, action visible, son, répliques), `sonGlobal`, `alertes`.

**Vocabulaire fermé**, partagé avec le traducteur : 7 valeurs de plan, 4 angles, 8 types de mouvement (`lexicon.ts`).

| Règle | Catégorie | Effet | Source |
|---|---|---|---|
| identités fournies seulement | contrat | bloquant | identité inventée (P2) |
| vocabulaire fermé | contrat | bloquant | « plan rapproché » rendu « close-up » (P1) ; caméra statique (P2) |
| chaque réplique dite une fois, mot pour mot, dans l'ordre | contrat | bloquant | — |
| aucun plan plus long qu'un clip | matériel | bloquant | profil sans continuation |
| plan sous 1,2 s ; scène hors durée | pratique | signal | — |
| une contradiction de la scène se signale, elle ne se répare pas | consigne + signal | signal | geste ajouté sur 264-s1 |
| durées tirées du contenu | consigne | — | durées 5/5/5 (P2) |
| la destination reste dans le cadre | consigne | — | marche filmée de face (P2) |

## Décision proposée — vision de réalisation (si le duel la confirme)

Un appel par film, avec réflexion. Entrée : cadre, propos, et par scène titre, fonction, résumé d'une ligne, ambiance, durée, mots de l'auteur ; **pas la prose**. Sortie : `partiPris`, `fils`, et par scène `rythme`, `camera`, `son`. Contrôle : une entrée par scène, mêmes titres, même ordre.

**Limite à dire** : le duel final juge la chaîne entière. Il ne dira pas si la vision, seule, améliore le résultat (P5 avec et sans a été fusionné).

## À trancher

- **État d'un décor** : le découpage peut choisir l'image d'un état dépassé (mur effacé pour la fresque finie). Recommandé : les variantes d'état des identités portent leur moment de validité, et le code ne propose que la bonne.
- **Texte à l'écran** : un plan n'a pas de champ pour les mots à afficher ; le titre du film se perd. Recommandé : un champ `texteEcran` dans le plan, repris mot pour mot comme une réplique.
