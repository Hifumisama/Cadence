# Cadence — Handoff pour Codex

**Date :** 1er décembre 2026  
**Mission initiale :** audit de la refonte, phase 0 P1.  
**Statut :** contexte de passation issu des échanges de conception et de R&D, à confronter au dépôt. Ce document ne constitue pas un audit du code.

## 1. Mission de Codex

Tu interviens comme partenaire technique, architecte critique et auditeur du projet Cadence. L'auteur humain conserve la décision finale. Claude intervient également sur l'architecture et l'implémentation ; ton rôle est de fournir une expertise indépendante, fondée sur le code et les preuves, sans chercher à contredire Claude par principe.

Pour la première session, réalise un audit en lecture seule de la branche de refonte correspondant à la phase 0 P1. Identifie son nom exact, son commit et sa base de comparaison depuis Git. Ne modifie aucun fichier, ne change pas de branche si cela risque d'écraser des modifications locales, ne commit rien et ne lance pas de génération coûteuse sans autorisation. Respecte les instructions AGENTS.md applicables.

## 2. Vision du produit

Cadence est un atelier de co-création de courts-métrages assisté par IA, conçu notamment pour démontrer ce que des modèles locaux peuvent produire. Ce n'est pas simplement un générateur de vidéos à partir d'une phrase.

L'intérêt du produit réside autant dans le processus créatif que dans le rendu : l'auteur peut questionner les choix, proposer des idées, modifier une intention et comprendre pourquoi une décision artistique a été prise. L'IA doit enrichir la vision, non la remplacer. Les arbitrages structurants reviennent à l'auteur ; les détails délégués ou raisonnablement déductibles ne doivent pas provoquer une succession de questions inutiles.

Objectifs : qualité narrative et visuelle, continuité, liberté artistique, itérations ciblées, fonctionnement local réaliste et indépendance vis-à-vis des modèles techniques.

## 3. Environnement et contraintes

Contexte matériel communiqué par l'auteur : Windows, RTX 5070 Ti (16 Go VRAM), 64 Go RAM ; mini-PC Linux pour l'infrastructure ; Tailscale. L'inférence locale est effectuée principalement sur le PC Windows.

Stack expérimentale connue (vérifier les versions et paramètres actuels dans le dépôt) :
- LLM : ukisai/Swift-1.5-Qwen3.8-27B-GSQ-RCO-GGUF, quantification IQ3_XXS, llama.cpp via llama-swap, mmproj pour la vision.
- Image : MiniMax-H3-Image.
- Vidéo/audio : Minimax-h3_Singularity, génération avec références, notamment ref2va.
- Limite opérationnelle historique : clips de 10 secondes maximum, notamment à cause du coût mémoire de l'upscaling. Ne pas confondre cette limite avec les possibilités théoriques du modèle.
- Raisonnement : disponible, mais coût de latence important ; le réglage optimal doit être mesuré et non présumé. Des essais précédents ont montré que le thinking n'améliore pas systématiquement la préférence humaine.
- Les changements de modèle et les générations sont coûteux. Éviter les appels superflus, les analyses permanentes et les boucles de correction infinies.

## 4. Architecture : orientations retenues lors des ateliers

Ces orientations expriment l'intention de conception. Les documents d'architecture versionnés et les arbitrages plus récents doivent être lus avant de conclure à un écart.

### 4.1 Séparation des connaissances

Distinguer trois couches :
- Diégèse : monde, personnages, faits, relations, états et continuité.
- Récit : progression dramatique et ce que le spectateur doit découvrir, comprendre ou ressentir.
- Technique : représentation audiovisuelle, contraintes de production et traduction pour les modèles.

Distinguer aussi les informations fournies par l'auteur, déléguées, déduites et créées par l'IA. Préserver la provenance des choix structurants et les arbitrages humains. Ne pas transformer le projet en simulateur exhaustif du monde fictif.

### 4.2 Responsabilités narratives

Le scénariste constitue la colonne vertébrale narrative. Préférer un scénario de film (actions visibles, décisions, événements, dialogues, conséquences) à une simple histoire en prose.

Responsabilités envisagées : entretien auteur, architecture narrative, scénarisation, analyse narrative sur demande, correction ciblée, réalisation et storyboard. Il ne s'agit pas d'imposer un agent ou un appel LLM distinct pour chaque responsabilité : l'implémentation doit rester proportionnée et expérimentable.

L'analyste doit justifier les problèmes par des preuves textuelles. Une correction doit préserver les passages réussis. Éviter la réécriture systématique ou l'analyse permanente.

