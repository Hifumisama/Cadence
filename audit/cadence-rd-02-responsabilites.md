# Cadence — R&D fondamentale
## Chantier 02 : identification des responsabilités et périmètres décisionnels

**Version :** 0.1 — consolidation des échanges du 29 novembre 2026  
**Statut :** chantier conceptuel clôturé ; contrats, architecture et validation expérimentale à venir.  
**Référence :** `cadence-rd-01-cartographie.md`  
**Destinataires :** auteur du projet, ChatGPT, Claude et futurs contributeurs.

> Ce document identifie les missions nécessaires à la co-création d'un film. Il ne prescrit ni un nombre d'agents, ni un découpage en skills, ni un pipeline logiciel définitif. Les six familles constituent une organisation conceptuelle validée dans la discussion, et non six composants à implémenter.

## 1. Objectif et méthode

Le chantier 01 a identifié les connaissances nécessaires à la création d'une œuvre audiovisuelle, leur évolution et les principes de co-création. Le chantier 02 répond à une autre question : **que doit savoir faire Cadence avec ces connaissances ?**

Le constat initial demeure : des skills historiques cumulent plusieurs missions narratives, artistiques et techniques. La refonte doit repartir des besoins de création plutôt que reproduire les frontières du code actuel. Une responsabilité désigne ici une mission et un périmètre d'autorité, indépendamment de la manière de l'exécuter.

L'objectif est de séparer les décisions qui concernent l'œuvre, les connaissances nécessaires à ces décisions et les opérations permettant leur concrétisation. Il ne s'agit pas de multiplier les appels au modèle local ou les points de validation humaine.

### Méthode de transmission et d'audit — décision de l'auteur

L'auteur souhaite achever **l'ensemble des dix chantiers R&D** avant de transmettre le corpus à Claude. Claude devra alors analyser les fondations en regard du code réel de Cadence, auditer les écarts et élaborer un véritable plan d'architecture. Les modifications du code interviendront à ce stade ultérieur, et non pendant la construction des fondations.

Le présent document ne définit pas la liste exhaustive des dix chantiers : leur numérotation et leurs périmètres restants devront être consolidés séparément. Aucun audit complet du code ni changement de dépôt n'a été réalisé pour ce compte rendu.

## 2. Vue d'ensemble des responsabilités

| Famille | Mission principale | Frontière essentielle |
|---|---|---|
| Accompagnement de l'auteur | Comprendre, stimuler et préserver sa vision | Ne pas transformer la co-création en interrogatoire ou substituer sa volonté à celle de l'auteur |
| Construction narrative | Construire la dramaturgie et son incarnation scénaristique | Ne pas assurer la totalité de la simulation du monde, de la conception artistique ou de la fabrication |
| Gestion de la diégèse | Maintenir les connaissances fictionnelles et leurs états pertinents | Ne pas monopoliser leur création ni inventer des détails inutiles |
| Conception artistique | Développer les identités et la cohérence artistique | Ne pas confondre une identité avec un prompt propre à un moteur |
| Réalisation audiovisuelle | Transformer le récit en expérience audiovisuelle | Ne pas confondre le découpage artistique avec le découpage des générations |
| Fabrication et adaptation | Rendre la proposition réalisable avec les outils disponibles | Ne pas modifier silencieusement les décisions créatives |

Ces familles peuvent partager des connaissances et s'enrichir réciproquement. Elles ne constituent ni un ordre d'exécution obligatoire ni une séparation imposant un agent pour chaque mission.

## 3. Accompagnement de l'auteur

### Missions identifiées

| Mission | Description |
|---|---|
| Compréhension | Identifier les intentions, contraintes, préférences et délégations exprimées par l'auteur. |
| Stimulation créative | Proposer des idées pertinentes, y compris lorsqu'une vision n'est pas encore formée. |
| Confrontation | Détecter prioritairement les contradictions entre intentions ; proposer des alternatives argumentées. |
| Arbitrage de l'entretien | Déterminer quand approfondir, proposer, différer ou engager la création. |
| Préservation de la vision | Maintenir la fidélité aux intentions et décisions humaines dans l'ensemble du projet. |
| Évaluation de la fidélité | Examiner ponctuellement une proposition pour relever les divergences et suggérer des corrections. |

### R01 — Fidélité distribuée et évaluation identifiable

