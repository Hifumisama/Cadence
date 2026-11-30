# Cadence — R&D 06 : Qualité et validation expérimentale

Version 0.1 — 29 novembre 2026. Chantier conceptuel clôturé. Aucun nouveau résultat expérimental ni changement de code.

## 1. Objectif et statut des décisions

Démontrer que les nouvelles fondations améliorent réellement le produit, et pas seulement sa structure logicielle. L'auteur a explicitement validé l'approche C : évaluation qualitative croisée. Les autres propositions de ce document sont prises par délégation, à partir des chantiers 01 à 05, et restent auditables. Les seuils, volumes de tests et budgets précis sont des hypothèses à fixer après mesure de référence.

## 2. Dimensions de qualité

| Dimension | Critères à examiner | Observations possibles |
|---|---|---|
| Narrative | Causalité, enjeux, progression, personnages, révélations, fidélité | Exemples textuels précis, incohérences, événements manquants |
| Artistique | Cohérence esthétique et identités, pertinence des choix | Comparaison des références et des rendus, variations non voulues |
| Cinématographique | Mise en scène, lisibilité, rythme, continuité, son-image | Visionnage des clips et du montage, raccords, moments réellement perceptibles |
| Technique | Fiabilité, temps, swaps, appels, régénérations, ressources | Mesures du worker, échecs, troncatures, temps jusqu'au résultat utilisable |
| Expérience auteur | Fluidité, maîtrise, pertinence, autonomie | Nombre d'interventions nécessaires, temps d'attente, corrections, satisfaction argumentée |
| Maintenabilité | Responsabilités, contrats, découplage des moteurs | Audit des dépendances, tests de contrats, modification d'un adaptateur sans réécriture créative |

Ne pas agréger arbitrairement ces dimensions en un score unique. Présenter les compromis, les résultats bruts et les conditions de mesure. Une amélioration textuelle ne démontre pas à elle seule une amélioration audiovisuelle.

## 3. Niveaux d'expérimentation

1. Responsabilité isolée : tester sa mission, ses entrées, ses sorties et son respect du périmètre.
2. Collaboration : tester la transmission de connaissances, leur intégration et la résolution des exceptions sans appels inutiles.
3. Production audiovisuelle : rendre de véritables images et clips pour vérifier les conséquences des choix créatifs et techniques.
4. Film complet : vérifier la cohérence globale, le coût de bout en bout et l'expérience auteur.

Commencer au niveau le moins coûteux qui puisse répondre à la question, puis monter en échelle avant de généraliser une conclusion. Un test local réussi ne dispense pas de vérifier les régressions globales.

## 4. Corpus de référence proposé

| Cas | Capacité principale |
|---|---|
| Conte poétique sans dialogue (fille et dragon) | Expression non verbale, émotion |
| Duel chorégraphié (ECLIPSE) | Action, rythme, continuité physique |
| Drame dialogué | Sous-texte, voix, interprétation |
| Récit à révélation | Informations accessibles au spectateur |
| Aventure multi-lieux | Cohérence diégétique et artistique |
| Scénario précis fourni | Fidélité à une vision déjà construite |
| Pitch minimal | Initiative créative et entretien court |

Réutiliser les matériaux existants, notamment Les Yeux de Rubis et ECLIPSE, lorsque leurs sources et configurations sont disponibles. Ce corpus est une proposition, pas une obligation de générer sept films. Prévoir des cas non utilisés pendant la mise au point pour limiter le surajustement.

## 5. Évaluation croisée (validation explicite de l'auteur)

L'auteur, GPT, Claude et éventuellement le modèle local évaluent indépendamment les mêmes productions, selon une grille commune adaptée à la mission. Les divergences sont conservées et analysées plutôt qu'effacées par une moyenne. L'auteur conserve l'arbitrage artistique final. Les contraintes techniques et structurelles objectivement vérifiables restent mesurées séparément.