### 4.3 Entretien et collaboration humaine

Conserver un formulaire initial léger : durée cible, langue des dialogues ou absence de dialogue, style graphique, musique (discrète, présente ou absente). Ne pas imposer prématurément genre et tonalité.

Deux entrées possibles : un pitch à développer ou un scénario déjà fourni. L'entretien s'adapte à la précision de la vision. Poser les questions qui changent réellement l'œuvre, proposer des alternatives utiles, et décider seul lorsque les choix sont délégués ou dérivables sans ambiguïté. Ne pas demander une validation pour chaque micro-détail.

### 4.4 Contrats, identité visuelle et adaptateurs

Préférence retenue : contrats de connaissance centralisés, responsabilités explicites, contexte suffisamment riche pour les modèles, et séparation entre identité visuelle/cinématographique et traduction technique.

Un changement de modèle image ou vidéo ne devrait pas nécessiter de réécrire tous les skills créatifs. L'auteur a explicitement contesté le couplage imposé par Open H3 IR et souhaité le retirer ; vérifier l'arbitrage final et les éventuelles migrations dans la documentation de refonte.

Les fiches personnages et leurs états doivent permettre la continuité ; la préférence exprimée est un état complet plutôt qu'un diff par scène. Un détail purement visuel n'a pas à contaminer la logique narrative sauf s'il affecte le récit.

Génération audio/vidéo conjointe lorsque le modèle le permet, itération par clip et correction ciblée.

## 5. R&D : ce que nous avons appris

### 5.1 Scénario et skills historiques

Des audits ont signalé des scénarios trop plats (enchaînements « et puis », manque de désir, obstacle, enjeu), des moments d'immobilité trop longs et une densité mal répartie. Certains contrôles automatiques ont aussi inventé des problèmes, déclenchant des relances inutiles.

Le skill scenario-scene est soupçonné d'accumuler des corrections historiques. prompt-assets est ancien, trop chargé et probablement à simplifier avant de le découper. iteration-plan a été moins éprouvé. Ce sont des pistes à vérifier, pas des diagnostics automatiques du code actuel.

Les tests de réflexion ont produit des préférences divergentes entre l'auteur, ChatGPT et Claude. Ne pas transformer le thinking en règle universelle : comparer qualité, latence, troncature et robustesse avec le modèle réellement utilisé.

### 5.2 Expérience Maya — Les Yeux de Rubis (27 novembre)

Expérience hors Cadence, avec Qwen et MiniMax H3 Image :
- A : scénario + storyboard GPT, 30 vignettes (9/12/9), histoire lisible.
- B : Qwen monolithique, 18 vignettes (6/6/6), manque de granularité.
- C : Qwen sectorisé scénariste/réalisateur/storyboarder, 32 vignettes (10/13/9), progression et adaptation améliorées.
- D : scénario GPT puis réalisation/storyboard Qwen, 48 vignettes (13/19/16), meilleure expression de certains moments mais sur-segmentation.
- D bis : repagination contrôlée en 10 planches, 48 descriptions, sans case noire dans la sortie textuelle ; cela ne prouve pas l'absence de défauts dans les rendus image.

Enseignement : la sectorisation peut aider les modèles locaux ; davantage de vignettes n'est pas synonyme de meilleure qualité. Les planches trop denses nuisent à la lisibilité. Ces expériences ne justifient pas à elles seules une architecture figée.

### 5.3 Storyboard : remettre en question sa place (30 novembre)

Règles historiques : une image par plan, six vignettes maximum par planche, au moins une planche par scène, pagination si nécessaire ; planification avec plansMinimum calculé depuis la durée cible et une durée maximale de 10 secondes. Ces règles étaient liées à une approche de production antérieure et ne doivent pas être reconduites aveuglément.

Observation récente de l'auteur après rendus vidéo : le modèle vidéo peut étonnamment bien s'accommoder d'un storyboard médiocre. La qualité des références graphiques et surtout la qualité du prompt vidéo semblent peser très fortement sur le rendu final. Il s'agit d'une observation expérimentale, non d'une preuve que le storyboard est inutile.

Questions ouvertes :
- Quel rôle apporte réellement le storyboard : prévisualisation humaine, contrôle narratif, cadrage, continuité, référence technique ou combinaison ?
- Peut-on distinguer les références visuelles haute qualité des vignettes de prévisualisation ?
- Faut-il générer les prompts de planches ensemble pour partager le contexte ?
- Quel niveau de découpage et quel nombre de shots par clip sont utiles ? Une limite de trois shots a été observée et reste à expliquer dans le labo.
- Peut-on isoler expérimentalement l'apport des références, du prompt vidéo et du storyboard ?

