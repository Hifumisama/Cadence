# Cadence — R&D fondamentale
## Chantier 04 : orchestration et stratégie de production

**Version :** 0.1 — 29 novembre 2026  
**Statut :** principes fonctionnels consolidés ; mise en œuvre à auditer et expérimenter.  
**Références :** `cadence-rd-01-cartographie.md`, `cadence-rd-02-responsabilites.md`, `cadence-rd-03-contrats-connaissances.md`.

> Ce document ne prescrit ni architecture logicielle, ni nombre d'agents, ni format de données, ni ordonnanceur particulier. Il ne modifie pas le code. Il complète les fondations destinées à l'audit ultérieur de Claude.

## 1. Objectif et méthode

Les trois premiers chantiers définissent les connaissances de l'œuvre, les responsabilités qui les construisent et les contrats qui permettent leur collaboration. Le quatrième établit comment mobiliser ces responsabilités pour produire un film, sans faire supporter à l'auteur la complexité technique ni gaspiller les ressources de calcul.

Convention : **accord explicite** = choix validé par l'auteur ; **décision dérivée** = conséquence retenue par délégation ; **hypothèse** = piste à auditer ou mesurer. Les mécanismes d'implémentation restent ouverts.

## 2. Arbitrages de l'auteur

### O01 — Production hybride prioritaire, automatisation étendue possible (accord explicite)

L'auteur valide une combinaison des approches A et B : commencer prioritairement par la production hybride (préparation globale, fabrication progressive par scènes ou séquences), tout en permettant la production par phases complètes lorsqu'il souhaite déléguer davantage. Il peut aussi autoriser l'automatisation du reste du film en cours de projet.

Il ne s'agit pas de deux architectures distinctes, ni d'un mode irréversible choisi au démarrage. La stratégie peut évoluer avec le projet et les souhaits de l'auteur.

### O02 — Autonomie par objectif et à granularité variable (accord explicite)

L'auteur peut demander à Cadence de prendre en charge une scène, une séquence, un plan, un clip, une ressource visuelle précise ou le film entier. Cadence organise les opérations et prérequis nécessaires, dans les limites de l'autorisation donnée. L'auteur conserve le droit d'itérer à pratiquement toute échelle.

Le périmètre d'une demande n'est pas une autorisation générale de modifier toutes les connaissances dont elle dépend. Les intentions fondamentales de l'auteur et les engagements importants demeurent protégés conformément aux chantiers précédents.

### O03 — Trois dimensions indépendantes (décision dérivée)

| Dimension | Question |
|---|---|
| Périmètre | Sur quelle partie du projet travaille-t-on ? |
| Autonomie | Quelles décisions et opérations sont déléguées ? |
| Stratégie d'exécution | Comment ordonner le travail pour respecter les dépendances et économiser les ressources ? |

Un objectif « terminer le film » peut être exécuté par phases matérielles complètes. Un objectif « réaliser la scène 3 » peut entraîner la création d'une référence manquante, mais ne justifie pas la régénération du film entier. Un changement de stratégie matérielle ne doit pas modifier l'autorité créative.

## 3. Progression de la création

Les activités suivantes constituent une représentation fonctionnelle, non une chaîne rigide :

1. Conception : cadre, entretien, intentions et délégations.
2. Construction narrative : dramaturgie, scénario, consolidation de la diégèse.
3. Préparation artistique : identités, conventions, références et premières ressources utiles.
4. Réalisation audiovisuelle : vision globale, mise en scène, découpage et expression sonore.
5. Planification technique : procédés réalisables, unités de fabrication, références nécessaires et préparation des opérations.
6. Production itérative : générations, variantes, corrections et adaptation.
7. Finalisation : montage effectif, synchronisation, export.

La compréhension globale du récit et de la réalisation précède leur matérialisation locale, conformément aux décisions des chantiers 01 et 02. Cela n'exige pas que toutes les ressources de chaque famille soient produites avant d'entamer la suivante. Des activités peuvent se recouvrir lorsque leurs prérequis sont satisfaits. Les identités et la cohérence artistique peuvent se consolider progressivement grâce aux premières ressources réutilisables.

### O04 — Orchestration par objectifs et dépendances (décision dérivée)