Protocole proposé : masquer l'identité des variantes lorsque possible ; varier leur ordre ; recueillir les jugements avant discussion ; demander des preuves observables et distinguer préférence, défaut avéré, incertitude et opportunité. Un évaluateur qui n'a accès qu'au texte ne peut pas prétendre avoir évalué le rendu vidéo. L'accord entre plusieurs IA n'est pas une preuve indépendante de vérité : elles peuvent partager des biais. Aucun modèle ne doit être seul juge de son propre résultat.

## 6. Raisonnement et spécialisation

Tester le raisonnement comme une variable plutôt que l'imposer à toutes les missions. Commencer les essais avec thinking activé et laisser initialement le modèle adapter son effort, conformément à la préférence de l'auteur ; comparer ensuite avec instruction directe et d'autres réglages si nécessaire.

Hypothèses : potentiel du thinking en dramaturgie et analyse narrative ; comparaison ouverte pour le scénario, la conception artistique et la réalisation ; simplicité privilégiée pour la traduction technique si la qualité le permet. Mesurer temps, tokens, troncatures, échecs et qualité réelle. Les configurations exactes doivent être enregistrées, notamment quantification, contexte, paramètres d'échantillonnage, budget de sortie et réglages effectifs du raisonnement.

Les expériences précédentes sur scénario, storyboards sectorisés, raisonnement et contrôles de production sont des pistes à réutiliser, non des résultats universels. Vérifier leurs traces originales avant de reprendre des chiffres ou de conclure à un effet causal.

## 7. Protocole expérimental général

- Identifier la référence : commit, skills, modèles, configuration, entrées et ressources.
- Définir la question, les critères et les conditions d'arrêt avant de lancer les essais.
- Comparer à conditions équivalentes ; isoler une variable lorsque l'objectif est causal, puis tester les interactions en intégration.
- Répéter selon la variabilité observée et le budget ; conserver les échecs au même titre que les succès.
- Conserver entrées, sorties, références, mesures brutes, versions, évaluations et décisions.
- Mesurer le coût jusqu'au résultat retenu, y compris les relances, les swaps et le temps humain.
- Tester explicitement les régressions : fidélité, connaissances perdues, changements hors périmètre, invalidation excessive, reprises, variantes et boucle d'itération.
- Définir les seuils d'acceptation et les budgets avec l'auteur après établissement de la référence. Ne pas inventer de seuils prétendument mesurés.

Les contrôles doivent rester proportionnés. Une sortie correcte ne doit pas être rejetée sur une préférence ou sur un défaut halluciné par un évaluateur. Les diagnostics doivent citer les éléments observables qui motivent une correction et préserver les parties réussies.

## 8. Laboratoire et production : deux usages distincts

Le laboratoire peut multiplier les évaluations, répétitions et comparaisons sous budget explicite. L'application quotidienne privilégie les contrôles déterministes, les diagnostics qualitatifs à la demande de l'auteur et les corrections ciblées. Ne pas introduire une analyse continue des médias ni une chaîne de relances autonome illimitée. Les vérifications structurelles et matérielles simples restent automatisables.

## 9. Stratégie de transformation

Audit en lecture seule du code actuel ; identification des écarts et des mécanismes à préserver ; état de référence mesurable ; plan d'architecture et migration soumis à l'auteur ; implémentation progressive après accord ; validation à chaque étape pertinente. Prévoir une possibilité de retour arrière et isoler les modifications autant que possible. Les détails d'architecture appartiennent à l'audit, non au présent document.

## 10. Critère de clôture et points ouverts

Le cadre d'évaluation est défini, et l'évaluation croisée est validée. Restent à déterminer après audit : corpus concret, versions de référence, grilles détaillées, seuils et budgets, instrumentation, nombres de répétitions, critères de passage entre niveaux et modalités de collecte des retours auteur. Aucun gain de qualité ou de performance n'est revendiqué à ce stade.
