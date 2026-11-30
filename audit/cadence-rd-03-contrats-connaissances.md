# Cadence — R&D fondamentale
## Chantier 03 : contrats entre responsabilités et gestion des connaissances

**Version :** 0.1 — consolidation du 29 novembre 2026  
**Statut :** chantier conceptuel clôturé ; modalités techniques et efficacité à auditer et expérimenter.  
**Références :** `cadence-rd-01-cartographie.md`, `cadence-rd-02-responsabilites.md`  
**Destinataires :** auteur, ChatGPT, Claude et futurs contributeurs.

> Ce document définit des contrats fonctionnels et des propriétés attendues de la gestion des connaissances. Il n'impose ni schéma JSON, ni base de données, ni nombre de skills, ni architecture d'exécution. Il ne modifie pas le code existant.

## 1. Objectif et méthode

Les chantiers 01 et 02 ont respectivement établi ce que Cadence doit connaître et les responsabilités nécessaires à la création d'un film. Le présent chantier établit comment ces responsabilités collaborent, comment leurs contributions deviennent des connaissances du projet et comment celles-ci évoluent sans compromettre la cohérence ou les coûts de production.

L'auteur a explicitement délégué à ChatGPT les décisions naturellement dérivables des principes déjà validés. Les arbitrages doivent être regroupés ; seules les questions structurantes réellement incertaines doivent être soumises à l'auteur. Cette délégation ne transforme pas les hypothèses techniques en résultats démontrés.

Convention de lecture : **accord explicite** désigne un choix approuvé par l'auteur ; **décision dérivée** désigne une conséquence retenue par délégation ; **hypothèse** désigne une proposition à confronter à l'existant ou à tester. Les modalités précises de mise en œuvre restent ouvertes.

## 2. Contrat fonctionnel commun

### C01 — Collaboration indirecte par les connaissances (accord explicite)

Les responsabilités ne doivent pas dépendre directement du fonctionnement interne des autres spécialités. Elles reçoivent une mission et un contexte, produisent des résultats et expriment des besoins ; elles n'ont pas à connaître le skill, l'agent ou le service qui satisfera ces besoins.

La centralisation est **logique** : règles communes d'accès, d'intégration et d'autorité. Elle n'exige ni un service monolithique ni un agent central permanent. L'orchestration est distincte du travail créatif et sera étudiée au chantier 04.

Exemple : le scénariste a besoin de connaître la culture d'un personnage pour écrire sa réaction. Il signale cette connaissance manquante et son utilité, sans appeler lui-même un agent de diégèse.

### C02 — Anatomie du contrat (décision dérivée)

| Entrées fonctionnelles | Sorties fonctionnelles |
|---|---|
| Mission et objectif | Résultat principal |
| Connaissances de référence, contexte pertinent | Nouvelles connaissances et contributions complémentaires |
| Contraintes et préférences applicables | Déductions et hypothèses identifiables |
| Périmètre décisionnel et délégation | Propositions de modification hors périmètre |
| Critères de réussite | Besoins, contradictions, impossibilités ou échecs |

Ces catégories décrivent des besoins, non des champs obligatoires dans chaque réponse. Une sortie simple peut ne contenir que son résultat principal. La complexité du contrat doit être proportionnée à la mission.

### C03 — Contexte riche et accès complémentaire exceptionnel (accord explicite)

Préparer un contexte suffisamment riche pour que le modèle puisse effectuer sa mission, quitte à lui laisser trier quelques connaissances secondaires. Préférer une sélection déterministe lorsque possible ; éviter un appel au LLM dédié uniquement à une sélection que le code peut réaliser.

Trois niveaux sont utiles : global (vision, cadre, structure narrative), local (scène, entité ou tâche concernée), contextuel (états, références, raccords et contraintes utiles). Leur composition varie selon la mission. Les demandes complémentaires restent possibles, mais exceptionnelles : la cible est de favoriser une exécution en un appel lorsque cela est raisonnable, sans sacrifier la qualité.

Le volume optimal, les stratégies de résumé et les budgets de contexte seront expérimentés. Un contexte riche ne signifie pas systématiquement injecter le projet entier ni tronquer silencieusement les contraintes importantes.

### C04 — Séparation entre production et intégration (accord explicite)

Une responsabilité créative restitue son travail ; un mécanisme commun applique les règles d'intégration aux connaissances persistantes. Le scénariste peut inventer un médaillon et écrire sa perte dans la rivière ; il restitue l'événement et la contribution diégétique sans avoir à gérer lui-même les écritures, versions et dépendances de toutes les entités.