**Accord explicite : combinaison des approches A et B.** Chaque responsabilité créative doit respecter les intentions et contraintes de l'auteur dans son propre périmètre. Une responsabilité d'évaluation de cette fidélité peut également être mobilisée ponctuellement pour examiner une proposition importante.

La seconde mission ne décharge pas les autres responsabilités de leur obligation de fidélité et ne doit pas devenir une surveillance permanente. Elle ne justifie pas à elle seule un agent dédié.

Exemple : si l'auteur veut un film sans dialogue, une proposition scénaristique de paroles d'adieu ne respecte pas le cadre. Le scénariste doit l'éviter ; une évaluation ponctuelle peut repérer une violation résiduelle.

### Limites

L'accompagnement ne doit pas recueillir toutes les connaissances du film avant de laisser créer. Le formulaire établit le cadre ; l'entretien s'achève dès qu'une proposition pertinente peut être construite dans la marge de manœuvre accordée. L'auteur reste l'autorité finale. Les mécanismes de délégation, les seuils de consultation et les déclencheurs d'évaluation restent à formaliser.

## 4. Construction narrative

### Missions identifiées

| Mission | Description |
|---|---|
| Construction dramaturgique | Développer enjeux, objectifs, obstacles, conflits, causalité, progression émotionnelle et distribution des informations au spectateur. |
| Écriture scénaristique | Incarner ces intentions dans des événements, actions, comportements et dialogues utiles au film. |
| Évaluation narrative | Identifier les incohérences, faiblesses dramaturgiques et divergences vis-à-vis de la vision de l'auteur. |

Le scénario ne doit pas être jugé essentiellement à la qualité de sa prose. Il doit rendre intelligibles les actions et leur fonction dans le récit, les décisions qui font progresser l'intrigue, l'évolution des personnages et les révélations. Il peut inclure des détails expressifs lorsqu'ils servent cette fonction, sans fixer inutilement l'exécution cinématographique.

### R02 — Construction réciproque plutôt qu'exécution descendante stricte

**Accord explicite : approche B.** La dramaturgie fournit un cadre à l'écriture, mais l'écriture peut faire émerger des idées qui enrichissent ce cadre. Elle n'est pas une simple exécution mécanique.

Exemple : en écrivant le conte du dragon et du deuil, le scénariste imagine que la petite fille perd le médaillon de son père dans une rivière, puis que le dragon le lui rapporte. Cette invention peut renforcer leur relation et la symbolique du récit, même si elle n'était pas prévue initialement.

### R03 — Convergence créative et prévention des boucles

**Accord explicite.** Une remontée créative ne déclenche pas automatiquement une nouvelle exécution des responsabilités concernées. Il faut distinguer proposer une modification et être autorisé à l'appliquer.

| Situation | Comportement de référence |
|---|---|
| Enrichissement compatible avec la dramaturgie existante | Intégrer dans la marge déléguée, sans relancer la construction dramaturgique. |
| Enrichissement dramaturgique non structurant | Intégrer et signaler l'enrichissement lorsque pertinent. |
| Remise en cause de la structure dramaturgique | Soumettre une modification à l'arbitrage de la responsabilité compétente. |
| Remise en cause de la vision de l'auteur | Consulter l'auteur avant d'appliquer le changement. |

Garde-fous retenus :

- Motiver les révisions par un besoin concret ; une idée différente n'est pas nécessairement meilleure.
- Corriger de manière ciblée, sans reconstruire systématiquement l'ensemble.
- Borner le budget des révisions autonomes.
- Arrêter lorsque la proposition satisfait suffisamment les objectifs et contraintes retenus, plutôt que rechercher une perfection indéfinie.
- Si un problème important subsiste après épuisement du budget, le signaler et demander un arbitrage approprié, sans boucler silencieusement.

Le budget exact, les critères mesurables, l'autorité d'arbitrage et le mécanisme de suivi des révisions restent ouverts. La convergence est un principe de conception, pas une garantie déjà démontrée.

### Frontières

La dramaturgie et le scénario sont des missions distinctes, pas nécessairement deux agents ou deux appels. La construction narrative détermine les conséquences importantes pour l'histoire, mais ne calcule pas toutes les conséquences physiques du monde. Elle contrôle les informations accessibles au spectateur ; la réalisation choisit les moyens audiovisuels de les transmettre.

## 5. Gestion de la diégèse

### Missions identifiées