L'orchestration distingue l'objectif, ses prérequis et les activités capables de le satisfaire. Les spécialités ne se déclenchent pas directement entre elles ; elles restituent leurs résultats et expriment leurs besoins selon les contrats communs.

Cadence doit pouvoir reconnaître les prérequis déjà disponibles, ceux qui manquent et ceux qui nécessitent un réexamen. Elle ne refait pas un travail simplement parce qu'une étape nominale est traversée à nouveau.

Exemple : pour produire la rencontre de la fille et du dragon, Cadence réunit le scénario, l'intention de réalisation, les états diégétiques et les identités pertinentes. Le plan de fabrication détermine quelles références et instructions sont nécessaires. Si la référence du dragon est déjà retenue et compatible, elle est réutilisée. Si elle manque, elle peut être produite dans le périmètre autorisé. Si elle est engagée mais incompatible avec la demande, le conflit doit être traité avant de la remplacer.

## 4. Ordonnancement créatif et matériel

### O05 — Deux logiques complémentaires (décision dérivée)

L'ordonnancement créatif garantit que les connaissances nécessaires existent et sont suffisamment mûres. L'ordonnancement matériel organise les calculs, chargements de modèles et générations dans un ordre économique, sans violer les dépendances créatives ni les autorisations.

Contrainte connue : dans la configuration locale actuelle (RTX 5070 Ti, 16 Go de VRAM), le LLM et les moteurs image/vidéo ne peuvent pas toujours cohabiter. L'auteur signale que les swaps sont coûteux en temps et que l'application doit rester utilisable. Ne pas introduire de génération d'image à chaque échange de l'entretien, ni d'analyse LLM permanente des rendus.

Lorsque les dépendances le permettent, préparer ensemble les tâches textuelles compatibles, puis regrouper les générations par moteur. Une séquence illustrative LLM/image/LLM/image/LLM/vidéo/LLM implique six transitions de modèle, contre deux pour un regroupement LLM/image/vidéo. Ce n'est pas une mesure de gain réel : les temps de chargement, la disponibilité effective et les dépendances doivent être mesurés.

Le regroupement n'est pas absolu. Une correction locale urgente, une validation attendue, un échec ou une dépendance réelle peut justifier un changement de moteur. L'optimisation ne doit pas rendre le parcours de l'auteur incompréhensible.

### O06 — Privilégier le déterminisme (décision dérivée)

Confier au code classique les contrôles de présence des fichiers, d'état des opérations, de prérequis, de formats et de compatibilité connue. Réserver le LLM aux tâches nécessitant interprétation, jugement ou création. Les appels complémentaires, audits qualitatifs et révisions doivent être justifiés et bornés.

La meilleure stratégie de regroupement, la taille des lots, les priorités, la gestion de concurrence, les temps de swap et la manière de préserver la réactivité sont des questions d'audit et d'expérimentation, non des solutions arrêtées.

## 5. Indépendance des moteurs

### O07 — Quatre niveaux fonctionnels (décision dérivée d'accords explicites)

| Niveau | Résultat attendu |
|---|---|
| Intention créative | Ce que l'œuvre doit montrer, faire entendre et faire ressentir. |
| Planification technique | Opérations réalisables avec les capacités disponibles. |
| Adaptation au moteur | Instructions, paramètres, références et formats propres au moteur. |
| Exécution | Ressources effectivement produites, état et résultats d'exécution. |

Les identités artistiques, le scénario et la réalisation restent indépendants des syntaxes des modèles. Les adaptateurs peuvent être déterministes, fondés sur un modèle ou mixtes : aucun choix imposé.

Les capacités à connaître incluent les modalités d'entrée et de sortie, les formats, les durées, les références supportées, la continuation, l'audio, les limites matérielles et les contraintes propres au procédé. La sélection repose sur les capacités réelles, pas seulement sur le nom du moteur.

Un adaptateur ne rend pas une capacité absente disponible. En cas d'impossibilité, la fabrication propose des alternatives réalisables à la responsabilité créative compétente ; elle ne change pas silencieusement le récit ou la réalisation.

### O08 — Plan cinématographique et clip technique distincts (accord antérieur, application)

