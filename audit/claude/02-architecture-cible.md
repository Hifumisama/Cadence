# 02 — Architecture cible v2.2 : le nouveau noyau de Cadence

30 novembre 2026.
- Remplace la v1 (consolidation, archivée dans `archives-v1/`).
- Intègre le contre-audit de la v2 (`preuves/Y`) et les huit réserves de GPT sur la v2.1 (`retours-gpt-v2-1.md`).
- **Les structures de stockage indiquées ici sont provisoires** : elles découleront des prototypes (feuille de route, doc 03).

Cette version part des **besoins validés** de la R&D, pas du code. Le code sert seulement à dire quelles briques se réutilisent et ce qui doit disparaître.

Orientations de l'auteur intégrées :
- refonte du noyau créatif sur une branche isolée, régressions temporaires acceptées ;
- pas d'hybride durable ;
- **retrait d'Open H3 IR**.

Preuves : `preuves/A` à `J`, contre-audits `Z` (v1) et `Y` (v2). Rien n'est codé. Les noms de tables sont indicatifs.

## 0. En une page

**Cinq domaines de connaissances**, une source de vérité chacun :

| Domaine | Contenu |
|---|---|
| Vision | cadre, intentions, documents de l'auteur |
| Monde | entités, caractéristiques, relations ; états **calculés** |
| Récit | dramaturgie, scènes, temps de scène, répliques, information au spectateur |
| Identités | direction artistique, identités visuelles et vocales, références adoptées |
| Réalisation | vision du film, intentions de scène, **plans cinématographiques** |

**Deux domaines de production :**

| Domaine | Contenu |
|---|---|
| Fabrication | **clips** planifiés depuis les plans, instructions moteur, prises, sélection |
| Montage | prévu, puis effectif |