| Mission | Description |
|---|---|
| Constitution | Définir les entités, leurs caractéristiques, leurs relations et les règles utiles du monde. |
| Enrichissement | Compléter les connaissances selon les besoins du récit et de la réalisation. |
| Gestion des états | Fournir les états pertinents des entités aux moments concernés du récit. |
| Cohérence diégétique | Identifier et résoudre, dans son périmètre, les contradictions fictionnelles. |

### R04 — Création distribuée, consolidation commune

**Orientation retenue à l'issue de la discussion.** Une responsabilité créative peut inventer une entité lorsqu'elle en a besoin, sans interrompre automatiquement son travail pour solliciter une autre spécialité. La gestion de la diégèse consolide ensuite les connaissances utiles, les rend accessibles et les maintient cohérentes.

Exemple : le scénario invente un garde forestier. Il définit les caractéristiques nécessaires à sa fonction narrative. La gestion de la diégèse consolide son identité et ses relations ; la conception artistique développe sa représentation lorsque celle-ci devient nécessaire.

La centralisation désigne ici une responsabilité de maintien cohérent et d'accès aux connaissances, non une base de données unique ou un composant logiciel imposé. L'auteur a confirmé la compréhension générale du modèle centré sur le scénario ; le mécanisme exact de consolidation n'a pas fait l'objet d'un arbitrage technique séparé.

### R05 — Distinguer caractéristique, événement et état

**Rappel du chantier 01, appliqué aux responsabilités.** Le récit établit les transformations importantes ; les connaissances diégétiques permettent d'en consulter les conséquences pertinentes sans relire toutes les scènes.

| Nature | Exemple |
|---|---|
| Caractéristique | Le médaillon a été offert par le père. |
| Événement | La petite fille perd le médaillon dans la rivière. |
| État | Lors de sa rencontre suivante, elle ne le porte plus. |

Une représentation des états ne doit pas devenir une deuxième source de vérité contradictoire. Le choix entre calcul, matérialisation, extraction et autres mécanismes reste à étudier dans les contrats et l'architecture.

La diégèse ne doit pas simuler exhaustivement le monde : seules les connaissances pertinentes pour le récit et sa matérialisation sont nécessaires. Un détail purement visuel (cicatrice, texture) n'a pas à recevoir une justification narrative artificielle.

## 6. Conception artistique

### Missions identifiées

| Mission | Description |
|---|---|
| Direction artistique | Développer et maintenir les conventions artistiques communes à l'œuvre. |
| Conception des personnages | Développer leurs identités visuelles et, lorsque pertinent, vocales. |
| Conception des lieux | Développer leur apparence et leur organisation spatiale utile. |
| Conception des objets | Développer leurs apparences et particularités utiles à la représentation. |
| Consolidation artistique | Exploiter les références retenues pour préserver les identités et la cohérence des créations suivantes. |

Le chantier 01 a établi que l'exploration artistique peut s'appuyer sur des ressources réellement utiles à la production, par exemple un personnage principal et un lieu principal. Cette paire reste une piste expérimentale, non un passage obligatoire. Une affiche de film ne doit pas promettre des identités qui ne seront pas conservées ; une référence d'ambiance exploratoire est un objet distinct.

### R06 — Indépendance des connaissances artistiques vis-à-vis du moteur

**Accord explicite : approche B.** La conception artistique décrit l'identité et la représentation souhaitées, indépendamment de la syntaxe du moteur utilisé. Une responsabilité technique traduit ces connaissances en instructions de génération adaptées au moteur, avec les paramètres, références et dépendances nécessaires.

| Connaissance du projet | Instruction de fabrication |
|---|---|
| Dragon élancé, écailles nacrées, regard bienveillant | Prompt et références adaptés à un moteur d'image précis |
| Identité visuelle commune, matières picturales | Paramètres et procédés permettant de s'en approcher |
| Identité vocale d'un personnage | Conditionnement ou configuration compatible avec un moteur vocal |

Les identités doivent rester exploitables même si MiniMax H3 est remplacé ou complété. La technique reste néanmoins une source d'informations de faisabilité : l'indépendance du modèle créatif ne signifie pas que tous les moteurs sont capables de tout réaliser. Un adaptateur ne peut pas garantir une capacité absente de son moteur.

