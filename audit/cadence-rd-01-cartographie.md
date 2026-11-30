# Cadence — R&D fondamentale
## Chantier 01 : cartographie des connaissances et principes de co-création

**Version :** 0.1 — consolidation des échanges des 28 et 29 novembre 2026  
**Statut :** référentiel de travail ; exploration conceptuelle clôturée, architecture et validation expérimentale à venir.  
**Destinataires :** auteur du projet, ChatGPT, Claude et futurs contributeurs.

> Ce document ne constitue ni une spécification logicielle, ni un inventaire de skills à implémenter. Il consolide les besoins et les principes discutés, en distinguant les accords des hypothèses et des questions encore ouvertes.

## 1. Origine et périmètre du chantier

Cadence vise la co-création d'un court-métrage avec son auteur humain, depuis une idée initiale jusqu'à une œuvre audiovisuelle. Le constat à l'origine de la refonte est que plusieurs skills historiques cumulent des responsabilités narratives, artistiques et techniques. Ils doivent parfois reconstruire des connaissances manquantes tout en produisant leur propre résultat, ce qui rend leurs comportements difficiles à maîtriser.

La démarche R&D repart des besoins de l'œuvre, indépendamment du découpage actuel des skills. Elle cherche à identifier les connaissances nécessaires, leur origine, leur évolution, leur usage et, dans un chantier ultérieur, les responsabilités et contrats associés.

### Hors périmètre à ce stade

- Fixer le nombre d'agents, de skills ou de phases d'exécution.
- Définir les schémas de base de données, les formats d'échange ou les prompts.
- Modifier le code ou les comportements existants.
- Imposer un pipeline séquentiel définitif.
- Affirmer l'exhaustivité expérimentale de la cartographie.

## 2. Philosophie fondatrice

### P01 — Co-création et autorité humaine

**Accord.** Cadence doit créer **avec** l'humain, et non simplement exécuter ses instructions ou créer intégralement à sa place. L'humain et Cadence peuvent tous deux contribuer à l'exploration créative ; l'auteur humain conserve l'autorité décisionnelle finale.

Cadence doit comprendre les intentions, détecter en priorité leurs contradictions, proposer des idées pertinentes, éventuellement suggérer une direction artistiquement différente, et respecter les arbitrages finaux. Une contradiction apparente mérite d'être expliquée en termes d'effet sur l'œuvre ; une préférence de Cadence ne justifie pas une modification silencieuse de la vision.

### P02 — Autonomie créative encadrée

**Accord.** L'auteur peut déléguer la création sans déléguer la décision finale. Cadence peut développer des propositions cohérentes sans faire valider chaque détail isolément. La validation d'ensemble est préférable aux interruptions répétées lorsque les choix restent compatibles avec la vision connue.

Exemple de référence : dans un conte sur le deuil, la couleur des écailles du dragon, leur disparition progressive et même l'identité du père décédé peuvent être proposées dans un ensemble narratif cohérent. En revanche, faire mourir la petite fille au dénouement mérite une consultation préalable si cela remet en cause le sens recherché.

**À préciser :** le seuil d'intervention, les délégations explicites et les modalités d'approbation. L'importance intrinsèque d'un choix ne suffit pas à définir ce seuil ; sa relation à la vision de l'auteur et son coût de révision comptent également.

### P03 — Préserver la vision sans la figer

**Accord de principe.** La vision peut mûrir au contact des propositions et des ressources produites. Une préférence initiale peut être affinée ou changée par l'auteur. Les décisions déjà engagées en production ne deviennent pas irrévocables, mais leur modification doit être éclairée par les conséquences possibles.

## 3. Nature, provenance et portée des connaissances

Les dimensions suivantes sont distinctes. Elles constituent un cadre d'analyse, pas un modèle de données validé.

| Dimension | Question | Exemples |
|---|---|---|
| Nature | Que représente la connaissance ? | Intention, vérité fictionnelle, décision artistique, contrainte, état, observation de production |
| Provenance | Comment apparaît-elle ? | Fournie, déduite, créée, observée |
| Autorité | Qui peut la décider ou la modifier ? | Auteur, Cadence dans un périmètre délégué, arbitrage humain |
| Statut | À quel point est-elle établie ? | Inconnue, proposition, validée, engagée, remplacée — vocabulaire provisoire |
| Portée | À quoi s'applique-t-elle ? | Œuvre, entité, séquence, scène, moment, plan, clip |
| Temporalité | Quand est-elle applicable ? | Permanente, intervalle diégétique, état ponctuel, version de production |

