# Corpus de la refonte : trois projets neufs

Trois courts-métrages originaux, écrits pour le corpus de la phase 1 (feuille de route, `audit/claude/03-feuille-de-route.md`). Chacun a du dialogue, une révélation, une action visible et deux lieux, dans un genre différent. Ils rejoignent 264 et 259 (sans dialogue) et la réserve Les Yeux de Rubis.

| Projet | Genre | Ce qu'il éprouve | Cadre à saisir dans `/nouveau` |
|---|---|---|---|
| [`cabine-7`](cabine-7/scenario.txt) | thriller en montagne | dialogue sous tension ; révélation qui renverse un soupçon (P08) ; action physique et spectaculaire (avalanche) ; un lieu suspendu | 1 min 30 · Français · Cinematic Photography · musique présente |
| [`la-derniere-livraison`](la-derniere-livraison/scenario.txt) | drame tendre | répliques chargées d'émotion ; révélation d'identité, préparée par un indice (« Vaillant », « A. V. ») ; objet narratif (la montre) ; changement d'état (horloges arrêtées, puis en marche) | 1 min 30 · Français · Pixar Animation · musique discrète |
| [`le-marche-des-ombres`](le-marche-des-ombres/scenario.txt) | conte fantastique | poursuite sur les toits ; règle du monde (une ombre qui se vend) ; révélation visuelle (pas d'ombre) ; masque retiré | 1 min 30 · Français · Ghibli Style · musique présente |

**Ordre conseillé** :
1. **Cabine 7**, pour démarrer P1 et P2 avec du dialogue ;
2. La Dernière Livraison ;
3. Le Marché des Ombres.

## Les jouer dans l'application actuelle (bras A)

Le but est d'obtenir ce que la chaîne actuelle (Open H3 IR) produit à partir de ces textes. **N'améliore rien à la main** : on veut la sortie brute de l'existant.

1. `/nouveau` : saisis le cadre du tableau ci-dessus.
2. Entretien : colle **tout le contenu** de `scenario.txt` en premier message. Réponds aux questions sans changer l'histoire, puis termine l'entretien dès que c'est proposé.
3. Lance la création et laisse l'installateur aller jusqu'au bout.
4. Écris les fiches de tous les plans. Génère les images, et adopte celles qui conviennent : la seule intervention admise, car les identités servent aux deux bras.
5. Lance les aperçus de tous les plans (GPU).
6. Donne-moi le numéro du projet : je le fige avec `npm run labo -- export-plans <jeu> --projects <id>`.

**Observations bienvenues** (c'est aussi un test d'usage de l'existant), dans `notes.md` à côté du scénario, ou dites simplement :
- les répliques ont-elles été gardées mot pour mot ?
- la révélation tombe-t-elle au bon moment ?
- qu'est-ce qui a été ajouté ou perdu ?

Ces textes sont publiés avec la branche `refonte` (ce sont des fictions originales, sans donnée personnelle).