L'adaptateur pourrait être déterministe, fondé sur un modèle ou hybride. Aucun choix n'est arrêté. La représentation spatiale minimale des lieux et les modalités de construction des références validées restent à approfondir.

## 7. Réalisation audiovisuelle

### Missions identifiées

| Mission | Description |
|---|---|
| Vision de réalisation | Définir le langage audiovisuel global du film avant le découpage. |
| Mise en scène | Déterminer le jeu, les déplacements, les interactions et l'organisation spatiale des actions. |
| Découpage | Construire les plans et leur articulation au service du récit. |
| Expression sonore | Penser le son et l'image conjointement, y compris les silences et les révélations sonores. |
| Planification temporelle artistique | Définir rythme, durées souhaitées, respirations, transitions et progression audiovisuelle. |
| Adaptation | Ajuster la réalisation aux résultats effectifs lorsque nécessaire, dans le respect du récit. |

La réalisation doit appréhender le film entier, pas seulement optimiser chaque scène isolément. La progression des ambiances visuelles lui est confiée. La fabrication du son peut être conjointe à la vidéo ou distincte en fonction des outils, sans changer l'intention audiovisuelle.

### R07 — Séparer le plan cinématographique du clip de génération

**Accord explicite : approche B.** Le découpage cinématographique décrit l'expérience voulue ; le découpage technique organise sa fabrication selon les capacités disponibles.

- Un plan cinématographique est une unité de réalisation artistique.
- Un clip de génération est une unité de fabrication technique.
- Un clip peut contenir plusieurs plans si le moteur le permet.
- Un plan peut nécessiter plusieurs clips si des raccords adéquats sont réalisables.

Exemple : un travelling continu de 25 secondes peut être une intention de réalisation valide, alors que le moteur actuellement utilisé par Cadence est limité à des générations de 10 secondes dans la configuration retenue. La planification technique recherche une solution ; si elle ne peut obtenir le résultat voulu, elle remonte le problème à la réalisation.

L'indépendance du découpage ne justifie pas des propositions systématiquement irréalisables : les contraintes de faisabilité doivent pouvoir être communiquées, sans figer les décisions créatives dans les particularités d'un moteur.

### R08 — Montage intentionnel et montage effectif

**Rappel du chantier 01.** Le découpage et les durées sont des intentions de réalisation, susceptibles d'être adaptées aux productions effectives. La génération itérative, clip par clip, est déjà présente selon l'auteur et permet des corrections ou adaptations successives. Il ne faut pas assimiler cette pratique à une analyse automatique de toutes les vidéos.

La responsabilité de réalisation définit les changements artistiques ; les opérations de montage et de fabrication les concrétisent. La forme exacte des échanges et la répartition des opérations de montage restent à préciser.

## 8. Fabrication et adaptation

### Missions identifiées

| Mission | Description |
|---|---|
| Gestion des capacités | Connaître les possibilités, limites et modalités des moteurs disponibles. |
| Planification technique | Transformer les intentions créatives en opérations réalisables. |
| Traduction technique | Construire les prompts, paramètres et références appropriés. |
| Exécution | Orchestrer les opérations, chargements de modèles et dépendances. |
| Gestion des ressources | Maintenir fichiers, versions, références et dépendances de production. |
| Diagnostic | Examiner les problèmes signalés par l'auteur et identifier les écarts utiles à résoudre. |
| Adaptation technique | Proposer et exécuter des solutions compatibles avec les décisions créatives. |

### R09 — Respect des périmètres décisionnels avec autonomie

**Accord explicite : approche B avec souplesse.** La fabrication résout les difficultés techniques dans son périmètre. Lorsque la solution implique une modification créative, elle fournit les alternatives et transmet l'arbitrage à la responsabilité compétente. Cette dernière peut agir dans sa marge de manœuvre sans solliciter systématiquement l'auteur.

| Modification | Autorité de référence |
|---|---|
| Reformuler un prompt sans modifier l'intention | Fabrication |
| Ajuster une résolution intermédiaire sans changer le résultat attendu | Fabrication |
| Fractionner une génération sans modifier le découpage artistique voulu | Fabrication |
| Remplacer un travelling continu par plusieurs plans visibles | Réalisation |
| Supprimer ou remplacer un événement narratif | Construction narrative, dans la délégation accordée |
| Modifier une identité artistique de référence | Conception artistique, sous réserve des validations et engagements existants |
| Modifier une intention fondamentale ou une contrainte explicite | Auteur |
| Remettre en cause un engagement coûteux | Arbitrage éclairé avec l'auteur selon les conséquences |