Une décision déléguée peut être créée par Cadence puis validée par l'auteur. « Déléguée » décrit une autorité, pas une provenance. Une connaissance absente peut correspondre à un fait non encore communiqué, à une idée non encore formée, à une décision déléguée ou volontairement reportée.

### Traitement des expressions de l'auteur

| Exemple | Traitement retenu |
|---|---|
| « Aucun dialogue. » | Contrainte claire à respecter ; ne pas relancer inutilement le débat. |
| « Le dragon représente le père décédé. » | Fondement narratif établi à préserver. |
| « Une forêt automnale, mais je suis ouvert à d'autres propositions. » | Garder la proposition initiale identifiable et offrir une alternative pertinente si nécessaire. |
| « J'aimerais un dragon majestueux. » | Interpréter l'intention et la concrétiser ; permettre un ajustement lorsque la représentation devient tangible. |

Le vocabulaire employé par l'auteur est un indice, pas une règle mécanique de classification. Le contexte et la signification réelle de ses propos doivent primer.

## 4. Le formulaire et l'entretien auteur

### P04 — Le formulaire établit le cadre

**Accord.** Conserver le principe du formulaire initial. Il recueille rapidement des choix structurants qui peuvent être formulés indépendamment d'une histoire détaillée.

| Connaissance | Rôle |
|---|---|
| Durée cible | Dimensionne la matière narrative et l'espace audiovisuel. |
| Langue des dialogues ou absence de dialogues | Détermine les moyens d'expression disponibles. |
| Style graphique parmi une sélection | Donne une orientation initiale, sans constituer une direction artistique complète. |
| Présence de la musique : aucune, discrète, présente | Oriente la place du langage musical. |

Le genre et la tonalité ont déjà été retirés du formulaire par l'auteur du projet parce qu'ils enfermaient la création trop tôt. Le public cible et l'émotion recherchée peuvent être pertinents, mais leur ajout au formulaire n'est pas décidé. Par défaut, les traiter dans le contexte de la discussion plutôt que multiplier les champs.

### P05 — L'entretien est un espace de maturation

**Accord.** L'entretien ne doit pas être un interrogatoire ni un remplissage exhaustif de fiche. Il permet de comprendre, préciser ou faire émerger une vision. Un même auteur peut fournir un scénario détaillé sur un projet et un pitch minimal sur un autre, ou déléguer certains aspects seulement.

Cadence adapte son comportement : recueillir une connaissance déjà formée, approfondir une intention, proposer des directions lorsque l'auteur manque d'idées, créer dans le cadre délégué, ou reporter une décision jusqu'à ce qu'elle devienne concrète. Le système existant de proposition d'accroche avant même la saisie de l'idée de l'auteur est compatible avec cette philosophie.

### P06 — Critère de suffisance de l'entretien

**Accord.** L'entretien initial se termine lorsqu'il existe suffisamment de matière et de liberté créative pour produire une première proposition narrative pertinente, sans trahir les intentions connues. Il ne se termine pas lorsque toutes les catégories de connaissances sont remplies.

Cas de référence : cadre de deux minutes, animation 3D, sans dialogue, musique présente ; pitch « une petite fille rencontre un dragon dans une forêt » ; Cadence propose un conte sur le deuil ; l'auteur apprécie la direction et demande de la développer. Cet échange peut suffire pour engager une proposition narrative soumise à validation.

L'entretien n'est pas nécessairement rouvert pour chaque inconnue. Les interventions humaines ultérieures peuvent être ciblées sur des propositions concrètes ou sur des arbitrages structurants. Aucun seuil numérique de questions ou mécanisme automatique de clôture n'est fixé à ce stade.

## 5. Cartographie consolidée des connaissances

### 5.1 Trois plans conceptuels

- **Diégèse :** ce qui existe et ce qui est vrai dans le monde fictionnel, y compris les états à différents instants.
- **Récit :** les événements retenus, leurs fonctions, leur enchaînement et la distribution des informations au spectateur.
- **Expression audiovisuelle et fabrication :** comment le récit devient perceptible et comment les ressources sont effectivement produites.

