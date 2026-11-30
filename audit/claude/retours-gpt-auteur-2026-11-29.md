# Retours sur la v1 (29 novembre 2026)

Recopie fidèle, pour référence. Source : message de l'auteur.

## Retour de GPT (après lecture des livrables et du code)

1. Validation de l'audit technique (défauts, risques d'exploitation, composants à conserver ; contre-audit Z jugé utile, notamment ses arguments en faveur d'une refonte du noyau).
2. Désaccord sur la recommandation B : l'absence de défaut attribué à une abstraction ne démontre pas sa pertinence. Distinguer : défauts actuels / besoins fonctionnels de la cible / modalités et validation expérimentale / stratégie de migration. Le code éclaire la migration sans déterminer la cible.
3. Étudier une option A' élargie : remise à plat du noyau créatif en gardant les briques techniques.
   - 3.1 Séparation logique explicite : scénario et événements ; intentions de réalisation et découpage cinématographique ; clips et instructions de fabrication ; opérations d'exécution et résultats ; montage effectif. Pas de nombre de tables ni de N-N imposé. Étudier `plans` conservée comme clips techniques, en retirant ses responsabilités narratives et de réalisation. Comparer au coût cumulé de la consolidation et de ses contournements.
   - 3.2 Repartir des missions du chantier 02 (entrées, productions, autorité). Dramaturgie, écriture, évaluation, correction ciblée identifiables ; conception d'identité distincte de sa traduction en prompt. Plusieurs responsabilités possibles dans un appel si intérêt expérimental.
   - 3.3 Pas de base générique, de simulation, ni d'agent de diégèse obligatoire. Entités, caractéristiques, relations, états pertinents accessibles avec référence identifiable et autorité claire ; ne pas reconstruire les états en relisant les scènes. La prose comme format d'écriture n'implique pas qu'elle soit l'unique représentation persistante.
   - 3.4 Open H3 IR : objection légitime ; étudier A (actuel), B (compilation guidée par une vision globale), C (réalisation préalable, Open H3 IR en traduction technique).
4. Les principes validés (vision globale de réalisation, information au spectateur, états diégétiques, plan ≠ clip, autonomie multi-échelle) sont des besoins : les bancs décident du comment, pas du si. Un banc négatif sur une modalité n'invalide pas le besoin. Réflexion : référence sans validée, mais expérimenter la réflexion dès la conception des nouvelles missions. Évaluation croisée : les IA ne prédisent pas le goût de l'auteur, les divergences sont des observations.
5. Orchestration par objectifs = comportement fonctionnel, pas un moteur de graphes. Les demandes et la résolution de prérequis existantes peuvent servir de base. Production hybride prioritaire, délégation de phases ou du reste du film possible.
6. Demandé : conserver A-H, Z et l'audit ; produire une nouvelle architecture cible avant de réviser la migration, présentant : responsabilités et frontières ; connaissances de référence et autorité ; flux de production et d'intégration ; parcours scénario → film (création / réalisation / fabrication) ; rôle des composants existants dont Open H3 IR ; comportements lors d'une modification, d'une itération et d'une production autonome ; hypothèses à expérimenter ; comparaison B / refonte ciblée. Scénarios d'épreuve : scénario long fourni, changement d'identité visuelle, plan continu dépassant un clip, modification narrative après production, révélation progressive, fabrication autonome d'une scène ou du film. Lot 0 traitable à part sur accord. Aucune modification du noyau avant validation.

## Précisions de l'auteur

- Open H3 IR sera retiré : interopérabilité et pérennité des skills ; couplage trop fort.
- Ne pas avoir peur de casser l'application si cela permet un résultat bien plus qualitatif ; la vision de l'architecture prime sur la conservation de l'ancienne.
- Inquiétude principale : un hybride où les nouvelles directions ne sont pas pleinement suivies, avec des régressions dues à trop de changements.
- Étudier une reconstruction du nouveau noyau sur une branche dédiée, environnement et base isolés ; version actuelle stable pendant ce temps ; régressions temporaires acceptées sur la branche, corrigées avant la version finale.
- Pas d'architecture hybride durable : lister explicitement les anciens composants qui disparaissent ; compatibilités temporaires avec conditions de retrait ; une source de vérité et un fonctionnement clair par domaine.
- Retrait d'Open H3 IR = orientation de l'architecture cible ; garder ses enseignements et techniques pertinentes ; Cadence reprend la maîtrise de ses décisions de réalisation et de leur adaptation aux moteurs.
- Réussite mesurée non au pourcentage de code conservé, mais à la cohérence de l'architecture, la qualité des œuvres, la pérennité des responsabilités créatives et la capacité à faire évoluer les moteurs sans reconstruire Cadence.