Les exemples d'autorité ne constituent pas une matrice exhaustive. Une même modification peut affecter plusieurs domaines ; son traitement dépend de ses conséquences et de l'autorité réellement déléguée.

### R10 — Accessibilité et abstraction de la complexité technique

**Accord explicite.** L'auteur ne doit pas devenir expert des modèles, prompts, paramètres, swaps ou mécanismes internes pour réaliser un film. Cadence doit résoudre les difficultés autonomisables et mobiliser ses spécialités sans exposer systématiquement leur coordination à l'utilisateur.

Trois niveaux d'intervention : difficulté technique (résolution autonome) ; adaptation créative compatible avec la vision (arbitrage dans le périmètre délégué) ; changement de vision ou engagement important remis en cause (consultation humaine).

### R11 — Analyse des résultats à la demande

**Rappel du chantier 01.** L'analyse audiovisuelle par modèle est déclenchée lorsqu'un auteur signale un problème. Une analyse permanente est incompatible avec l'objectif de fluidité sur la machine locale, notamment en raison des swaps entre LLM et modèles de génération. Les vérifications techniques simples et déterministes peuvent rester automatiques lorsque leur coût est faible.

Une production observée peut différer des intentions. Le diagnostic peut conduire à conserver le résultat, corriger la fabrication, adapter la réalisation suivante ou proposer une révision narrative. La régénération n'est pas une réponse automatique à chaque écart.

## 9. Articulation générale : le scénario comme colonne vertébrale

**Accord conceptuel.** C'est le scénario, et non le scénariste en tant que responsable, qui structure une grande partie des besoins de l'œuvre. Il ne constitue pas l'unique source de connaissances ni une autorité supérieure sur toutes les décisions artistiques.

```mermaid
flowchart TD
  A[Vision de l'auteur et cadre] --> D[Dramaturgie]
  D --> S[Scénario]
  S --> W[Connaissances diégétiques]
  W --> S
  S --> V[Conception artistique]
  S --> R[Réalisation audiovisuelle]
  W --> V
  W --> R
  V --> R
  V --> F[Fabrication technique]
  R --> F
  F -. Observations et propositions ciblées .-> R
  F -. Besoins de faisabilité .-> V
```

Ce graphe illustre des dépendances de connaissances, non des appels automatiques ni un pipeline obligatoire. Les intentions de l'auteur s'appliquent transversalement ; les connaissances diégétiques peuvent précéder le scénario. Les remontées créatives sont bornées par R03 et les modifications par R09.

### Exemple transversal : le pont suspendu

Le scénario établit que la petite fille traverse un vieux pont qui s'effondre derrière elle.

- La construction narrative détermine pourquoi cet événement compte dans l'histoire.
- La diégèse établit le pont et son changement d'état, ainsi que les conséquences pertinentes.
- La conception artistique définit son apparence et son identité visuelle.
- La réalisation organise les actions, la tension, les cadrages et le fracas de l'effondrement.
- La fabrication détermine les opérations et les références nécessaires selon le moteur disponible.

Si la fabrication ne peut produire l'effondrement comme prévu, elle recherche des alternatives techniques. Un changement de découpage relève de la réalisation ; supprimer l'effondrement relève de la construction narrative ; modifier un fondement de l'œuvre relève de l'auteur. Aucun de ces passages ne doit déclencher par défaut une réécriture complète du projet.

## 10. Principes transversaux consolidés

| Principe | Implication attendue |
|---|---|
| Séparation des responsabilités | Chaque mission apporte une valeur propre sans reconstruire systématiquement le travail des autres. |
| Fidélité distribuée | Toutes les spécialités respectent la vision ; une évaluation ponctuelle peut renforcer cette fidélité. |
| Indépendance des moteurs | Les connaissances créatives sont pérennes ; les méthodes de fabrication peuvent évoluer. |
| Convergence créative | Les propositions circulent sans déclencher de boucles automatiques ; les révisions sont ciblées et bornées. |
| Autonomie encadrée | Cadence arbitre ce qui lui est délégué, sans modifier silencieusement les décisions hors périmètre. |
| Consolidation des connaissances | Création distribuée et accès cohérent aux connaissances pertinentes. |
| Engagement progressif | Les changements coûteux sont éclairés par leurs conséquences ; les validations ne deviennent pas des arrêts systématiques. |
| Accessibilité | La coordination et les difficultés techniques ne sont pas imposées à l'auteur. |
| Sobriété de calcul | Éviter les appels et swaps inutiles, les révisions sans fin et l'analyse audiovisuelle permanente. |