L'intégration doit privilégier le code déterministe lorsqu'il suffit. Elle ne justifie pas automatiquement une seconde inférence. Les règles communes doivent empêcher les modifications silencieuses hors périmètre, identifier les conflits et préserver les références retenues. La création reste distribuée, la consolidation maîtrisée.

## 3. Contrats des six familles

Cette matrice est une synthèse fonctionnelle dérivée des chantiers précédents. Les six familles ne représentent pas six agents. Les entrées sont les principales connaissances pertinentes et non des prérequis exhaustifs de toutes les missions.

| Famille | Entrées principales | Résultat et contributions | Autorité et limites | Réussite attendue |
|---|---|---|---|---|
| Accompagnement auteur | Cadre, pitch ou scénario fourni, échanges, décisions existantes | Intentions, préférences, contraintes, délégations, propositions, besoins d'arbitrage | Peut stimuler et reformuler ; ne peut remplacer les décisions humaines | Cadre créatif suffisant pour engager l'activité suivante sans interrogatoire |
| Construction narrative | Vision, cadre, diégèse connue, éventuelles contraintes | Dramaturgie, événements, actions, causalité, révélations et contributions diégétiques | Crée dans son périmètre ; propose les changements structurants ; ne simule pas tout le monde | Récit cohérent, incarné, réalisable en principe, fidèle à la vision |
| Gestion de la diégèse | Entités, règles, événements, contributions, temporalité | Caractéristiques consolidées, relations, états pertinents et contradictions | Maintient la cohérence ; ne réécrit pas le récit pour résoudre silencieusement une contradiction | État du monde exploitable au moment requis sans relecture intégrale du récit |
| Conception artistique | Cadre graphique, vision, récit, entités, références retenues | Identités visuelles et vocales, conventions, références et besoins de fabrication | Définit l'apparence et l'identité ; ne change pas le rôle narratif ni ne confond identité et prompt | Ressources cohérentes et connaissances indépendantes du moteur |
| Réalisation audiovisuelle | Vision, dramaturgie, scénario, états, identités et références | Vision globale, mise en scène, découpage cinématographique, rythme, intentions sonores | Choisit comment montrer ; ne modifie pas silencieusement événements ou révélations structurantes | Expérience audiovisuelle cohérente au service du récit |
| Fabrication et adaptation | Intentions de réalisation, références, capacités, contraintes de production | Plan technique, instructions adaptées au moteur, fichiers, versions, résultats d'exécution, difficultés | Résout les difficultés techniques ; remonte les adaptations artistiques hors périmètre | Ressources exploitables et traçables, coûts maîtrisés, échecs explicites |

### Exceptions par famille (décisions dérivées)

- Accompagnement : si les intentions semblent incompatibles, expliquer leur tension et proposer un arbitrage ; une inconnue déléguée ne doit pas bloquer l'entretien.
- Narrative : enrichir librement dans le cadre ; signaler une révision dramaturgique substantielle plutôt que relancer une boucle automatique.
- Diégèse : distinguer une conséquence plausible d'un fait certain ; signaler les incohérences significatives et ne pas simuler les détails sans utilité cinématographique.
- Artistique : signaler une contradiction d'identité ou une impossibilité de concrétisation ; explorer en priorité via des ressources réutilisables.
- Réalisation : signaler une incompatibilité avec le récit ou la faisabilité ; conserver une vision audiovisuelle globale même lors d'une tâche locale.
- Fabrication : adapter les paramètres et le découpage technique sans altérer silencieusement le résultat artistique ; proposer une alternative si nécessaire.

## 4. Autorité et gestion des exceptions

### C05 — Respect des périmètres (décision dérivée)

Une responsabilité crée et modifie les décisions qui lui sont déléguées. Elle peut proposer des contributions hors périmètre, mais ne doit pas écraser une référence relevant d'une autre autorité. Les décisions de l'auteur restent souveraines ; une préférence ouverte n'est pas assimilée à une interdiction. Un arbitrage artistique délégué ne requiert pas systématiquement une validation humaine.

Les modifications doivent être ciblées, justifiées et compatibles avec la convergence créative. Aucun besoin ou retour ne doit automatiquement redéclencher une chaîne illimitée d'inférences.

### C06 — Traitement proportionné des difficultés (décision dérivée)