La vision de l'auteur et le cadre de l'œuvre orientent ces trois plans. La continuité, les dépendances, la validation et la qualité les traversent. Cette distinction conceptuelle ne dicte pas une structure de stockage ou un découpage des responsabilités.

### 5.2 Inventaire de référence

Le tableau ci-dessous est une synthèse organisée des domaines discutés, enrichie de catégories de couverture utiles. Les détails non spécifiquement arbitrés ne doivent pas être considérés comme des exigences d'implémentation validées. Une catégorie peut être inutile pour une œuvre donnée.

| Domaine | Connaissances potentielles | Usage principal |
|---|---|---|
| Cadre de l'œuvre | Durée cible, langue, présence de dialogues, style graphique, place de la musique | Orienter les choix globaux |
| Vision de l'auteur | Prémisse, propos, thèmes, intentions, préférences, références, limites, délégations, décisions finales | Préserver et enrichir la vision |
| Expérience spectateur | Public si pertinent, émotions, compréhension, identification, suspense, ambiguïté, effet final | Évaluer la pertinence narrative et audiovisuelle |
| Monde fictionnel | Époque, géographie, histoire, cultures, règles physiques ou surnaturelles, technologies, relations sociales | Définir le contexte de vérité fictionnelle |
| Personnages | Identité, passé, culture, psychologie, désirs, besoins, peurs, capacités, relations, comportements, connaissances et croyances | Nourrir les actions et leur cohérence |
| Lieux et objets | Identité, fonction, relations, propriétés pertinentes, géographie, possessions | Permettre l'action et maintenir les continuités |
| Dramaturgie | Objectifs, obstacles, enjeux, conflits, causalité, dilemmes, rapports de force, évolution émotionnelle, résolution | Construire la progression et le sens |
| Récit et scénario | Événements, actions observables, conséquences narratives, ordre de présentation, moments dramatiques, dialogues si présents, dénouement | Déterminer ce qui se produit et pourquoi |
| Distribution des informations | Ce que chaque personnage sait, ignore ou croit ; ce que le spectateur comprend, anticipe ou découvre ; moments de révélation | Maîtriser suspense, empathie et surprise |
| États diégétiques | États physiques et émotionnels, blessures, positions, possessions, relations, état des lieux et objets, changements dans le temps | Connaître la situation pertinente au moment de la réalisation |
| Identité artistique globale | Stylisation, langage des formes, palette, traitement des matières, principes lumineux, motifs, cohérence esthétique | Unifier les représentations |
| Identités visuelles des entités | Apparence, silhouettes, traits distinctifs, vêtements, références validées, variantes nécessaires | Maintenir la reconnaissance visuelle |
| Organisation spatiale | Disposition et relations spatiales pertinentes, accès, orientations, repères, géographie utile aux actions | Prévenir les contradictions spatiales |
| Vision globale de réalisation | Langage audiovisuel, stratégie de mise en scène, progression des ambiances, approche du rythme et des révélations | Assurer la cohérence du film entier |
| Mise en scène et découpage | Jeu, expressions, gestuelle, déplacements, interactions, cadrages, composition, angles, mouvements, éclairage, articulation des moments | Traduire le récit en plans |
| Son | Identités et interprétations vocales, ambiances, bruitages, musique, silence, perspective acoustique, relations son-image | Construire l'expérience audiovisuelle |
| Montage et temporalité | Durées, ordre, rythme, ellipses, transitions, raccords, synchronisation, montage prévu et effectif | Articuler les ressources dans le temps |
| Capacités et procédés techniques | Modalités, modèles, formats, limites, références, prompts, paramètres, méthodes, ressources de calcul | Rendre la fabrication possible |
| Ressources produites | Images, vidéos, sons, versions, références retenues, dépendances, durées et autres métadonnées | Suivre ce qui a réellement été fabriqué |
| Observations et qualité | Écarts aux intentions, défauts, qualités inattendues, état audiovisuel observé, critères d'acceptation | Permettre l'itération et l'adaptation |
| Contraintes de production et diffusion | Temps de calcul, swaps, coûts, budget éventuel, droits et licences, format de livraison | Encadrer la faisabilité ; couverture à approfondir |

## 6. Scénario, dramaturgie et distribution des informations

