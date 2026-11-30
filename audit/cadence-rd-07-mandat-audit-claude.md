# Mandat pour Claude — audit des fondations de Cadence

## Mission

Lire les six comptes rendus et la synthèse, puis confronter leurs principes à l'état réel du dépôt Cadence. Produire un plan d'architecture argumenté et une stratégie de migration réaliste. Phase initiale en lecture seule : ne pas modifier le code, les skills, les schémas ni les branches sans validation explicite de l'auteur. Ne pas considérer les six familles conceptuelles comme six agents obligatoires.

## Travail attendu

### 1. Établir le périmètre et les preuves

Identifier branche, commit, configuration effective, documentation pertinente et éventuels travaux expérimentaux non intégrés. Lire les consignes du dépôt. Cartographier les flux réels depuis le formulaire jusqu'au montage, les responsabilités des skills et services, les contrats d'entrée/sortie, le stockage, l'intégration, les contrôles, les tâches, les moteurs et la gestion du GPU. Tracer les parcours auteur globaux et contextuels. Citer fichiers, symboles et lignes ou commit. Distinguer code observé, comportement testé et hypothèse.

### 2. Confronter les fondations au code

Pour chaque principe important, produire une matrice : référence R&D, preuve dans le code, statut (compatible / partiel / incompatible / non vérifié), conséquence, action proposée, risque et validation nécessaire. Identifier ce qu'il faut conserver, adapter, scinder, remplacer ou retirer. Ne pas présumer que l'architecture existante est mauvaise dans son ensemble. Challenger aussi les propositions R&D lorsqu'elles sont disproportionnées, contradictoires ou non démontrées.

Examiner particulièrement les responsabilités cumulées dans les skills historiques (dont prompt-assets et scenario-scene), le rôle des contrôles et relances, les frontières scénario/réalisation/fabrication, les références et états diégétiques, l'intégration des résultats, les variantes locales et invalidations, l'indépendance des moteurs, la distinction plan/clip, les tâches et swaps, la reprise et les interactions auteur. Vérifier les réglages de thinking réellement envoyés au modèle. Ce sont des pistes d'audit, pas des constats de défaut à reprendre sans preuve.

### 3. Proposer une architecture cible

Décrire les composants et leurs responsabilités, les contrats, les sources de vérité, les règles d'autorité, la gestion des dépendances et versions, l'ordonnancement et les adaptateurs. Expliquer le partage code déterministe/LLM et les alternatives considérées. Garder l'expérience auteur existante lorsqu'elle satisfait les besoins. Éviter les appels croisés incontrôlés, la centralisation monolithique, les abstractions prématurées et les analyses permanentes. Présenter les compromis et limites réelles des moteurs.

### 4. Préparer une migration progressive

Proposer des lots testables, ordonnés par dépendances et risque, avec composants conservés, changements envisagés, compatibilité des projets existants, stratégie de données, retour arrière, critères de réussite et tests de régression. Distinguer dette historique, défaut actuel et amélioration souhaitable. Établir une référence mesurable avant les modifications. Exploiter le laboratoire existant et les expériences disponibles ; vérifier leurs traces avant de reprendre leurs conclusions. Ne pas inventer de gains, de coûts ni de mesures.

### 5. Préparer les arbitrages

Regrouper les choix qui exigent réellement l'auteur ; résoudre les décisions évidentes par délégation, avec justification. Signaler les contradictions entre documents et code, les inconnues, les risques et les choix réversibles. Ne pas demander une validation pour chaque détail technique.

## Livrables attendus avant implémentation

- Audit de l'existant avec preuves et matrice de conformité.
- Architecture cible argumentée, options et contrats fonctionnels/techniques proposés.
- Plan de migration séquencé avec stratégie de compatibilité et de retour arrière.
- Plan de validation expérimentale : référence, corpus, métriques, budgets proposés et critères d'arrêt.
- Synthèse des arbitrages et recommandations pour l'auteur.

## Autorisation et limite

La remise du dossier autorise l'analyse et la proposition, pas l'implémentation. Présenter le plan à l'auteur pour validation avant toute modification. Les décisions explicitement validées dans les comptes rendus priment sur les hypothèses, lesquelles doivent être challengées. Toute divergence structurante doit être soumise à arbitrage. Préserver la simplicité, la fluidité de création et la capacité à terminer des films.