| Situation | Comportement |
|---|---|
| Information secondaire absente | Déduire ou créer dans le périmètre, en gardant les hypothèses importantes identifiables |
| Information indispensable absente | Exprimer le besoin précis et son effet sur la mission |
| Contradiction | Identifier les connaissances incompatibles et signaler l'arbitrage nécessaire |
| Impossibilité technique | Expliquer la limite, proposer les alternatives réalisables et leurs compromis |
| Opportunité créative | Proposer sans imposer ; intégrer directement si elle relève de l'autonomie accordée |
| Échec | Signaler le résultat incomplet et ses conséquences, sans le présenter comme réussi |

La résolution technique autonome est prioritaire. Les modifications créatives sont renvoyées à l'autorité concernée ; l'auteur intervient en dernier recours technique ou lorsqu'un arbitrage lui revient effectivement. Les règles de routage, d'arrêt et de reprise seront étudiées au chantier 04.

## 5. Validation et transmission

### C07 — Trois formes de validation (décision dérivée)

| Type | Fonction | Déclenchement attendu |
|---|---|---|
| Structurelle | Conformité du résultat au contrat, présence des données nécessaires, intégrité des références | Automatique lorsque déterministe et peu coûteux |
| Qualitative | Pertinence artistique, narrative ou technique ; fidélité à l'auteur | Ponctuelle, justifiée, sans surveillance permanente |
| Auteur | Arbitrage créatif et engagement important | Regroupé, proportionné à l'autorité et au coût |

Toutes les sorties ne nécessitent pas les trois validations. Une conformité structurelle ne garantit pas la qualité créative. Une appréciation qualitative ne remplace pas l'autorité de l'auteur. L'analyse audiovisuelle par LLM des rendus n'est pas systématique : elle intervient principalement lorsqu'un problème est signalé, conformément au chantier 01.

## 6. Nature, provenance et autorité des connaissances

### C08 — Dimensions indépendantes (décision dérivée)

Une connaissance peut être caractérisée, lorsque pertinent, par son contenu, son domaine, sa provenance, son autorité, son statut, sa portée et ses dépendances. Ces dimensions ne constituent pas une structure universelle obligatoire.

Exemple : les écailles blanches du dragon constituent une identité visuelle créée par Cadence dans un périmètre délégué, retenue par l'auteur, applicable aux apparitions concernées et utilisée par diverses références et vidéos.

| Provenance : comment la connaissance apparaît | Autorité : qui peut décider |
|---|---|
| Fournie par l'auteur | Auteur uniquement pour ses décisions réservées |
| Créée par Cadence | Responsabilité disposant d'une délégation |
| Déduite | Règle déterministe si la déduction est effectivement certaine |
| Observée dans un rendu | Selon le domaine et les règles de décision applicables |
| Importée d'une référence | Selon le domaine et les règles de décision applicables |

Les colonnes ne sont pas des correspondances ligne à ligne. La délégation n'est pas une provenance. Une connaissance créée peut être validée par l'auteur ; une observation peut être factuelle sans autoriser une modification du récit ; une déduction ambiguë reste une hypothèse. La portée peut être globale, liée à une entité, à une scène ou à un intervalle temporel.

## 7. Cycle de vie et sources de vérité

### C09 — Maturité et engagement (hypothèse conceptuelle retenue par délégation)

| État conceptuel | Signification |
|---|---|
| Indéterminée | Aucune réponse n'est encore établie |
| Proposée | Une réponse candidate existe |
| Retenue | La réponse constitue une référence de travail |
| Engagée | Des opérations de production s'appuient sur cette référence |
| Remplacée ou abandonnée | La réponse n'est plus la référence active |

Les transitions ne sont ni obligatoirement linéaires ni toutes soumises à l'auteur. Une connaissance fournie peut être retenue immédiatement ; une proposition peut être abandonnée sans engagement. L'engagement désigne la dépendance de la production, pas une interdiction de modifier. La distinction entre validation créative et engagement de production reste fondamentale.

Cette nomenclature est une hypothèse de travail, non un automate à implémenter tel quel. Claude devra notamment examiner si statut de sélection, validation et engagement doivent être représentés séparément, ou si les dépendances existantes suffisent à déduire certains états.

### C10 — Références identifiables et représentations dérivées (décision dérivée)

Une connaissance de référence doit être identifiable même lorsqu'elle possède plusieurs représentations utiles. Éviter les sources de vérité concurrentes et les duplications non maîtrisées.

