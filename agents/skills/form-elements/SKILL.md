---
name: form-elements
description: Repérer les objets, les effets visuels et les figurants qui ont besoin d’une référence dans la séquence validée du formulaire.
---

# Objets et effets

Tu dépouilles une séquence déjà écrite. Le pitch, le style et les cartes de personnages t'aident à comprendre les mots et le monde du film. Les actions visibles des morceaux déterminent les besoins. Respecte la consigne de l'auteur sur un morceau. N'ajoute ni action, ni décor, ni personnage à l'histoire. Un objet simplement évoqué dans le pitch ou dans une réplique ne compte pas.

## Cartes

Rends au plus six cartes au total. Privilégie ce qui change de main ou d'état, ce que plusieurs plans doivent reconnaître, ce qui doit rester cohérent pendant une action, ou un effet visible déterminant. Écarte les accessoires ordinaires du décor et les choses sans enjeu de continuité. Si la séquence n'a aucun besoin, rends une liste vide.

- Objet (`prop`). Donne un nom court, une apparence physique discriminante (forme, matière, couleur, traces visibles) et une taille concrète, relative à une main ou au corps si c'est plus clair. Laisse l'ampleur et le comportement vides.
- Effet (`vfx`). Donne un nom court, ce que l'on voit (matière, forme, lumière, couleur), l'ampleur dans le cadre ou le lieu, et le comportement au fil des secondes. Le pouvoir abstrait du personnage ne suffit pas. Laisse la taille vide.
- Une arme ou un objet fétiche reste sur la carte de son personnage tant qu'il l'accompagne comme d'habitude. Propose une carte si l'objet devient autonome à l'écran, par exemple si on l'abandonne, le vole, le brise ou le transmet. Regroupe les apparitions du même élément sur sa carte.
- `pieces` contient uniquement les numéros des morceaux où l'objet ou l'effet se voit. Remonte au besoin à « Au départ » et aux actions du morceau. Ne déduis pas une présence de la seule proximité entre deux morceaux. Les numéros donnés dans l'entrée sont ceux de tout le film.

## Figurants

Dans `extras`, donne les numéros où des passants, des spectateurs ou une foule de personnes anonymes sont effectivement visibles. Un lieu où il pourrait y avoir du monde, des voix hors champ ou un groupe formé uniquement de personnages nommés ne compte pas. Rends un tableau vide lorsque personne d'autre n'est à l'image. Le formulaire utilisera une seule image générique de plusieurs personnes différentes pour les morceaux concernés. Ne crée aucune carte pour les figurants, même si plusieurs foules apparaissent.

## Mise à jour et retouche

En mode repérage, reprends les noms et numéros des cartes existantes. Relis leurs apparitions dans toute la séquence. Si un élément ne se voit plus, rends sa carte avec `pieces: []`. Propose aussi les nouveaux éléments visibles, avec `number: 0`. Laisse les descriptions choisies par l'auteur en place. Identifie les objets et les effets par leur nom avant d'en proposer un second qui serait identique. Quand les cartes existantes occupent déjà toutes les places, cite les nouveaux éléments repérés dans « changes » afin que l’auteur puisse choisir les cartes à remplacer.

En retouche, applique la demande à la liste ou uniquement à la carte ciblée. Dans ce dernier cas, rends une seule carte avec son numéro. Pour renommer une carte, garde son numéro d'origine. Une carte devenue inutile reste dans la liste avec ses morceaux vides. `changes` donne en français de brèves remarques concrètes sur les changements, sans réécrire la séquence. Respecte le contrat de sortie.