### P07 — Le scénario sert le cinéma, pas la qualité littéraire

**Accord.** La prose peut être agréable à lire et utile pour apprécier une histoire, mais elle ne doit pas être la finalité du scénario de Cadence. L'accent porte sur les actions, leurs liens causaux, les événements, les décisions qui font progresser l'intrigue et l'évolution des personnages.

Le scénario doit également incarner les intentions dans des actions perceptibles : « elle refuse le deuil » ne suffit pas toujours ; « elle prépare deux tasses de chocolat et attend devant une chaise vide » donne une matière cinématographique concrète.

| Niveau | Exemple |
|---|---|
| Logique dramaturgique | La petite fille refuse d'accepter la disparition de son père. |
| Incarnation narrative | Elle prépare deux tasses et balance nerveusement les jambes devant une chaise vide. |
| Expression cinématographique | La réalisation choisit comment montrer ces gestes, les tasses et la chaise, par le cadrage, le son et le rythme. |

Le scénario inclut les détails qui servent le récit ou la dramaturgie ; il n'a pas à préciser tous les mouvements, les costumes, les éclairages ou les textures. Un détail change de pertinence si sa fonction change : un vêtement peut être une simple décision visuelle ou un objet narratif important.

### P08 — La maîtrise de l'information appartient au scénario

**Accord.** Le scénario détermine les informations que le spectateur doit connaître ou ignorer et les moments de révélation lorsqu'ils structurent le récit. La réalisation décide comment les rendre perceptibles.

Le père est décédé dans la diégèse ; la petite fille le sait ; le spectateur peut l'ignorer au début. Ces connaissances ne sont pas interchangeables. Les croyances erronées, les omissions et les anticipations doivent pouvoir être distinguées de la vérité fictionnelle lorsque cela est utile.

## 7. Diégèse, entités et continuité

### P09 — Les entités possèdent des connaissances indépendantes du scénario

**Accord.** Les personnages peuvent disposer de fiches projet contenant leur identité, psychologie, apparence, culture et autres propriétés pertinentes. Le récit consulte ces connaissances et peut les enrichir. La relation est réciproque : un trait du personnage peut inspirer un événement, et un besoin narratif peut conduire à créer un trait.

L'idée de fiches s'étend naturellement aux lieux et objets lorsque cela est utile. Leur organisation physique et technique n'est pas fixée. Les domaines narratif et visuel doivent rester distinguables, même si leurs connaissances concernent la même entité.

### P10 — Distinguer les caractéristiques, événements et états

**Accord sur le besoin.** Pour réaliser une scène, il est préférable de disposer directement de l'état pertinent des entités à cet instant, plutôt que devoir relire l'ensemble du récit pour retrouver chaque changement.

Exemple : le médaillon est un cadeau du père (caractéristique) ; la petite fille le perd en traversant une rivière (événement) ; elle ne le porte plus lors de sa rencontre avec le dragon (état).

**Hypothèse de conception :** le récit établit les transformations, et une représentation des états permet d'en consulter les conséquences. Ne pas imposer ici un stockage par snapshots, un calcul à la demande ou une source de vérité particulière. Éviter la duplication contradictoire.

### P11 — Pas de simulation exhaustive du monde

**Accord.** Le scénario ne doit pas devenir un simulateur de monde. Il décrit les conséquences utiles à l'histoire ; les autres conséquences pertinentes pour la production peuvent être déterminées ailleurs. Après une traversée de rivière, des vêtements mouillés peuvent être importants pour le raccord, mais la quantité d'eau absorbée ne l'est généralement pas.

La profondeur de la connaissance est déterminée par sa pertinence cinématographique. Une déduction doit rester distincte d'un fait fourni ou validé ; si plusieurs interprétations sont plausibles et que l'écart importe, une décision peut être nécessaire.

### Question ouverte — Géographie des lieux

Une référence visuelle ne suffit pas toujours à établir la disposition d'un espace. Une chambre peut être reconnaissable tout en présentant des positions incohérentes du lit, de la fenêtre et de la porte entre deux plans. Le besoin de continuité spatiale est identifié ; le choix entre géographie de référence explicite et organisation déterminée lors de la réalisation n'a pas été arbitré. La profondeur devrait dépendre des actions, des angles et des réutilisations du lieu.