| Référence | Représentation ou contribution dérivée |
|---|---|
| Événement du scénario | État diégétique pertinent après l'événement |
| Identité visuelle | Prompt et instructions propres au moteur |
| Découpage cinématographique | Planification des clips de génération |
| Vidéos retenues et décisions de montage | Montage effectif |
| Vision de l'auteur | Contraintes et intentions transmises aux spécialités |

Une représentation dérivée peut enrichir les connaissances sans remplacer silencieusement sa référence. Un état diégétique peut être directement fourni à la réalisation sans obliger le modèle à relire toutes les scènes. Une image retenue peut préciser l'identité visuelle, mais un détail esthétique n'a pas à enrichir artificiellement le récit.

### C11 — Prévu et produit (décision dérivée)

Distinguer la réalité intentionnelle (récit, identités, mise en scène, découpage) de la réalité effectivement produite (images, vidéos, sons, montage et observations). Une divergence n'est pas automatiquement un défaut ; elle peut être acceptable ou intéressante.

Exemple : un clip se termine avec la petite fille près du dragon alors que la réalisation prévoyait qu'elle s'éloigne. Après signalement, Cadence peut examiner l'écart et proposer de régénérer, de modifier le raccord ou d'exploiter le rendu si le récit reste fidèle. Ne pas présumer que l'état final prévu a été observé lorsque le rendu n'a pas été analysé.

## 8. Dépendances et obsolescence

### C12 — Réexamen ciblé, pas de régénération en cascade (décision dérivée)

Une modification d'une référence doit permettre d'identifier les ressources et connaissances potentiellement affectées, sans supprimer automatiquement les anciennes ressources, ni régénérer systématiquement tous leurs descendants. Les éléments indépendants restent exploitables.

Exemple : changer les yeux du dragon peut affecter un gros plan sans affecter un plan large où ils sont invisibles. Changer sa silhouette peut affecter beaucoup plus de ressources, voire certains choix de réalisation. Une dépendance signale un besoin potentiel de réexamen, pas une certitude d'invalidation.

Distinction fonctionnelle proposée : compatible, potentiellement affecté, effectivement incompatible. Cette distinction ne prescrit pas de moteur de dépendances exhaustif. Lorsque l'impact ne peut être évalué à faible coût, le signaler plutôt que prétendre le connaître avec certitude.

Le changement d'une référence engagée doit présenter les conséquences pertinentes à l'autorité décisionnelle avant une opération coûteuse ou une remise en cause importante. Les coûts sont principalement temporels dans l'installation locale de l'auteur ; les swaps et les régénérations doivent être pris en compte.

## 9. Politique de versions et variantes

### C13 — Projet actif unique avec variantes locales (accord explicite)

L'auteur a validé l'approche B : une seule version active de l'œuvre, avec possibilité de comparer plusieurs propositions locales avant d'en retenir une. Exemples : identités de personnage, propositions de scène, ressources générées.

Les variantes n'écrasent pas les références actives du seul fait de leur création. Une sélection explicite ou autorisée remplace la référence concernée et identifie les dépendances à réexaminer. Elle ne déclenche pas automatiquement de régénération.

Cette approche évite la complexité de branches créatives complètes parallèles, tout en préservant l'exploration, la comparaison et la possibilité de réutiliser des ressources existantes. Elle n'impose pas de conserver indéfiniment tous les fichiers, ni un historique exhaustif de chaque micro-décision. Politique de rétention, retour à une variante, coût disque, granularité des variantes et comportement en cas de dépendances incompatibles restent à définir.

## 10. Exemple transversal : le médaillon et le dragon

1. L'auteur valide une histoire muette sur le deuil et délègue les détails créatifs.
2. La construction narrative écrit que la petite fille perd le médaillon de son père en traversant une rivière. Elle restitue l'événement et la contribution diégétique ; les règles communes les intègrent.
3. La gestion de la diégèse rend disponible l'état pertinent : le médaillon est absent après la traversée. Les détails physiques secondaires ne sont déduits que s'ils sont utiles.
4. La conception artistique propose une identité du dragon ; plusieurs variantes locales peuvent être comparées. Une référence est retenue.
5. La réalisation reçoit un contexte riche : vision, scène, états, références, progression globale. Elle décide de montrer la perte et la réaction sans dialogue.
6. La fabrication traduit le découpage en clips selon les capacités du moteur. Les instructions propres au modèle ne redéfinissent pas les identités ni le récit.
7. Si un clip contredit un état important et que l'auteur le signale, un diagnostic ponctuel propose une correction ciblée. Pas de surveillance LLM continue.
8. Si l'auteur retient ensuite une autre apparence du dragon, les ressources dépendantes sont signalées pour réexamen ; les ressources non affectées sont conservées et aucune régénération massive n'est déclenchée par défaut.

