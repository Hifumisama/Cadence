# 0002 — La structure en amont, la création libre dans les rôles créatifs

Statut : **accepté** (2026-12-11). Remplace la proposition du 2026-12-10, « un cœur “rôles” construit à côté de l'ancien », qui n'a pas été retenue : on ne construit pas de nouveau cœur. Analyse complète : `.scratch/refonte-roles/analyse-main-structure-creativite.md`. La trace des ateliers sur table (v4 à v7) et les propositions croisées Claude/Codex restent dans `.scratch/refonte-roles/` et `.scratch/atelier-v*`.

## Contexte

Depuis le 2026-12-09, l'auteur veut donner au modèle (Qwen 4 local) **une mission, un rôle et du contexte plutôt qu'une procédure**. Deux constats ont suivi :

- **L'amont de `main` marche.** L'entretien (accroche, cartes, synopsis, mini-fiches, séquence), le scénario et le registre recueillent bien les besoins de l'auteur et lui donnent une structure dont il a besoin. Les ateliers sur table (v4 à v7), qui tentaient de le reconstruire autrement, n'ont pas fait mieux, et on s'y est arrêté.
- **Ce qui bride, ce sont les contrats des rôles créatifs** : des champs à remplir, un prompt d'image assemblé par le code autour de 40 à 90 mots, des mots interdits ; et pour le prompt vidéo, une traduction « fidèle, rien ajouté » suivie d'une boîte noire (Open H3 IR) qui ne repère la mise en scène que par mots-clés anglais. L'essai de planches libres de `essai-mission-planches` (« The Fading Engine ») montre ce que le modèle fait quand on lui rend la main.

## Décision

1. **On garde l'amont de `main`** : entretien, scénario, registre, choix des références, rendu, montage, export.
2. **On remplace les maillons créatifs par des missions texte → texte.** Entrée : la fiche ou le plan décidés en amont, plus quelques faits. Sortie : le prompt complet. Le code ne réécrit jamais la création.
   - **Concept artist** : `prompt-asset` de la branche (mission, contrat réduit), et l'affiche où le modèle écrit toute l'image.
   - **Chef opérateur** : un nouveau rôle qui écrit lui-même le prompt vidéo H3 d'un plan, à la place de `traduction-intent` + Open H3 IR.
3. **La règle des consignes** : on contraint les entrées et le jugement, jamais la forme de la sortie.

| Nature | Exemple | Que faire |
|---|---|---|
| Décision de l'auteur, fait du film | « Kaede a la trentaine », répliques exactes | Garder telle quelle |
| Contrainte technique du modèle cible | 6 références au plus ; un personnage seul sur sa planche, parce qu'elle sert à tous les plans | Garder, **avec sa raison** |
| Habitude de forme | nombre de mots, mots interdits, gabarit assemblé par le code | Retirer |

4. **Le canon vient du validé** : `description-planche` réécrit la description canonique d'après l'image validée (rôle de scripte).
5. **Le chef opérateur est le moteur par défaut** depuis les bancs à l'aveugle du 2026-12-11 (voir « Résultat du banc »). Open H3 IR reste en repli (`CADENCE_MOTEUR_FICHE=h3ir`) ; son retrait sera une décision à part, une fois qu'il ne sert plus.

## Ce que le chef opérateur doit corriger

Au banc du 2026-11-24 (ADR 0001), un « LLM seul » avec le guide H3 officiel a perdu 4/4 contre Open H3 IR : actions dupliquées ou incohérentes, voix mal retranscrites, bruitages incohérents. C'était un modèle plus petit (Swift 27B), sans rôle ni mission. Le chef opérateur reçoit donc les leçons de ce banc, avec leur raison, et le code vérifie les faits (six sections, étiquettes cohérentes avec les références, chaque réplique présente une fois, mot pour mot).

## Conséquences

- La branche `essai-mission-planches` est la base : ses planches sont à juger sur un vrai projet avant fusion dans `dev`.
- Les écarts d'amont se corrigent à l'entretien, pas dans le prompt d'un rôle créatif (exemple : si la fiche transmise à `prompt-asset` ne ressemble pas à une fiche faite à la main).
- Le risque principal est de retomber dans l'hybride : un rôle créatif qui regagne des champs à remplir. La parade est le contrat texte → texte ci-dessus.
- Pas de nouveau cœur, pas de tables `oeuvre_*`, pas de mode `roles` : rien de cela n'est codé.

## Points ouverts

- La forme du **scripte** pour les plans : décrire l'état de fin d'un plan d'après son rendu validé ?
- Le coût du raisonnement des rôles créatifs sur un épisode entier.
- Si le banc donne raison au chef opérateur, ce qu'on fait d'Open H3 IR (retrait, ou repli) : nouvelle décision, à ce moment-là.

## Résultat du banc (2026-12-11)

Projet test « Le Duel des Cieux » (n° 82) : 8 plans, chacun rendu deux fois en prévisualisation avec la même graine, les mêmes références et la même durée. Les vidéos étaient placées en X et Y par tirage au sort. **Le chef opérateur gagne les 8 plans** au jugement de l'auteur. Un premier vote donnait 6 à 2 ; à la revoyure, les deux plans restants (le temps fort et le réveil de la baleine) sont aussi allés au chef opérateur. Aucune action dupliquée, son cohérent. Limite : le film n'a aucune réplique, donc la retranscription des voix (2ᵉ défaut de novembre) n'était pas testée.

**Banc parlé (même jour)** : 3 plans ajoutés après l'accolade, avec 2 répliques en français et 2 locutrices par plan, dans le même protocole (nouveau tirage X/Y). **Le chef opérateur gagne 3 à 0.** L'auteur a vu des répliques inversées sur l'un des plans, et trouve Open H3 IR globalement moins bon. Au premier essai, le chef opérateur omettait les identifiants `(Sx)` (2 plans sur 3). Le contrôle factuel l'a refusé avant tout rendu ; un exemple dans la mission a corrigé ce défaut. Open H3 IR n'en écrit pas non plus sur l'un des 3 plans. Bilan : **11 plans sur 11** pour le chef opérateur. Décidé avec l'auteur : le chef opérateur devient le moteur par défaut, et Open H3 IR passe en repli.