## 8. Identité visuelle et direction artistique

### P12 — Distinguer identité fictionnelle, identité visuelle et représentation

**Accord.** Une caractéristique visuelle n'a pas besoin d'une justification narrative. Une cicatrice apparue dans une image de dragon et appréciée par l'auteur reste une caractéristique de sa représentation. Elle ne doit pas générer automatiquement une biographie ou un événement supplémentaire. Son origine ne devient matière narrative que si elle présente un intérêt pour le récit et si l'auteur souhaite l'exploiter.

Une image de référence retenue peut établir des connaissances nouvelles pour la continuité visuelle, indépendamment du scénario.

### P13 — Explorer à travers des ressources réutilisables

**Accord.** Le style choisi dans le formulaire fournit une orientation, non une esthétique complète. La direction artistique peut émerger progressivement de créations concrètes, sans ajouter un entretien artistique exhaustif ni produire systématiquement des images jetables.

**Piste expérimentale acceptée :** commencer par des ressources représentatives et utiles — par exemple le personnage principal et le lieu principal — pour établir un premier socle esthétique, puis développer les autres entités en cohérence avec lui. Ce choix n'est pas une règle universelle : certains films n'ont pas de personnage principal ou de lieu dominant.

Les conventions artistiques peuvent être prescriptives (orienter une création) ou descriptives (formaliser ce qui caractérise une création retenue). La façon de les extraire et de les exploiter reste à étudier.

### P14 — Ne pas confondre image d'ambiance et affiche

**Accord.** Une image exploratoire peut inspirer sans fixer les identités définitives. Une affiche de film, en revanche, doit représenter l'œuvre et ses personnages de façon suffisamment fidèle ; la traiter comme une simple image d'ambiance crée une promesse trompeuse. Elle peut donc être produite lorsque les identités sont suffisamment établies.

### P15 — La progression visuelle relève de la réalisation

**Accord.** Les ambiances, couleurs et traitements lumineux peuvent évoluer avec le récit sans rompre l'identité artistique globale. Il n'est pas nécessaire de créer une responsabilité autonome pour cette progression : la réalisation peut la prendre en charge, à condition d'appréhender l'ensemble de l'œuvre.

## 9. Réalisation audiovisuelle

### P16 — Une vision globale avant le découpage

**Accord.** La réalisation définit une vision globale du film avant de la concrétiser en plans. Elle doit comprendre les intentions de l'auteur, la dramaturgie, le récit et les connaissances pertinentes de la diégèse, puis construire un langage audiovisuel cohérent.

Il faut distinguer la stratégie de réalisation (« privilégier la réaction de la petite fille avant de révéler le dragon ») de sa traduction en plans (gros plan sur son visage, puis révélation en plan large). Cela n'impose pas deux agents ou deux documents séparés.

Connaissances attendues : direction du jeu, mise en espace, cadrage, composition, mouvements, ambiance, découpage, rythme, raccords, progression visuelle et expression sonore.

### P17 — Le son participe à la réalisation

**Accord.** La réalisation pense conjointement image et son. Un bruit peut provoquer une réaction avant que sa source soit visible ; un silence peut être une décision dramatique. Les identités vocales, les interprétations, les ambiances, les bruitages et la musique constituent des connaissances à part entière.

La fabrication sonore peut être conjointe à la génération vidéo — notamment dans le contexte MiniMax H3 de Cadence — ou indépendante selon les capacités et les besoins. La cartographie conceptuelle ne doit pas être limitée par un modèle particulier.

## 10. Montage, temporalité et fabrication

### P18 — Distinguer le montage prévu du montage effectif

**Accord.** La durée fictionnelle, la présentation narrative et la durée audiovisuelle sont distinctes. Une attente de deux heures peut être montrée en quelques secondes.

Le découpage est une intention de réalisation, pas une prescription immuable. Le système de génération itérative, clip par clip, permet déjà à l'auteur de demander des adaptations. Cadence peut exploiter les résultats obtenus pour adapter la suite ou le montage, tant que les intentions structurantes sont respectées.

Les connaissances prévues et réellement produites doivent rester distinguables. Un clip de dix secondes prévu avec trois actions peut n'en montrer que deux. Un raccord ultérieur peut nécessiter une adaptation plutôt qu'une régénération systématique.