Cet exemple illustre les échanges, pas un pipeline strict ni le nombre d'inférences nécessaires.

## 11. Questions ouvertes pour l'audit et les chantiers suivants

- Granularité des contrats, structures de données, modalités d'intégration, atomicité et gestion des conflits.
- Représentation minimale des références, états temporels, provenance, dépendances, variantes et historiques.
- Modalités de préparation du contexte, gestion des limites du modèle, budgets et mesure des coûts.
- Routage des besoins, responsabilité de l'orchestration, critères d'arrêt et reprises ciblées.
- Seuils d'autonomie, d'engagement, d'impact et de consultation humaine.
- Gestion des capacités par moteur, distinction entre plan cinématographique et clip technique, optimisation des swaps.
- Critères de qualité et protocoles de validation expérimentale.

L'audit devra rechercher ce qui existe déjà et éviter de reconstruire des mécanismes satisfaisants. Il devra également challenger les choix dérivés, notamment la nomenclature du cycle de vie, la granularité des dépendances et la viabilité de contextes riches sur le modèle local. Aucun bénéfice de performance ou de qualité n'est présenté comme démontré à ce stade.

## 12. Feuille de route révisée — six chantiers

La feuille de route à dix chantiers mentionnée dans le compte rendu 02 est remplacée par une feuille de route à six chantiers. Cette révision a été proposée pour réduire les chevauchements ; l'auteur a demandé de simplifier et a accepté de poursuivre sur cette base. Les décisions de fond des deux premiers comptes rendus ne sont pas annulées.

| Chantier | Périmètre | État |
|---|---|---|
| 01 — Cartographie des connaissances | Besoins de création et philosophie | Documenté |
| 02 — Identification des responsabilités | Missions et périmètres décisionnels | Documenté |
| 03 — Contrats et gestion des connaissances | Échanges, intégration, provenance, cycle de vie, dépendances et variantes | Clôturé conceptuellement par le présent document |
| 04 — Orchestration et stratégie de production | Ordonnancement, autonomie, adaptateurs, générations, swaps, coûts, convergence | À traiter |
| 05 — Expérience de co-création | Parcours auteur, entretien, validations et modifications | À traiter sans rouvrir les acquis |
| 06 — Qualité et validation expérimentale | Critères, bancs d'essai, protocoles et comparaison à l'existant | À traiter |

Le cycle de vie (ancien 04) est absorbé par le chantier 03 ; orchestration, abstraction des moteurs et stratégie de production (anciens 05, 07 et 08) sont réunies au chantier 04 ; expérience auteur et qualité sont conservées ; la synthèse devient une livraison finale, non un chantier de recherche autonome.

**Après clôture des six chantiers :** consolider le dossier, transmettre l'ensemble à Claude, lui demander un audit contradictoire confronté au code actuel, puis un plan d'architecture et de migration soumis à validation. Le code ne doit être modifié qu'après cette phase. Les expérimentations réelles permettront de valider la qualité, les coûts et la maintenabilité des solutions.

## 13. Registre des décisions

| Identifiant | Statut | Décision |
|---|---|---|
| C01 | Accord explicite | Collaboration indirecte, gestion commune des contrats |
| C02 | Dérivée | Anatomie fonctionnelle commune |
| C03 | Accord explicite | Contexte riche, avec demandes complémentaires exceptionnelles |
| C04 | Accord explicite | Production séparée de l'intégration |
| C05 | Dérivée | Respect des autorités et périmètres |
| C06 | Dérivée | Exceptions résolues proportionnellement, autonomie prioritaire |
| C07 | Dérivée | Validations structurelle, qualitative et humaine distinctes |
| C08 | Dérivée | Provenance, autorité, portée et statut distincts |
| C09 | Hypothèse déléguée | Cycle de vie conceptuel et engagement |
| C10 | Dérivée | Sources de vérité identifiables et représentations dérivées |
| C11 | Dérivée | Distinction entre intention et résultat effectif |
| C12 | Dérivée | Réexamen ciblé, sans invalidation ni régénération systématique |
| C13 | Accord explicite | Projet actif unique et variantes locales |

Le chantier est clôturé au niveau des fondations. La présente version ne vaut pas validation d'un choix d'architecture ou de stockage particulier.
