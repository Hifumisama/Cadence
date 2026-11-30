# Cadence — Fondations R&D : synthèse et guide de lecture

29 novembre 2026 — six chantiers conceptuels clôturés. Dossier destiné à l'auteur et à Claude avant audit du code.

## Objet

Cadence est un co-créateur de courts-métrages. Il doit comprendre et préserver la vision de l'auteur, contribuer activement à sa maturation et résoudre les difficultés relevant de son autonomie. L'auteur humain conserve la décision finale. Le constat de départ est que plusieurs skills cumulent des missions narratives, artistiques et techniques, ce qui complique leur évolution et la maîtrise des résultats.

## Guide de lecture

| Document | Objet |
|---|---|
| [01](cadence-rd-01-cartographie.md) | Connaissances nécessaires à l'œuvre, co-création et pertinence |
| [02](cadence-rd-02-responsabilites.md) | Missions, frontières et autorités |
| [03](cadence-rd-03-contrats-connaissances.md) | Contrats, intégration, provenance, dépendances et variantes |
| [04](cadence-rd-04-orchestration-production.md) | Objectifs, orchestration, moteurs et coûts |
| [05](cadence-rd-05-experience-cocreation.md) | Parcours et interactions auteur |
| [06](cadence-rd-06-qualite-validation.md) | Évaluation croisée et stratégie expérimentale |
| [Mandat](cadence-rd-07-mandat-audit-claude.md) | Travail demandé à Claude avant toute implémentation |

La feuille de route à six chantiers remplace les anciennes propositions à dix chantiers. Les documents historiques sont conservés sans modification ; en cas de divergence, appliquer les décisions explicites les plus récentes et signaler les contradictions plutôt que les résoudre silencieusement. La présente synthèse facilite la lecture, sans remplacer les justifications des comptes rendus.

## Principes structurants

1. Co-création : Cadence propose, comprend les contradictions et respecte les arbitrages de l'auteur. L'entretien n'est pas un interrogatoire.
2. Formulaire court : durée cible, langue ou absence de dialogues, style graphique, présence musicale. Le genre et le ton ne sont pas imposés en amont. L'entretien s'adapte au pitch, au scénario fourni ou à l'absence d'idée ; il s'arrête dès que la prochaine création est possible dans le respect de la vision.
3. Le scénario est la colonne vertébrale narrative : événements visibles, causalité, progression, décisions et informations accessibles au spectateur. La dramaturgie guide l'écriture et peut être enrichie par elle. La réalisation décide comment montrer, en pensant globalement l'image et le son avant le découpage.
4. La diégèse décrit les entités, règles et états pertinents ; pas de simulation exhaustive. Fournir l'état complet utile au moment traité, sans obliger chaque spécialité à reconstruire les scènes précédentes. Les détails purement visuels n'ont pas besoin de justification narrative.
5. Les identités et intentions artistiques sont indépendantes des moteurs. Explorer prioritairement des ressources réutilisables (personnage, lieu, selon les besoins), puis consolider les conventions. L'affiche, si créée comme représentation du film, doit respecter les identités retenues.
6. Création distribuée, intégration commune : les responsabilités reçoivent un contexte riche et rendent des résultats et contributions. Elles ne s'appellent pas mutuellement de manière incontrôlée. Préférer le code déterministe pour préparation et intégration lorsque possible.
7. Distinguer provenance, autorité, maturité, portée et dépendances lorsque pertinent. Les déductions ne sont pas automatiquement certaines. Une seule version active du film, avec variantes locales et références identifiables. Ne pas supprimer ni régénérer automatiquement en cascade.
8. Séparer intention audiovisuelle, plan cinématographique, clip technique et résultat produit. Les adaptateurs traduisent selon les capacités réelles des moteurs. Si une adaptation modifie une décision artistique, la responsabilité créative concernée arbitre dans son autonomie ; l'auteur intervient si sa vision ou un engagement important est remis en cause.
9. Orchestration par objectifs et dépendances. Production hybride prioritaire, phases complètes ou film entier automatisables si l'auteur le souhaite. Itération à toute échelle : ressource, plan, clip, scène, séquence, film. Optimiser les swaps sans contourner les dépendances.
10. Atelier libre avec parcours recommandé, conversation globale et interactions contextuelles. Transparence progressive, sans imposer à l'auteur de piloter la technique.
11. Convergence : révisions motivées, ciblées et bornées. Pas de relance automatique illimitée. Contrôles déterministes en production, diagnostic qualitatif principalement à la demande de l'auteur.
12. Évaluation croisée : auteur, GPT, Claude et éventuellement modèle local ; divergences documentées, arbitrage artistique humain. Comparer à une référence, mesurer les coûts et vérifier les rendus réels.

## Contraintes et points à éprouver

Le contexte local rapporté est une RTX 5070 Ti (16 Go VRAM), 64 Go RAM et des modèles qui ne cohabitent pas en mémoire ; les swaps coûtent du temps. Le moteur vidéo utilisé impose actuellement dans le workflow une limite pratique de dix secondes par génération, à vérifier sur l'état du code et les réglages effectifs. Ces limites ne doivent pas être gravées dans les connaissances créatives. La qualité optimale des contextes riches, du raisonnement, de la sectorisation, du découpage, des contrôles et de l'ordonnancement reste à mesurer.

## Ce que le dossier ne décide pas

Nombre de skills ou d'agents, schémas de base, API, orchestrateur, représentation physique des dépendances, budgets précis, seuils qualitatifs, format définitif des interfaces et stratégie de migration. Ces décisions appartiennent au plan d'architecture après audit. Aucun changement de code n'est autorisé par la seule remise du dossier.