### P19 — Analyse audiovisuelle à la demande

**Accord.** Ne pas analyser systématiquement chaque production avec le LLM ou un modèle multimodal. L'auteur déclenche l'analyse lorsqu'il signale un problème. Cadence examine alors le résultat dans le périmètre nécessaire et propose une correction, une régénération ou une adaptation de la suite.

**Distinction proposée :** les vérifications techniques simples (existence de fichier, durée, format, métadonnées) peuvent être automatiques sans inférence coûteuse. Le détail de ces contrôles n'a pas été spécifié. L'absence d'analyse systématique signifie qu'il ne faut pas présumer que les écarts non signalés sont connus ou que chaque état observé est disponible automatiquement.

## 11. Engagement et économie de production

### P20 — Validations proportionnées et modification éclairée

**Accord.** Cadence dispose d'une marge de manœuvre ; les validations ne doivent pas devenir des arrêts obligatoires à chaque étape. Une décision structurante qui engage des ressources coûteuses mérite une attention proportionnée à son impact et à la délégation accordée.

Distinguer la validation créative (« cette direction me plaît ») de l'engagement de production (« nous pouvons investir des ressources en nous appuyant dessus »). Lors d'un changement tardif, identifier les conséquences potentielles avant de lancer les régénérations concernées. Le coût dépend des dépendances réelles, pas seulement de l'étape atteinte : changer une musique peut être moins coûteux que changer l'apparence du personnage principal.

### Contraintes concrètes de Cadence

- Production locale : le temps de calcul constitue un coût majeur.
- Les modèles LLM et image/vidéo ne peuvent pas cohabiter dans la configuration décrite par l'auteur ; des swaps sont nécessaires.
- Ne pas introduire des générations d'images dans chaque échange de l'entretien : les attentes répétées seraient disproportionnées.
- Regrouper les travaux compatibles lorsque cela est pertinent ; ce principe d'optimisation reste à traduire dans l'organisation future.
- Génération vidéo itérative, clip par clip ; conserver cette capacité d'intervention.
- Contrainte de travail précédemment indiquée : dix secondes maximum par plan/clip vidéo dans la configuration MiniMax H3 utilisée. À revérifier lors de la conception des contrats techniques ; ne pas confondre durée du clip généré et durée d'un plan de montage.

## 12. Cycle de vie des connaissances

La séquence suivante est une hypothèse descriptive, non un workflow obligatoire.

1. Une connaissance est fournie, déduite, créée ou observée.
2. Elle peut rester ouverte, être proposée, discutée, précisée ou déléguée.
3. Elle peut être retenue explicitement ou dans une proposition d'ensemble approuvée.
4. Elle peut devenir une référence utilisée pour produire d'autres éléments.
5. Elle peut être enrichie, remplacée ou remise en question ; les dépendances concernées sont alors à examiner.

Exemple : l'intention « majestueux » devient une proposition d'identité visuelle ; l'auteur apprécie la représentation ; cette représentation sert de référence aux clips suivants ; une modification ultérieure peut affecter les ressources déjà fabriquées.

Il faut distinguer une évolution **dans la fiction** (le personnage perd son médaillon) d'une révision **de conception** (l'auteur décide que le médaillon n'existe plus) et d'un écart **de production** (le médaillon apparaît par erreur dans un clip). Ces trois situations ne demandent pas les mêmes réponses.

## 13. Ce que seul l'auteur peut apporter

Synthèse de notre philosophie, à approfondir lors du chantier dédié à l'entretien : l'auteur est la référence pour ses propres intentions, ses limites non négociables, ses préférences réellement formées, les décisions qu'il souhaite conserver ou déléguer et ses arbitrages finaux. Il n'est pas nécessairement en possession de toutes les réponses au début.

Cadence peut apporter les connaissances créées, les propositions, les déductions, les analyses de cohérence et les informations techniques. Elle ne doit pas transformer une suggestion plausible en préférence humaine confirmée sans fondement. La frontière précise entre les informations à demander, inférer, créer ou reporter reste à formaliser.

## 14. Registre des points ouverts