Un plan appartient à la réalisation ; un clip est une unité de fabrication. Un clip peut contenir plusieurs plans, ou plusieurs clips peuvent matérialiser un seul plan continu. La correspondance n'est pas nécessairement bijective.

Exemple : un travelling continu de 25 secondes peut nécessiter plusieurs générations avec raccords. Si le procédé ne permet pas une continuité satisfaisante, la réalisation décide d'une alternative visible dans sa marge de manœuvre. La limitation actuelle à dix secondes par génération vidéo dans Cadence est une contrainte technique locale, pas une loi cinématographique ni une spécification universelle de MiniMax H3.

Les modalités de storyboard, de raccord, de conditionnement et de génération audio-vidéo doivent être confrontées à l'existant. MiniMax H3 est un moteur important pour le projet actuel, pas le fondement de ses connaissances créatives.

## 6. Production et itération à toutes les échelles

### O09 — Itération locale généralisée (accord explicite et généralisation dérivée)

| Cible | Exemple d'objectif |
|---|---|
| Film | Terminer automatiquement le reste de la production. |
| Séquence | Fabriquer ou reprendre un ensemble narratif cohérent. |
| Scène | Produire la rencontre avec le dragon. |
| Plan | Retravailler une intention de cadrage ou de mise en scène. |
| Clip | Corriger une génération défectueuse. |
| Ressource | Explorer une nouvelle apparence, un décor, un accessoire ou un son. |

La distinction entre échelle narrative et technique est conservée. Le film dispose d'une seule référence active, avec variantes locales, conformément au chantier 03. Une nouvelle variante peut être préparée sans remplacer celle qui est en usage. Retenir la variante constitue une décision distincte de sa fabrication.

### O10 — Reprise ciblée et conservation des résultats (décision dérivée)

| Situation | Comportement attendu |
|---|---|
| Génération échouée | Reprendre l'opération concernée, dans les limites du budget autorisé. |
| Résultat insatisfaisant | Proposer une correction ou une variante locale. |
| Raccord imprévu | Adapter les opérations suivantes réellement affectées. |
| Modification artistique | Identifier les dépendances, examiner les conséquences, ne pas régénérer en cascade. |
| Interruption de l'application | Pouvoir reprendre à partir des résultats persistés et de leur état connu. |

L'état de fabrication et l'état d'une ressource sont distincts : une vidéo retenue peut rester utilisable alors qu'une nouvelle variante est en cours de génération. Un échec de cette variante ne doit pas rendre l'ancienne indisponible.

Il faut vérifier que les résultats sont encore compatibles avec les connaissances de référence au moment de leur intégration, notamment si l'auteur a modifié le projet pendant une génération. Cette précaution est une conséquence proposée de la gestion des versions, et non une prescription de verrouillage ou de transaction particulière.

## 7. Autorité, exceptions et convergence

### O11 — Résolution autonome proportionnée (application des chantiers 02 et 03)

La fabrication peut résoudre les questions purement techniques sans solliciter l'auteur. Les adaptations créatives compatibles avec la vision relèvent de la responsabilité compétente, selon la délégation accordée. Une remise en cause de la vision, un engagement important ou un dépassement du périmètre doit être soumis à l'autorité appropriée, en particulier à l'auteur lorsque son arbitrage est indispensable.

Une demande locale n'autorise pas une extension silencieuse de la production. Les prérequis nécessaires peuvent être traités dans le mandat accordé ; les modifications à fort impact doivent être signalées avant engagement. Les demandes d'arbitrage sont regroupées lorsque possible.

### O12 — Exécution bornée (décision dérivée)

Pas de relance automatique sans motif concret. Les révisions et tentatives sont limitées par des budgets et des critères d'arrêt adaptés à l'objectif. En cas de problème important persistant, restituer un état exploitable et signaler le blocage plutôt que poursuivre indéfiniment.

L'analyse qualitative des images et vidéos demeure principalement à la demande de l'auteur. Les vérifications techniques simples peuvent être automatiques. Ne pas supposer que le rendu est conforme au seul motif que la génération a réussi ; ne pas supposer non plus qu'un écart est un défaut à corriger. Les observations disponibles peuvent alimenter la suite de la réalisation.

## 8. Scénario de référence de bout en bout