**En code déterministe :**
- un contrat par mission ;
- une intégration commune : vérification, garde, autorité, dépendances ;
- des révisions, qui donnent la péremption et les impacts ;
- des **recettes par cible** (« scène jusqu'aux aperçus »…), qui transforment un objectif en opérations.

**Ce que l'auteur a écrit, retenu ou retouché est protégé partout**, plans et instructions compris. Une mission le reçoit comme une donnée figée ; un contrôle vérifie qu'elle l'a repris tel quel.

**Missions LLM** : une par responsabilité de la R&D, en peu d'appels, sans appels croisés.

**Moteurs** : un profil de capacités et un adaptateur par moteur. Le **traducteur MiniMax H3 appartient à Cadence**. On le prototype et on le mesure **en premier**, au labo, contre Open H3 IR (H1), avant de construire quoi que ce soit d'autre.

## 1. Responsabilités et frontières

Les six familles de la R&D ne sont pas six agents. Chaque mission a un contrat ; plusieurs peuvent partager un appel si un banc le justifie (H9).

### 1.1 Missions

| Famille | Mission | Produit | Autorité | Déclenchement |
|---|---|---|---|---|
| Accompagnement | **Entretien** | réponses, propositions, questions | rien hors délégation | message de l'auteur |
| | **Consolidation de la vision** | éléments de vision avec provenance et citation vérifiée | écrit ce que l'auteur a dit ; propose ce qui est délégué | après chaque tour |
| | Orientation d'une demande libre | cible et mission | aucune | conversation globale |
| | Évaluation de fidélité | constats cités | signale | ponctuel |
| Narrative | **Dramaturgie** | propos, enjeux, arcs, séquences, **faits à révéler et scène de révélation** | délégation | début du récit, ou révision demandée |
| | **Écriture de scène** | prose par temps de scène, répliques, changements d'état, entités nouvelles, **ancrage des révélations** | crée dans sa scène ; propose le reste | par scène |
| | Évaluation narrative | constats cités | signale | à la demande |
| | Correction ciblée | modifications minimales, par identifiant | délégation | sur constat ou demande |
| Monde | **Consolidation du monde** | entités fusionnées, caractéristiques, contradictions | **code** ; les cas ambigus deviennent des questions ; extraction LLM seulement si H9 le justifie | après intégration d'une scène |
| | États | vue calculée | aucune | à la lecture |
| Artistique | **Direction artistique** | conventions | délégation | après les premières identités |
| | **Conception d'identité** | traits visuels et vocaux **en français**, sans syntaxe moteur | délégation ; l'auteur adopte | par entité ou variante d'état |
| | Observation d'image | fiche identité / pose de l'image adoptée | aucune | à l'adoption |
| | Affiche (P14) | composition depuis les identités adoptées | délégation | sur demande, identités établies |
| Réalisation | **Vision de réalisation** | stratégie, progression visuelle et sonore, place de la musique | délégation | après la dramaturgie, puis sur révision |
| | **Découpage de scène** | intentions de scène, plans (valeur, mouvement, action visible, son, durée voulue, transition, temps fort) | délégation, **hors plans de l'auteur** | par scène |
| | Adaptation | plans modifiés après production | délégation | sur constat |
| Fabrication | **Planification technique** | clips depuis les plans, selon le profil | code ; remonte l'impossible | après le découpage |
| | **Traduction moteur** | instruction du moteur (prompt, références, paramètres, seed) ; mode **retouche minimale** | technique seulement | par clip, par image |
| | Exécution | prises, fichiers | — | worker |
| | **Diagnostic** | niveau du problème et levier minimal ; classe aussi les **échecs techniques répétés** | technique ; le reste remonte | signalement, ou échec répété |

En gras : un skill. Le reste est du code, ou un mode d'un skill.

### 1.2 Frontières qui disparaissent

| Aujourd'hui | Demain |
|---|---|
| `scenario-scene` : récit + état du monde + découpage + limites du moteur | Écriture / Consolidation du monde (code) / Découpage / Planification |
| Open H3 IR décide la mise en scène plan par plan, puis traduit | Découpage de scène, puis Traduction moteur |
| `prompt-asset` invente l'identité dans un prompt anglais | Conception d'identité (français), puis Traduction image |
| `iteration-plan` réécrit le récit sans limite | Diagnostic, qui route vers la bonne responsabilité |
| Une ligne `plans` = récit + plan + clip + état de tâche | temps de scène / plan / clip / prise |

### 1.3 Remontées sans boucle

Une mission peut rendre des **besoins** (connaissance manquante) et des **remontées** (modification hors de son périmètre). L'intégration les **range**, en proposition ou en question, et ne déclenche aucune mission d'elle-même.

Une recette en cours en tient compte seulement dans son budget de révisions (2 par défaut). Ensuite, elle s'arrête avec la raison.

## 2. Connaissances de référence et autorité

### 2.1 Modèle logique

| Domaine | Objets (indicatifs) | Source de vérité de… |
|---|---|---|
| Vision | `projets.cadre`, `projets.delegations` (réglage structuré), `elements_vision`, `documents_auteur` | cadre, intentions, contraintes ; matière fournie **intacte, avec ancres de position** |
| Monde | `entites`, `caracteristiques` (entité, domaine, **attribut, valeur**), `relations` | ce qui existe, ce qui est durablement vrai ; disposition des lieux en texte |
| Récit | `dramaturgie`, `sequences`, `scenes` (ordre du récit **et** position chronologique), `temps_scene`, `repliques` (locuteur, texte, langue, **mode : à l'écran / voix off / intérieure**), `changements_etat` (entité, attribut, valeur), `informations` | ce qui se passe, qui sait quoi, quand le spectateur l'apprend |
| États | deux formes (voir ci-dessous) | — |
| Identités | `direction_artistique`, `identites` (entité, variante d'état), `references_visuelles` (image adoptée + fiche d'observation), `identites_vocales` | apparence, voix |
| Réalisation | `vision_realisation`, `intentions_scene`, `plans` | comment montrer et faire entendre |
| Fabrication | `clips`, `instructions` (dont la seed), `prises`, `generations_image` | ce qui est demandé au moteur et ce qu'il a produit ; prise retenue |
| Montage | `montage_entrees` (prise, rognage, rang) | le film tel qu'il est vu |
| Transverses | `propositions`, `changements`, `dependances`, `observations`, `objectifs`, `operations`, `traces` | — |

**États : deux formes.** Aucune simulation du monde.

| Forme | Contenu | Exemple | Source |
|---|---|---|---|
| **Calculée** | caractéristiques et changements simples (possessions, blessures, tenue, lieu), dans l'ordre chronologique | « ne porte plus le médaillon » | les changements d'état ; la vue est dérivée |
| **Narrative** | états complexes : psychologie, relations, tensions | « elle en veut au dragon depuis la rivière » | un **état d'entrée de scène** en prose courte, écrit et tenu à jour par l'écriture de scène, avec ses dépendances |

Une mission reçoit les deux formes pour les entités de sa scène, sans relire le scénario précédent.

**La prose reste le format d'écriture.** Une scène est faite de **temps de scène** : un temps = un moment dramatique, pas une réplique (V3 se règle par les bancs H2 et H9).

Chaque temps garde sa prose libre, avec une enveloppe courte : participants, répliques, changements d'état, ancrage des révélations. On contraint l'enveloppe, pas la prose.

### 2.2 Identifiants stables

C'était le défaut de la v1, et il revenait dans la v2. La règle :

- **Les identifiants sont posés par le code**, jamais par le LLM.
- Une mission qui réécrit reçoit les objets **avec** leurs identifiants. Elle rend des opérations : garder X, modifier X, insérer après X, retirer X.
- L'intégration applique ces opérations. Un objet non mentionné est **gardé**, pas supprimé.
- Liens qui survivent ainsi aux réécritures : plan → temps de scène, révélation → temps, dépendances, identité → entité.

### 2.3 Métadonnées, là où elles changent un comportement

| Métadonnée | Valeurs | Portée | Effet |
|---|---|---|---|
| Provenance | fourni, créé, déduit, observé | vision, caractéristiques, identités, temps de scène, répliques | une déduction reste discutable |
| **Protection** | protégé, libre | **l'élément** que l'auteur a écrit ou retouché (un champ, un temps de scène, l'intention d'un plan), pas l'objet entier | voir ci-dessous |
| Révision | entier | toute connaissance de référence | péremption, impacts, garde |

**Trois notions distinctes** (réserve 3 de GPT) :

| Notion | Sens | Conséquence |
|---|---|---|
| **Référence active** | la version retenue, quelle que soit son origine (choisie par l'auteur ou par délégation) | sert de base aux productions ; une variante ne la remplace pas d'elle-même |
| **Protection** | l'auteur a **écrit ou retouché** cet élément | aucune mission ne le change en silence ; il entre comme donnée figée et un contrôle vérifie qu'il est repris tel quel ; une évolution passe par une proposition, **regroupée** avec les autres dans une seule revue |
| **Délégation créative** | les domaines où Cadence applique sans demander (réglage par projet) | s'exerce sur tout ce qui n'est pas protégé |

- **Adopter n'est pas figer.** Une identité adoptée devient la référence active et ne peut pas être remplacée en silence. Elle peut cependant donner naissance à des **variantes d'état** (blessé, mouillé, vieilli) sans être écrasée.
- **La protection porte sur ce que l'auteur a touché**, pas sur le reste de l'objet. Retoucher l'intention d'un plan protège cette intention : la valeur de plan reste libre si elle n'a pas été touchée.
- **Pas de validation par modification.** Les propositions s'accumulent et se revoient par lot, à l'échelle choisie (une scène, une séquence).

C'est ce qui empêche un « termine le film » de réécrire un plan retouché, sans transformer chaque évolution en demande.

**Pas de statut « proposé » sur les objets** : une proposition vit seulement dans `propositions`. Un objet est retenu ou n'existe pas encore. Pas d'« engagé » stocké : on le déduit des prises qui en dépendent.

### 2.4 Dépendances

`dependances` (artefact, source, révision lue) est **remplie automatiquement par le constructeur de dossier** de chaque mission, jamais à la main. Tout ce qu'une mission a lu devient une dépendance, avec sa force (directe ou contextuelle).

| Artefact | Dépend de |
|---|---|
| Prose d'une scène | dramaturgie, états lus (donc les changements des scènes précédentes), entités, informations à cacher ou révéler |
| Plans | scène, intentions, vision de réalisation, états, identités |
| Clip, instruction | plans, identités et références, profil du moteur |
| Prise | instruction (instantané complet) |

**Deux forces de dépendance** (réserve 4 de GPT) : une connaissance présente dans le dossier n'est pas forcément utilisée.

| Force | Définition | Signal quand la source change |
|---|---|---|
| **Directe** | la production **cite** la source : identifiant d'entité, de temps de scène ou d'identité dans son enveloppe ; référence d'image d'un clip | « à réexaminer » |
| **Contextuelle** | la source était seulement dans le dossier | « peut-être concerné », niveau plus faible |

Les usages restent les mêmes : péremption avec raison, impact avant modification par requête inverse, en comptes réels, jamais estimés par le LLM.

- **Alertes regroupées par cause** : « la vision de réalisation a changé : 2 scènes directement, 12 plans peut-être ».
- **L'incertain est affiché comme tel.** Le classement par valeur de plan est une heuristique, présentée comme telle.
- **La précision de la péremption est mesurée** pendant les prototypes, en comptant les faux positifs.

### 2.5 Variantes

- **Une seule version active** (C13).
- Une variante est une proposition, un candidat d'image ou une prise.
- La créer ne remplace rien. La retenir est un geste de l'auteur, ou de la délégation pour la fabrication, et crée une révision.
- Un échec ne touche jamais ce qui est retenu.

## 3. Flux

### 3.1 Intégration (code, une seule voie)

```mermaid
flowchart LR
  M[Sortie de mission] --> V[1 Contrat<br/>schéma + contrôles bloquants]
  V --> G[2 Garde<br/>révisions lues = courantes ?]
  G -->|non| R[À relire, raison donnée]
  G -->|oui| A[3 Autorité<br/>objet auteur ? délégation ?]
  A -->|délégué| W[4 Opérations par identifiant<br/>+ révisions]
  A -->|réservé| P[Proposition à l'auteur]
  W --> S[5 Signalements, besoins, remontées rangés]
```

Les gestes de l'auteur passent directement à l'étape 4.

### 3.2 Contrôles

- **Bloquants** (certains, en code) :
  - schéma ;
  - identifiants existants ;
  - capacités du profil ;
  - éléments protégés repris tels quels ;
  - répliques mot pour mot ;
  - cadre respecté (aucune réplique à l'écran si « sans dialogue », musique `N/A` si « aucune ») ;
  - format du moteur.

  Le modèle reçoit un renvoi avec un message exact. Sa première réponse est conservée.
- **Signalements** (jugement) : immobilité, répétition, éléments ajoutés non demandés, écart avec l'image adoptée. Ils sont montrés, **sans renvoi**.

### 3.3 Dossiers de contexte (absents de la v2, rétablis)

Chaque mission a son constructeur de dossier. Celui-ci :
- donne à chaque section son origine (cadre, auteur, référence, délégué, déduit, généré) ;
- ne coupe **jamais** le cadre ni ce qui vient de l'auteur ;
- déclare ce qu'il retire ;
- enregistre les dépendances.

Pour tenir dans 44 000 jetons partagés :

| Mission | Lit |
|---|---|
| Dramaturgie | vision, documents de l'auteur (**par séquence** au-delà du budget), entités |
| Vision de réalisation | dramaturgie, **résumé d'une ligne par scène**, cadre, direction artistique si elle existe ; **pas la prose** |
| Écriture d'une scène | dramaturgie de sa séquence, scènes voisines résumées, états d'entrée, informations à cacher ou révéler |
| Découpage | sa scène entière, intentions, vision de réalisation, états, identités, disposition du lieu |
| Traduction | plans du clip, identités, références, profil |

**Budget, sans limite de durée du film** (réserve 7 de GPT). Le budget d'une mission se calcule à partir de ce qui est **mesuré** :
- taille réelle de son dossier ;
- contexte configuré du serveur et nombre d'appels parallèles ;
- réserve de sortie ;
- images jointes ;
- réflexion éventuelle.

Le **travail par séquence**, avec une synthèse de séquence que l'auteur peut relire, se déclenche dès que le dossier global ne tient plus, **quelle que soit la durée du film**. Aucun plafond de durée n'est posé sans mesure. La taille des dossiers est mesurée pendant les prototypes.

### 3.4 Exécution

On garde le motif actuel : worker séparé, file en base, voies LLM et ComfyUI, verrou exclusif, reprise.

## 4. Du scénario au film

```mermaid
flowchart TB
  subgraph Création
    C1[Cadre] --> C2[Entretien → vision, premières entités]
    C2 --> C3[Dramaturgie : séquences, faits à révéler]
    C3 --> C4[Écriture des scènes]
    C4 --> C5[Consolidation du monde, états]
    C5 --> C6[Identités : principales d'abord]
  end
  subgraph Réalisation
    R1[Vision de réalisation] --> R2[Découpage par scène : plans]
  end
  subgraph Fabrication
    F1[Planification : plans → clips] --> F2[Traduction moteur]
    F2 --> F3[Prises : aperçu → final] --> F4[Sélection]
  end
  C3 --> R1
  C5 --> R2
  C6 --> R2
  R2 --> F1
  F4 --> M[Montage effectif → export]
```

- Le parcours est recommandé, pas imposé. Chaque scène avance dès que ses prérequis sont prêts : production hybride.
- La vision de réalisation dépend de la dramaturgie, **pas des identités**.
- **Planification plans → clips** :
  - plusieurs plans courts, même lieu, même continuité → un clip ;
  - un plan plus long que le moteur → plusieurs clips enchaînés, **seulement si le profil déclare une continuation** ;
  - sinon, remontée à la réalisation avec des alternatives.
- **Profil MiniMax H3 de la tranche : sans continuation.** La continuation par latent dépend du chantier latents, gelé.
- **Musique** : présence et place dans le cadre et la vision de réalisation ; section non diégétique écrite par le traducteur depuis ces sources (comme aujourd'hui depuis le brief). Génération musicale dédiée : chantier futur, hors de ce plan.
- **Montage** :
  - l'ordre prévu est celui des plans, puis des clips ;
  - l'ordre effectif vit dans `montage_entrees`, qui pointe des prises ;
  - une prise peut avoir 0, 1 ou plusieurs entrées ;
  - retirer du montage ne supprime ni plan, ni clip, ni prise.

  La règle des « deux ordres » de `CLAUDE.md` est réécrite dans ces termes.
- **Seed** : fixée dans l'instruction ; même instruction + seed + références = même résultat (règle de `CLAUDE.md` conservée).

## 5. Composants existants et Open H3 IR

### 5.1 Open H3 IR : retiré, ses leçons gardées

Ce qui faisait sa valeur (`preuves/I`) :
- une consigne de métier courte ;
- environ 115 règles en code ;
- des corrections mécaniques ;
- deux tours de correction sur les seules erreurs bloquantes ;
- des fiches d'observation des images.

Ce n'était pas une vision de réalisation.

| Leçon | Va dans |
|---|---|
| Format MiniMax H3 (6 sections, étiquettes, grille 17k+5, caméra fermée, coupes, `<d>[Langue]`, locuteurs numérotés) | **Traducteur MiniMax H3** : écriture en prose + règles en code + corrections mécaniques + 2 tours ; échec explicite |
| Prise d'au moins 1,2 s, coupe porteuse d'information, intention de caméra, gestuelle, forme sonore | **Découpage de scène** |
| Répliques mot pour mot, musique `N/A`, temps fort appliqué | contrôles bloquants |
| « Rien ajouté », primauté de l'image | **signalements** (jugement) |
| Fiche vision identité / pose | Observation d'image |

**On ne reconstruit pas Open H3 IR** (réserve 1 de GPT).
- Le traducteur reçoit une réalisation **déjà décidée** : sa responsabilité est bien plus étroite que celle du paquet, qui décidait aussi la mise en scène.
- **On part minimal** : écriture des sections, contraintes de format indispensables (structure, étiquettes, références, répliques, grille de durée), contrôles déterministes.
- **Une règle n'entre que si un défaut constaté la justifie.** Chaque règle ajoutée cite le défaut qui l'a motivée.
- Les règles d'Open H3 IR, ses jeux `golden/` et `evalloop/` et sa fonction de validation servent de **références et d'instruments de mesure**, pas de cahier des charges à porter. Licence Apache-2.0, attribution conservée.
- L'estimation « plusieurs milliers de lignes » (`preuves/Y`) valait pour un portage du paquet. **Ce n'est pas l'objectif.**

### 5.2 Briques réutilisées (`preuves/J`, environ 15 % du code TypeScript)

- **Telles quelles** : client ComfyUI, graphes ComfyUI (sauf `VID_REF2VA`), `lib/llm` (sauf contrôles et renvoi), briques du worker, médias, export ffmpeg, styles, CSS globale, UI de base, déploiement GPU.
- **Motif gardé, contrat refait** : demandes à étapes → recettes ; propositions et revue ; entretien avec citation vérifiée ; candidats et adoption d'images ; montage ; boucle du worker.
- **Interface** : formulaire `/nouveau`, montage et panneau des tâches presque tels quels ; cartes de l'entretien, atelier d'assets, comparaison de prises à rebrancher.

## 6. Comportements attendus

### 6.1 Modification

1. L'auteur modifie un élément. Il devient protégé, et l'objet est révisé.
2. Si des **prises** en dépendent, l'impact est montré **avant** confirmation. Sinon, rien n'est demandé.
3. Aucune cascade : les objets concernés passent « à réexaminer », avec la raison.
4. L'auteur choisit la portée de la mise à jour, qui devient un objectif.

### 6.2 Itération sur un clip

1. L'auteur signale un problème sur une prise.
2. Le Diagnostic classe le niveau :

| Niveau | Suite |
|---|---|
| Fabrication | nouvelle instruction, ou retouche minimale |
| Réalisation | plan modifié si délégué et non protégé, sinon proposition |
| Récit ou identité | proposition |

3. La nouvelle prise est une variante : **la sélection ne bouge pas**.
4. Un raccord suivant concerné est signalé, pas refait.

### 6.3 Production autonome

- **Recettes par cible**, plutôt qu'un résolveur générique :

| Recette | Contenu |
|---|---|
| scène → écrite | écriture, consolidation |
| scène → découpée | découpage |
| scène → préparée | identités manquantes, planification, traductions |
| scène → aperçus | prises |
| clip → final | upscale |
| film → X | les recettes de scène, regroupées par voie |

- **Après chaque opération**, la recette recalcule ce qui manque. Un blocage sur une branche n'arrête pas les branches indépendantes.
- **Arrêt** : point d'arrivée atteint, budget épuisé, question réservée à l'auteur, échec répété classé par le Diagnostic.
- **Arrêt par défaut après les aperçus**, réglable. Le budget est affiché avant de lancer.
- Les éléments protégés ne sont jamais réécrits par une recette.

## 7. Scénarios d'épreuve

**1. Scénario long fourni par l'auteur**
- Stocké intact, découpé avec des **ancres de position** dans le texte.
- La dramaturgie le lit par séquence. Les temps de scène qui reprennent le texte gardent leur ancre et la provenance « fourni ».
- Un ajout est « créé ». Une reformulation est marquée « adapté de » avec son ancre, jamais « fourni ».
- Répliques mot pour mot : contrôle bloquant.

**2. Changement d'identité visuelle du dragon**
- Une variante est adoptée, ce qui crée une révision.
- Impact affiché : « 14 clips, dont 3 gros plans ; 9 prises retenues ». Rien n'est régénéré.
- L'auteur lance « mettre à jour les gros plans ».

**3. Plan continu de 25 s**
- Le découpage écrit un plan de 25 s.
- Avec le profil actuel (sans continuation), la planification remonte deux alternatives à la réalisation, qui choisit selon sa délégation.
- Avec un profil à continuation (chantier latents), ce serait 3 clips enchaînés, lus comme un seul plan.

**4. Modification narrative après production (le médaillon gardé)**
- Un changement d'état est retiré. Les états des scènes suivantes changent.
- Sont « à réexaminer » : la **prose** des scènes qui lisaient cet état (dépendance enregistrée), leurs plans, clips et prises.
- Une recette « réaligner » propose les changements par identifiant. Les prises sans la fille restent valides.

**5. Révélation progressive**
- La dramaturgie écrit le fait et la **scène** de révélation.
- L'écriture de cette scène l'**ancre** sur un temps de scène.
- Avant ce temps, écriture et découpage reçoivent : « le spectateur ignore X ». Le découpage reçoit aussi « révélation à mettre en scène ».

**6. « Fabrique la scène 3 », puis « termine le film »**
- Recette « scène → aperçus » : découpage, identité du lieu sans image adoptée (arrêt pour choix, sauf délégation), planification, traductions, prises. Arrêt après les aperçus.
- « Termine le film » : mêmes recettes sur toutes les scènes, regroupées par voie, éléments protégés préservés.

**7. Retouche manuelle d'un plan, puis « termine le film »** : l'intention retouchée est protégée, donc reprise telle quelle ; le reste du plan reste délégué. Seule sa traduction est refaite si nécessaire.

**8. Film sans dialogue avec narration** : les répliques en mode voix off sont permises ou non selon l'arbitrage G. Les répliques à l'écran restent bloquées.

**9. Flash-back** : les états suivent la position chronologique, pas l'ordre du récit.

**10. Échec répété du moteur** : le Diagnostic le classe en technique. Après le budget de relances, la recette s'arrête sur ce clip avec la raison et continue ailleurs.

**11. Scène sans personnage** : elle tient (lieu, objets, son).

## 8. Hypothèses à expérimenter

Le principe est acquis ; la forme est à prouver. Un banc négatif ouvre une autre forme, il n'abandonne pas le besoin.

| # | Hypothèse | Bras | Décision |
|---|---|---|---|
| **H1a** (labo, en premier) | Le traducteur minimal rend fidèlement une réalisation **donnée** | réalisation détaillée de référence (fixe) → traducteur Cadence, contre le prompt Open H3 IR des mêmes plans ; matière de 264 et 269 (dialogue) | conformité au format, décisions de réalisation respectées une à une, puis vidéo à seed égale |
| **H1b** (labo) | Le découpage Cadence est un bon découpage | découpage Cadence contre les choix de prises d'Open H3 IR, sur les mêmes scènes | défauts cités par des lecteurs IA, puis vidéo avec **le même traducteur** pour les deux |
| **H1c** (labo, ensuite) | La chaîne complète vaut l'existant | `main` (Open H3 IR) contre Cadence (découpage + traducteur) ; bras de diagnostic : découpage Cadence + Open H3 IR, **après vérification qu'il ne réinterprète pas les décisions** | vidéo à l'aveugle, scène jouée en séquence ; seuil fixé avant (arbitrage A) |
| H2 | L'enveloppe des temps de scène n'appauvrit pas la prose | écriture actuelle contre enveloppe | pas de perte en vidéo |
| H3 | La vision de réalisation améliore la cohérence entre plans liés | découpage avec et sans | gain, ou une autre forme |
| H5 | La réflexion aide les missions de jugement | dramaturgie, vision, découpage, avec et sans | par mission |
| H6 | Le plan d'information tient les révélations | cas 269, avec et sans | — |
| H7 | La continuation donne un plan long acceptable | quand le chantier latents sera ouvert | — |
| H8 | Le regroupement par voie fait gagner du temps | ordre libre contre regroupé | temps mesurés |
| H9 | Une mission par appel, ou combinées ; granularité des temps de scène | écriture + consolidation, en 1 ou 2 appels | moins cher à qualité égale |
| H10 | Les fiches d'observation réduisent les contradictions image / texte | avec et sans | — |

Référence : `main` à `71fde4e`, sans réflexion ; la réflexion est essayée dès la conception (H5).

**Ordre de grandeur des appels** (estimation `preuves/Y`, sans réflexion) : 6 à 14 appels par scène de 5 plans, contre 11 à 22 aujourd'hui. La réflexion ajouterait 2 à 4 minutes par scène.

## 9. Consolidation ou refonte ciblée

| Critère | B. Consolidation (v1) | Refonte ciblée (v2.2) |
|---|---|---|
| Principes validés | ajoutés autour de `plans` | chacun a son objet et sa mission |
| Indépendance des moteurs | faible (Open H3 IR dans 32 fichiers) | forte : profils + adaptateurs |
| Pérennité des skills | faible : limites du moteur dans les skills | forte : les skills ne voient que des faits de faisabilité |
| Hybride durable | probable | évité si §10 et la liste de parité sont tenus |
| Régressions | faibles, continues | temporaires sur la branche ; risque de qualité concentré sur H1 |
| Coût | faible par lot, cumulatif | élevé : environ 40 % remplacé, 40 % adapté |
| Risque projet | faible | **branche qui n'aboutit pas** : prototypes d'abord, tranche verticale, puis un court-métrage complet avant la bascule |

**Recommandation : la refonte ciblée**, aux conditions suivantes :
1. les prototypes des missions à risque au labo, avant toute construction ;
2. une tranche verticale avant toute largeur ;
3. **un court-métrage complet** produit sur le nouveau noyau avant la bascule ;
4. des budgets et des critères d'arrêt **par approche testée**.

Un échec arrête l'approche testée et déclenche un diagnostic, puis une réévaluation. **Il n'abandonne pas la refonte** : un défaut du traducteur n'invalide pas les fondations créatives (réserve 6 de GPT).

## 10. Ce qui disparaît

Tout est retiré **avant la bascule**. Aucune compatibilité sauf, si l'arbitrage D le décide, un import ponctuel retiré après usage.

| Ancien | Remplacé par | Retrait |
|---|---|---|
| `plans` pivot, `plan_prompt_sections`, `plan_refs`, `plan_prompt_versions` | `temps_scene`, `plans`, `clips`, `instructions` | tranche réussie |
| `briefs`, `conceptions`, `agent_conversations.fiche` | `projets.cadre`, `delegations`, `elements_vision`, `documents_auteur`, `entites` | entretien branché |
| `scenes.traitement`, `scenes.ambiance` | `dramaturgie`, `sequences`, `intentions_scene`, `changements_etat` | idem |
| `assets` mêlés, lien par nom | `identites`, `references_visuelles`, `generations_image` | idem |
| `jobs` liés au plan | `prises` liées au clip | idem |
| `demandes`, `creations_projet` | recettes, `objectifs`, `operations` | recettes en service |
| péremption ad hoc (`stale-*`, `ficheDescription`) | `dependances` + révisions | idem |
| Open H3 IR (`lib/h3ir/compiler*`, `scripts/h3ir`, `.venv-h3ir`, image Docker) | traducteur MiniMax H3 | **H1c réussi**, ou issue choisie à l'arbitrage A |
| Les 13 skills actuels | missions du §1.1 (la retouche minimale devient un mode du traducteur ; l'accroche, un mode de l'entretien) | chacun remplacé par sa mission |
| `context.ts`, `types.ts`, `conversion.ts`, appliers spécifiques, `checks.ts`, `stillness.ts` | dossiers, contrats, intégration commune | idem |
| `VID_REF2VA`, `injecterValeurs`, `page-agent.ts`, fixtures `plan-h3`, colonnes mortes | — | immédiat |
| Écrans fondés sur plan = clip = fiche H3 | écrans Récit, Réalisation, Fabrication | avant la bascule |

### 10.1 Liste de parité (à valider : arbitrage E)

Gestes actuels à retrouver après la bascule, sauf refus explicite :
- formulaire et entretien (cartes, accroches, changement de direction, « Terminer ») ;
- installateur → recette « film → écrit » ;
- itération par consigne, et **diagnostic à la demande** ;
- **modification de scènes et de plans** : texte, ordre, insertion, suppression, réécriture par consigne ;
- **raccords** : liaison avec le plan précédent, reprise de la dernière image ;
- **régénérations ciblées** : relancer un clip, une variante, relancer les éléments périmés ;
- **retouche minimale du prompt** ;
- import manuel d'une image et d'une vidéo ;
- candidats d'images ;
- temps fort ;
- aperçus en lot ;
- **passage de nuit** (upscale en lot) ;
- affiche ;
- musique selon le cadre ;
- voix off ;
- comparaison de prises ;
- montage (duplication, rognage, export) ;
- styles et aperçus ;
- annulation et reprise des tâches ;
- vue Lecture.

## 11. Stratégie de reconstruction (le plan détaillé suivra la validation)

**Ordre** (détail : feuille de route, doc 03) :
1. **Lot 0 sur `main`** (sécurité), indépendant.
2. **Prototypes au labo**, sans noyau de données, par ordre de risque : traducteur, découpage, chaîne complète, écriture à enveloppe, vision de réalisation.
3. **Contrats et stockage** tirés des prototypes.
4. **Tranche verticale minimale** : une scène **dialoguée**, partie d'un **scénario fourni**, jusqu'à la prise retenue et au montage.
5. Élargissement domaine par domaine, écrans, parité.
6. **Court-métrage complet** sur le nouveau noyau : la tranche n'était qu'une étape intermédiaire.
7. **Bascule** : liste du §10 entièrement retirée, parité vérifiée.

**Isolement :**
- branche `noyau-v2` ;
- **base portant un autre nom** et assertion au démarrage, contre le piège du journal Drizzle daté dans le futur ;
- `MEDIA_ROOT` distinct ;
- préfixes ComfyUI et dossiers de latents **par environnement** ;
- un seul worker à la fois sur le GPU ; si la prod partage la machine, le worker de prod est arrêté pendant les séances de la branche.

**`main` pendant ce temps** : lot 0, plus les correctifs qui protègent tes films (export, rendu retenu, adoption automatique), si tu le veux.

**Réussite** :
- règles des §2-§3 vérifiées par des tests ;
- bancs favorables ;
- un changement de moteur ne touche que son adaptateur ;
- liste de parité tenue.

## 12. Arbitrages propres à cette version

| # | Question | Recommandation |
|---|---|---|
| **A** | Seuil de H1c et issue en cas d'échec | Seuil : Cadence **pas moins bon qu'Open H3 IR sur chacune des deux scènes**, et zéro erreur de format. En cas d'échec : arrêt de l'approche, diagnostic par H1a et H1b, réévaluation ; la bascule attend. Option que **toi seul** peux ouvrir : un adaptateur Open H3 IR temporaire derrière le profil moteur, avec date de retrait. |
| **B** | Budgets et usage de `main` | Un budget par prototype et pour la tranche, en soirées et en minutes de GPU, que tu fixes. Dépassement ou échec : arrêt, diagnostic, réévaluation (pas d'abandon automatique). `main` reçoit le lot 0 et les 3 correctifs de protection. |
| **C** | ~~Films longs~~ | **Tranché par la réserve 7** : pas de limite de durée, travail par séquence dès que le dossier ne tient plus. |
| **D** | Projets existants à la bascule | **Tranché (30/11)** : base neuve, rien à importer (la base actuelle ne contient que des tests). |
| **E** | Liste de parité (§10.1) | La valider ; rayer ce que tu ne veux plus. |
| **F** | Délégations par défaut | Fabrication et réalisation appliquent, **hors éléments protégés**. Récit et identités proposent dès qu'une prise en dépend. Vision : toujours toi. |
| **G** | Voix off dans un film « sans dialogue » | Permise (narration), répliques à l'écran interdites. Ou tout interdit. |

**Décidé par défaut (contestable d'un mot)** :
- granularité « temps de scène », réglée par H2 et H9 ;
- tables en français (`CLAUDE.md`) ;
- disposition des lieux en texte ;
- identité vocale gardée même si MiniMax ne l'exploite pas ;
- évaluation croisée (accord C) dans le protocole du labo (doc 04), pas dans le produit ;
- profil sans continuation pour la tranche ;
- musique selon le cadre et la vision, génération musicale hors périmètre.