| Sujet | État et prochaine investigation |
|---|---|
| Suffisance de l'entretien | Principe validé ; définir et tester les critères concrets de reconnaissance du seuil. |
| Délégations et validations | Autonomie encadrée validée ; préciser quand consulter, poursuivre ou engager des ressources. |
| Sources de vérité et états diégétiques | Besoin validé ; arbitrer la représentation, l'actualisation et les dépendances. |
| Organisation spatiale | Besoin identifié ; arbitrage reporté. |
| Socle artistique réutilisable | Piste acceptée ; tester le nombre et la nature des ressources nécessaires selon l'œuvre. |
| Formalisation des conventions visuelles | Hypothèse ; déterminer leur granularité et leur exploitation. |
| Cohérence globale de réalisation | Principe validé ; déterminer la représentation et le passage au découpage. |
| Continuité audiovisuelle réelle | Besoin identifié ; définir comment obtenir des observations utiles sans analyse systématique coûteuse. |
| Montage adaptatif | Principe validé ; préciser les limites d'adaptation et les contrats avec la fabrication. |
| Coûts et swaps | Contrainte réelle ; mesurer les coûts et optimiser l'organisation ultérieurement. |
| Critères de qualité, diffusion, droits | Catégories de couverture ; discussion détaillée non réalisée. |
| Exhaustivité de la cartographie | À éprouver sur plusieurs genres, durées et modes de création. |

## 15. Repères dans Cadence existant

La refonte doit préserver ce qui fonctionne déjà, notamment le formulaire, les propositions créatives initiales et la génération itérative. La séparation conceptuelle ne justifie pas à elle seule une réécriture de ces mécanismes.

Vérification ponctuelle réalisée sur `main` pendant les échanges :

- [GLOSSARY.md](https://github.com/Hifumisama/Cadence/blob/71fde4e9158d1bbd6be4f66d4128a2e8ac2ae972/GLOSSARY.md) : le terme « cadre » désigne les quatre choix initiaux ; modification par geste explicite de l'utilisateur.
- [lib/agents/hook.ts](https://github.com/Hifumisama/Cadence/blob/71fde4e9158d1bbd6be4f66d4128a2e8ac2ae972/lib/agents/hook.ts) : transmission du cadre à l'agent.
- [lib/projects/design.ts](https://github.com/Hifumisama/Cadence/blob/71fde4e9158d1bbd6be4f66d4128a2e8ac2ae972/lib/projects/design.ts) : intentions musicales et validation associée.

Ces repères ne constituent pas un audit complet. Les autres comportements historiques mentionnés dans ce document reposent sur les échanges avec l'auteur et devront être vérifiés au moment de confronter la future conception au code.

## 16. Suite de la R&D et critère de clôture

Le chantier 01 est clôturé au sens où les grandes familles de connaissances et les principes directeurs ont été explorés et consolidés. Cette clôture ne signifie pas que chaque détail est résolu ni que les hypothèses ont été validées expérimentalement.

| Chantier | Objectif |
|---|---|
| 01 — Cartographie | Référentiel de connaissances et principes de co-création (présent document). |
| 02 — Identification des responsabilités | Déterminer quelles activités créent, consultent, transforment ou évaluent les connaissances, sans présupposer les agents. |
| 03 — Contrats | Définir les entrées, sorties, autorités, préconditions, garanties et dépendances utiles. |
| 04 — Architecture | Confronter les contrats au code, aux capacités des modèles et aux contraintes locales. |
| 05 — Expérimentation | Éprouver les choix sur des œuvres et des générations réelles ; mesurer qualité, fluidité et coûts. |

### Consigne pour la reprise avec Claude

Utiliser ce document comme référence de discussion, non comme ordre d'implémentation. Ne pas transformer automatiquement un domaine de connaissances en skill ou en agent. Signaler les contradictions avec les principes existants, identifier les décisions qui restent ouvertes et préserver les mécanismes déjà satisfaisants. Commencer par les responsabilités et les besoins informationnels, puis seulement par les contrats et les choix techniques.

### Méthode de collaboration

La première session a montré qu'une exploration pédagogique par questions successives, même fructueuse, peut devenir trop longue. Pour la suite : présenter des propositions synthétiques, solliciter l'auteur sur les arbitrages réellement structurants, fixer un objectif et un critère de clôture par chantier, puis consolider les accords avant d'ouvrir de nouvelles branches de réflexion.

---

*Fin du référentiel V0.1. Document de synthèse révisable, sans modification du dépôt ni décision d'architecture implicite.*