L'auteur a retenu un scénario de deux minutes, sans dialogue, où une petite fille rencontre un dragon symbolisant son père décédé. La vision globale de réalisation et les identités principales sont disponibles.

1. L'auteur demande de réaliser uniquement la scène de rencontre.
2. Cadence détermine les connaissances locales et les références requises. Elle réutilise celles déjà compatibles et prépare les éléments manquants dans le périmètre délégué.
3. La planification technique traduit le découpage en unités de fabrication adaptées au moteur sélectionné.
4. Les opérations compatibles sont regroupées lorsque cela préserve les dépendances et les interventions attendues.
5. L'auteur découvre le clip. Il remarque que le dragon reste trop éloigné de la fille et demande une correction de ce clip uniquement.
6. Cadence propose ou fabrique une variante, sans remettre en cause le scénario ni les autres ressources sans nécessité. La version précédente reste disponible.
7. Si la variante retenue modifie le raccord suivant, les éléments concernés sont signalés et adaptés dans les limites du mandat. Il n'y a pas de régénération globale automatique.
8. Satisfait, l'auteur autorise Cadence à terminer le reste du film. Le même mécanisme travaille désormais à une échelle plus large et peut regrouper les phases compatibles.

Ce scénario illustre les comportements attendus, pas un protocole déjà implémenté ou testé.

## 9. Points à auditer et hypothèses ouvertes

- Identifier les mécanismes existants de génération itérative, de variantes, de reprise et de gestion de tâches qui peuvent être préservés.
- Vérifier les dépendances effectives entre scénario, assets, storyboard, instructions techniques, clips et montage.
- Étudier la représentation des objectifs, des prérequis, des limites d'autorité et de l'état d'exécution sans multiplier les abstractions.
- Mesurer la mémoire, les temps de chargement et d'inférence, les coûts de regroupement et les effets sur la réactivité.
- Déterminer comment interrompre, reprendre ou réorienter le travail sans perdre de ressources utiles ; les détails d'interface relèvent du chantier 05.
- Évaluer les capacités et les interfaces des moteurs réellement disponibles ; concevoir l'abstraction à partir des différences observées, sans imposer une interface universelle irréaliste.
- Vérifier la faisabilité des raccords et des correspondances entre plans et clips, notamment lorsque le son et la vidéo sont produits conjointement.
- Fixer les budgets de révision, les critères d'arrêt et les seuils de coût à partir des tests du chantier 06.

Aucun gain de performance n'a été démontré dans ce chantier. Les mécanismes proposés sont conceptuels. La mention de capacités ou de comportements existants repose sur les informations communiquées par l'auteur et les chantiers antérieurs, et ne constitue pas un audit de la version courante du code.

## 10. Critères fonctionnels de réussite

Cadence doit pouvoir :

- traiter un objectif local sans reconstruire ni produire inutilement tout le projet ;
- passer d'une fabrication progressive à une automatisation plus large sans changer de projet ni de système de connaissances ;
- distinguer l'intention cinématographique des contraintes de fabrication ;
- réutiliser les ressources compatibles et préserver les variantes antérieures lors d'un échec ;
- expliquer les blocages et les conséquences importantes sans exposer systématiquement l'auteur à la complexité technique ;
- maîtriser les appels au LLM, les changements de modèles et les régénérations, sans supposer de gains non mesurés ;
- terminer un objectif avec un résultat exploitable ou un blocage explicite, sans boucle infinie.

## 11. Suite de la feuille de route

| Chantier | État |
|---|---|
| 01 — Cartographie des connaissances | Consolidé |
| 02 — Identification des responsabilités | Consolidé |
| 03 — Contrats et gestion des connaissances | Consolidé |
| 04 — Orchestration et stratégie de production | Consolidé conceptuellement |
| 05 — Expérience de co-création | À traiter |
| 06 — Qualité et validation expérimentale | À traiter |

Les documents seront transmis ensemble à Claude après clôture des fondations. Claude devra les auditer face au code réel, distinguer les composants à préserver, adapter ou remplacer, challenger les hypothèses, puis proposer un plan d'architecture et de migration avant toute modification du code. Les tests sur les modèles locaux devront valider les bénéfices attendus.