Ces propriétés sont des objectifs de conception. Leur bénéfice effectif, notamment en qualité, coût et latence, devra être vérifié expérimentalement.

## 11. Questions ouvertes pour la suite

| Question | Pourquoi elle reste ouverte |
|---|---|
| Autorité exacte et délégations | Distinguer les modifications autonomes, propositions et arbitrages humains sans rigidité excessive. |
| Contrats entre responsabilités | Déterminer les connaissances reçues, produites, modifiables et signalées ; définir les critères de suffisance. |
| Source de vérité et dépendances | Éviter les contradictions entre scénario, états diégétiques, références et ressources produites. |
| Consolidation des nouvelles entités | Définir le moment et la manière de rendre accessibles les créations distribuées. |
| Révisions et arrêt | Définir un budget, des motifs de révision concrets et un traitement des problèmes non résolus. |
| Frontière conception / réalisation | Préciser notamment la géographie utile des lieux, les identités vocales et les besoins contextuels. |
| Faisabilité technique | Déterminer comment communiquer les capacités des moteurs aux responsabilités créatives sans les enfermer dans un moteur. |
| Adaptateurs | Choisir les parts déterministes et génératives, et leurs interfaces. |
| Engagement et invalidation | Identifier les ressources potentiellement affectées par un changement et les décisions qui méritent une confirmation. |
| Évaluation narrative et artistique | Définir les points d'évaluation ponctuels compatibles avec les contraintes locales ; ne pas confondre avec l'analyse audiovisuelle à la demande. |
| Montage et adaptation | Définir comment le montage intentionnel s'articule avec les clips retenus et les modifications en cours de production. |

## 12. Consignes pour l'audit final de Claude

À l'issue des dix chantiers, le corpus R&D devra être considéré comme un ensemble cohérent. Il ne faut pas implémenter ce seul document isolément ni assimiler ses familles à six agents.

Pour le futur audit, il est recommandé de :

1. Relever les responsabilités réellement exercées par les composants et skills actuels, à partir du code, de leurs entrées, sorties et effets de bord.
2. Comparer ces responsabilités aux fondations consolidées ; identifier les recouvrements, responsabilités manquantes, dépendances et comportements déjà satisfaisants.
3. Préserver les mécanismes d'expérience utilisateur pertinents (formulaire, propositions créatives, validation et génération itérative) lorsque l'audit confirme leur adéquation.
4. Identifier les endroits où les connaissances créatives sont couplées à MiniMax H3 ou à ses contraintes ; proposer les abstractions justifiées, sans généralisation prématurée.
5. Vérifier les risques de boucles, de duplication de connaissances, d'invalidation de ressources et de surcoût des appels ou swaps.
6. Proposer un plan d'architecture et de migration argumenté, avec dépendances, étapes testables, risques et critères d'acceptation. Distinguer les décisions validées par l'auteur, les hypothèses à expérimenter et les choix d'implémentation à arbitrer.

Cette liste constitue une recommandation pour préparer l'audit, non un mandat d'exécution immédiate. La décision explicite de l'auteur est de différer la transmission du corpus et les changements de code jusqu'à l'achèvement des dix chantiers.

## 13. Clôture et prochain chantier

Les six familles ont été discutées et leurs principes principaux retenus. Les arbitrages explicites R01, R02, R03, R06, R07, R09 et R10 sont issus des réponses de l'auteur ; R04–R05 consolident sa compréhension de la diégèse et les acquis précédents ; R08 et R11 rappellent des décisions du chantier 01. Les inventaires détaillés et le graphe sont des formalisation de travail, non des contrats validés ligne par ligne.

**Prochaine étape : contrats entre responsabilités.** Identifier, sans encore imposer de format logiciel, les connaissances nécessaires à chaque mission, ses productions, son autorité de modification, ses conditions de clôture et le traitement des besoins ou contradictions qu'elle détecte.

Le chantier 02 est clôturé au niveau conceptuel. L'architecture, les contrats formels et la preuve expérimentale restent à construire.