Ne pas supprimer le storyboard ni réarchitecturer la chaîne de production sur cette seule base pendant l'audit P1.

## 6. Sources de vérité à rechercher dans le dépôt

- Instructions AGENTS.md et documentation du projet.
- Branche de refonte et périmètre exact de la phase 0 P1.
- Documents 00-synthese-et-arbitrages.md, 02-architecture-cible.md, 03-feuille-de-route.md, et éventuelles versions ou équivalents.
- Contre-audits et décisions de Claude, dont Y-contre-audit-v2.md si présent.
- Branches/labos qualité et scène, traces et protocoles expérimentaux lorsqu'ils sont disponibles et pertinents.
- Contrats/types, orchestrateurs, skills/prompts, adaptateurs et tests réellement concernés par P1.

Les noms ci-dessus proviennent des échanges et peuvent différer dans Git. Ne pas inventer de chemin ni supposer qu'un fichier existe. Si la documentation se contredit, dater les décisions, identifier leur provenance et signaler le conflit. Les décisions plus récentes explicitement validées prévalent sur les anciennes hypothèses ; le code prouve l'état de l'implémentation, pas à lui seul l'intention de l'auteur.

## 7. Protocole du premier audit

1. Inspecter l'état Git, la branche, le commit, les instructions et les modifications locales. Identifier la base de comparaison pertinente.
2. Lire le plan de refonte, isoler les critères d'acceptation de phase 0 P1 et établir son périmètre. Ne pas confondre les tâches des phases ultérieures avec des défauts de P1.
3. Examiner le diff et les fichiers connexes nécessaires : interfaces, dépendances, comportement, compatibilité, migration, gestion des erreurs et tests.
4. Vérifier la conformité aux critères et la préservation des fonctionnalités attendues. Rechercher particulièrement les responsabilités dupliquées, couplages cachés, pertes de connaissance, contrats incohérents et régressions.
5. Exécuter uniquement les vérifications locales pertinentes, non destructives et raisonnablement peu coûteuses ; ne pas déclencher de génération image/vidéo ni d'appels LLM coûteux. Indiquer exactement les commandes, résultats et vérifications non effectuées.
6. Produire le rapport avant toute proposition d'implémentation. Distinguer problème démontré, risque plausible, hypothèse et préférence de conception. Ne pas inventer de finding pour remplir le rapport.

## 8. Format du rapport attendu

Répondre en français, avec les références fichier:ligne et le commit audité. Les éventuels prompts système proposés ultérieurement seront en anglais.

- **Verdict :** validable / validable avec réserves / non validable / non concluant, avec justification.
- **Périmètre :** branche, SHA, base Git, critères P1 et limites.
- **Findings :** par gravité P0 (bloquant critique), P1 (majeur), P2 (modéré), P3 (mineur), indépendamment des noms de phases. Pour chaque finding : preuve, impact, scénario de reproduction lorsque possible et correction minimale proposée.
- **Conformité :** critère par critère, satisfait / partiel / non satisfait / non vérifié.
- **Vérifications :** tests exécutés et résultats, tests manquants, limites d'accès ou d'environnement.
- **Arbitrages :** uniquement les décisions humaines réellement nécessaires, avec options et conséquences. Distinguer améliorations hors périmètre et corrections requises.
- **Conclusion :** prochaines actions prioritaires, sans modifier le dépôt.

Un audit peut parfaitement conclure qu'il n'y a pas de défaut significatif. La rigueur prime sur la quantité de remarques.

## 9. Mode de collaboration au long cours

Travailler avec l'auteur, non à sa place. Réponses directes, conversationnelles, pas de cours interminables. Pour les choix évidents, proposer un défaut raisonnable et le signaler. Pour les décisions structurantes ou irréversibles, demander un arbitrage. Respecter les décisions déjà prises et les rouvrir uniquement lorsqu'une preuve ou un nouveau résultat expérimental le justifie.

Claude et Codex peuvent produire des contre-audits indépendants. Comparer les arguments aux preuves et non à l'autorité du modèle. Après validation de l'auteur seulement, passer à l'implémentation, avec périmètre clair et tests adaptés.

**Démarrage :** lis les instructions du dépôt et ce handoff, identifie la branche de refonte et les critères de phase 0 P1, puis réalise l'audit initial en lecture seule. Si des éléments sont indisponibles, avance sur les parties vérifiables et signale les limites.
