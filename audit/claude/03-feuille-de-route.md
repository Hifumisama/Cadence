# 03 — Feuille de route de la refonte

30 novembre 2026. Remplace le plan de migration v1 (archivé). Fondée sur l'architecture v2.2 (doc 02).

## Principes

- **Les risques d'abord.** On prototype d'abord les missions dont dépend la qualité des films : traducteur, découpage, écriture. On ne construit le noyau qu'ensuite.
- **Le stockage découle des prototypes.** Les tables du doc 02 sont provisoires : chaque prototype livre le **contrat** de sa mission (entrées, sortie, contrôles), et c'est ce contrat qui fixe la structure.
- **Pas de nouvel audit conceptuel.** Les questions restantes se tranchent par des essais.
- **Arrêter, diagnostiquer, réévaluer.** Un échec arrête l'approche testée, jamais la refonte.
- **Pas d'hybride, pas de rustine renommée.** Ce qui est remplacé disparaît (doc 02 §10). Toute règle ajoutée cite le défaut constaté qui la justifie.
- **Le GPU toujours sur accord.** Chaque séance part d'un budget indicatif : 75 minutes par question, sur la base d'environ 3 minutes de rendu par clip (médiane du journal du worker).
- **Les budgets servent à décider, pas à couper.** Une hypothèse prometteuse peut obtenir une rallonge motivée, que tu accordes.
- **Rôles** :
  - l'auteur arbitre les choix artistiques ;
  - GPT contribue aux protocoles et aux missions expérimentales ;
  - Claude instrumente et intègre ;
  - le modèle local exécute les missions évaluées.

## Vue d'ensemble

```
Phase 0  Sécurité de main (lot 0)                         indépendante
Phase 1  Prototypes au labo                               audio-visuel P1 → P2 → P3 → P5 ; narratif P8, P4 ; P6, P7 en continu
Phase 2  Contrats et stockage (ADR)                       point d'étape
Phase 3  Tranche verticale minimale (branche noyau-v2)    point d'étape
Phase 4  Élargissement : domaines, écrans, parité
Phase 5  Court-métrage complet sur le nouveau noyau       point d'étape
Phase 6  Bascule
```

À chaque point d'étape : un bilan court, `BACKLOG.md` mis à jour, et ta décision (continuer, réorienter, arrêter une approche). GPT peut relire les bilans si tu le souhaites.

## Phase 0 — Sécurité de `main` (indépendante, sur ton accord)

- **Sauvegarde** de la base et des médias du même instant, et **une restauration essayée**.
- **Prod épinglée** (ou Watchtower coupé) et tag git `71fde4e`.
- **CI** : verte (knip), bloquante pour la publication des images, `agents/**` sorti du `paths-ignore`.
- **Migrations** : test de datation du journal, test « base migrée = `schema.ts` », correction de `CLAUDE.md`.
- **Divers** : `labo/` ignoré sur `main` ; `essais/` sauvegardé ailleurs.
- **Si tu le veux (arbitrage B)**, les trois correctifs qui protègent tes films actuels :
  - l'export qui peut prendre l'aperçu ;
  - le rendu retenu effacé par une variante ;
  - l'adoption automatique qui peut écraser une image importée.

## Phase 1 — Prototypes au labo

**Où.** Dans `labo/`, en reprenant l'outillage de la branche `labo-qualite` (export de jeux figés, campagnes, duels à l'aveugle avec votes sur disque, lecteur GPT). Les prototypes importent les briques techniques existantes (exécution LLM, client ComfyUI). Ils ne touchent ni au schéma ni à l'application.

**Matière.**
- **264** : sans dialogue, le meilleur film actuel.
- **269 (Irina)** : dialogue et révélation.
- **259** : action, transformation.
- La réserve (Les Yeux de Rubis) n'est pas utilisée avant la phase 5.

**Mesure commune.** Pour chaque mission : jetons d'entrée et de sortie, durée, renvois, contrôles échoués. Avec et sans réflexion quand c'est une mission de jugement (P6).

### P1 — Traducteur MiniMax H3 minimal (H1a) · risque : retrait d'Open H3 IR

| | |
|---|---|
| Question | Un traducteur minimal rend-il fidèlement une réalisation **donnée** ? |
| Réalisation de référence | Les prises des fiches Open H3 IR déjà rendues et appréciées (264 plans 1 à 5 ; des plans dialogués de 269), réécrites une fois au format de plan Cadence, sans syntaxe moteur, et relues. Les deux bras partent donc de la **même** réalisation. |
| Bras | A : le prompt Open H3 IR d'origine · B : le traducteur Cadence depuis la réalisation de référence |
| Construction | Une consigne courte ; contrôles déterministes du format (sections, étiquettes, références, répliques mot pour mot, grille de durée) ; corrections mécaniques ; 2 tours sur erreurs bloquantes ; échec explicite. **Aucune autre règle sans défaut constaté.** |
| Origine des contraintes | Chaque règle candidate est classée avant d'entrer : **(1) contrainte réelle du moteur** (guide MiniMax, comportement constaté) · **(2) contrainte matérielle** (VRAM, durée, résolution) · **(3) bonne pratique expérimentale** (gain mesuré) · **(4) convention propre à Open H3 IR**. Seules (1) et (2) sont des exigences. (3) entre sur mesure. (4) n'entre pas, sauf si un essai la requalifie. La validation d'Open H3 IR reste un instrument de mesure, pas un cahier des charges. |
| Mesures | conformité (la validation d'Open H3 IR comme instrument, plus les contrôles maison) ; décisions de réalisation retrouvées une à une ; puis **vidéo à l'aveugle, même seed** |
| Budget proposé | 6 à 8 clips × 2 bras, environ 40 à 50 min de GPU (moins si les rendus A existent déjà) |
| Première mesure | variabilité : 3 seeds sur 2 clips du bras A, environ 20 min |
| Livrable | contrat du traducteur et profil MiniMax H3 de départ |
| Arrêt | règle fixée avec toi avant le lancement ; échec → diagnostic du défaut, et une seule règle ajoutée par défaut prouvé |

### P2 — Découpage de scène (H1b) · risque : qualité de la réalisation

| | |
|---|---|
| Question | Le découpage Cadence produit-il de bons plans à partir d'une scène écrite ? |
| Entrées | la prose actuelle des scènes de 264 et 269, identités (descriptions et images adoptées), états d'entrée, profil (durées, faisabilité) |
| Bras | découpage Cadence contre les choix de prises d'Open H3 IR sur les mêmes scènes, **tous deux traduits par le traducteur P1** |
| Mesures | défauts cités par les lecteurs IA (faits d'abord) ; puis vidéo à l'aveugle, scène jouée en séquence ; taille du dossier |
| Budget proposé | 2 scènes × 3 à 4 clips × 2 bras, environ 40 min |
| Livrable | contrat du découpage (forme d'un plan, vocabulaire de cinéma) |
| Arrêt | si perte : diagnostic (prises, durées, caméra, cohérence), autre forme, nouvel essai |

### P3 — Chaîne complète contre l'existant (H1c) · décision sur Open H3 IR

| | |
|---|---|
| Question | Découpage Cadence + traducteur Cadence valent-ils `main` ? |
| Bras | `main` (Open H3 IR) · Cadence (P2 + P1) · diagnostic facultatif : découpage Cadence + Open H3 IR, **après vérification qu'il garde les prises données** |
| Mesures | vidéo à l'aveugle, scène en séquence, une question |
| Budget proposé | environ 36 min, plus 18 min avec le diagnostic |
| Décision | **comparaison intermédiaire.** Le seuil de l'arbitrage A sert de diagnostic. En cas d'échec, P1 et P2 disent d'où vient la perte. **Le verdict global sur la nouvelle chaîne audiovisuelle attend P5**, pour que la nouvelle architecture soit jugée avec sa vision de réalisation. Ce verdict conditionne le retrait d'Open H3 IR. |

### P4 — Écriture de scène à enveloppe et états (H2, H9) · risque : appauvrir la prose

| | |
|---|---|
| Question | Une prose par temps de scène, avec une enveloppe courte (participants, répliques, changements d'état, état narratif d'entrée), vaut-elle l'écriture actuelle ? |
| Bras | `scenario-scene` actuel contre le prototype d'écriture, sur 3 à 4 scènes (264, 269, 259) |
| Mesures | défauts cités ; contradictions détectées par la consolidation du monde **en code** ; puis vidéo sur 2 scènes via P2 et P1 |
| Variante H9 | écriture et extraction des états en 1 appel ou en 2 |
| Livrable | contrat de l'écriture, forme des états calculés et narratifs |
| Budget proposé | environ 25 min de vidéo |

### P5 — Vision de réalisation (H3)

Découpage **avec et sans** une vision courte du film, sur une scène de plans liés. Vidéo à l'aveugle. Si la forme perd, essayer une autre forme (consignes discrètes : rythme, place du son, progression), sans abandonner le besoin. Environ 25 min.

### P6 — Réflexion (H5), en continu

Chaque mission de jugement (découpage, écriture, vision, dramaturgie) est essayée avec et sans réflexion, avec mesure du temps, des jetons, des troncatures et de la qualité.

### P7 — Taille des dossiers, en continu

On mesure le dossier de chaque mission sur 264, 269, 259 et un long texte d'auteur. C'est ce qui fixe la règle du passage par séquence (doc 02 §3.3), sans limite de durée arbitraire.

### P8 — Axe narratif : dramaturgie, écriture, analyse narrative (indépendant)

La qualité narrative est l'une des raisons de la refonte. Cet axe avance **sans attendre** le traducteur ni le découpage.

| | |
|---|---|
| Missions | **dramaturgie** (propos, enjeux, arcs, séquences, faits à révéler et scène de révélation) ; **écriture de scène** (avec P4) ; **évaluation narrative** (constats cités) ; correction ciblée |
| Matière | un pitch d'une phrase ; 269 (révélation, H6) ; un scénario fourni long (texte d'auteur existant) pour la lecture par séquence |
| Mesures | défauts cités par les lecteurs IA ; tenue des révélations ; fidélité au scénario fourni (répliques et passages repris) ; jetons et taille de dossier (P7) ; avec et sans réflexion (P6) |
| Jugement de l'auteur | sur des **synopsis et des structures courtes**, pas des duels de longs textes ; la vidéo vient ensuite, via la chaîne P1-P2 |
| Livrable | contrats de la dramaturgie et de l'évaluation narrative, forme du plan d'information |

**Ordre.**
- Chaîne audiovisuelle : P1, puis P2, puis P3 (comparaison intermédiaire), puis P5. Le verdict global est rendu après P5.
- Axe narratif : P8 dès le départ, et P4 dès que P1 existe.
- **Révision du 2026-11-30, décision de l'auteur après P2** (4 duels vidéo dans la journée, « on n'avance pas beaucoup plus ») :
  - **P3 et P5 sont fusionnés en une seule séance vidéo, en fin de phase 1** : `main` (rendus existants de 264) contre la chaîne Cadence complète, avec sa vision de réalisation. C'est un duel à l'aveugle, une question, et il conditionne le retrait d'Open H3 IR.
  - **P4 se juge sur les faits, sans vidéo** : contradictions détectées par le code, défauts cités, lecture de Claude.
  - **Un seul duel par décision** : un défaut diagnostiqué se corrige et se vérifie sur le texte, sans nouveau re-rendu suivi d'un duel.
- P6 et P7 en continu.

**Hors phase 1** (risque plus faible, testable sans GPU) : conception d'identité et observation d'image (H10), recettes, intégration et péremption.

## Phase 2 — Contrats et stockage (point d'étape)

- Un **ADR par décision** :
  - contrats des missions prototypées ;
  - forme du plan et du clip ;
  - états calculés et narratifs ;
  - granularité de la protection ;
  - forces de dépendance ;
  - profil moteur.
- **Le schéma minimal de la tranche** est déduit de ces contrats, et seulement lui.
- `GLOSSARY.md` mis à jour : plan, clip, prise, temps de scène, protection, référence active.
- Plan de travail détaillé des phases 3 et 4.

## Phase 3 — Tranche verticale minimale (branche `noyau-v2`, point d'étape)

**Isolement :**
- base portant un autre nom, avec assertion au démarrage ;
- `MEDIA_ROOT` séparé ;
- préfixes ComfyUI et dossiers de latents propres à l'environnement ;
- un seul worker à la fois sur le GPU ;
- nouvelle chaîne de migrations, avec règle de datation et test de dérive dès le départ.

**Parcours couvert, de bout en bout :**
- une scène **dialoguée** de 269, à partir d'un **scénario fourni** ;
- écriture (mode adaptation) ;
- consolidation du monde ;
- identités (images importées ou générées, adoptées) ;
- découpage ;
- planification ;
- traduction ;
- aperçus ;
- sélection ;
- montage ;
- export.

**Mécanismes inclus :** intégration commune, protection, révisions, dépendances directes, une recette « scène → aperçus ». L'interface peut rester sommaire.

**Réussi si :**
- le parcours passe d'un geste, et une interruption suivie d'une reprise réussit ;
- une retouche manuelle survit à une relance de la recette ;
- une modification d'identité signale les clips concernés, avec leur raison ;
- la vidéo n'est pas moins bonne que P3.

## Phase 4 — Élargissement

Domaine par domaine, chacun avec ses tests et son retrait de l'ancien équivalent :

1. **Vision et entretien.** On garde l'entretien et ses cartes. Ses sorties alimentent désormais la vision et le monde, à la place du brief.
2. **Récit** : dramaturgie, plan d'information et travail par séquence, selon les contrats issus de P8.
3. **Identités** : conception en français, variantes d'état, observation d'image (H10), affiche.
4. **Réalisation** : vision (selon P5), intentions de scène.
5. **Fabrication** :
   - recettes (scène, film), regroupement par voie (H8) ;
   - diagnostic, retouche minimale, passage de nuit ;
   - musique selon le cadre, voix off.
6. **Péremption** : forces de dépendance, alertes regroupées par cause, **précision mesurée** (faux positifs).
7. **Écrans** Récit, Réalisation, Fabrication ; conversation globale (portée fixée par la page) ; la liste de parité (doc 02 §10.1) cochée ligne par ligne.

## Phase 5 — Court-métrage complet (point d'étape)

- **Le film.** Un court-métrage entier produit sur le nouveau noyau, à partir d'un pitch ou du défi de 10 minutes que tu prépares. La réserve (Les Yeux de Rubis) est utilisée ici pour la première fois.
- **La comparaison.**
  - Qualité : jugement à l'aveugle sur des scènes, contre `main`.
  - Coût : temps GPU et temps humain jusqu'au film fini.
  - Usage : interventions nécessaires, liste de parité.
- **Réussi si :** le film est jugé au moins aussi bon que ce que produit `main`, sans geste de la liste de parité qui manque, ni perte de données.

## Phase 6 — Bascule

- Les films finis de l'ancienne version sont exportés et l'ancienne base sauvegardée (arbitrage D).
- Tout ce que liste le doc 02 §10 est retiré **dans la même version**, sans chemin de compatibilité.
- Mise en prod selon la procédure de maintenance : arrêt, sauvegarde, déploiement, contrôle.

## Principaux risques et réponses

| Risque | Réponse |
|---|---|
| Le traducteur perd en format ou en rendu | P1 isole la traduction ; une règle ajoutée par défaut prouvé ; option d'adaptateur temporaire (arbitrage A) |
| Le découpage maison est moins bon que les choix d'Open H3 IR | P2 isole le découpage ; P5 explore la forme de la vision |
| L'enveloppe appauvrit l'écriture | P4 avant toute structure ; enveloppe réduite au récit |
| La branche s'éternise | budgets par phase, points d'étape, tranche minimale avant toute largeur |
| Hybride, rustines renommées | doc 02 §10 ; règles justifiées par un défaut ; parité vérifiée avant la bascule |
| Collision GPU entre les environnements | un worker à la fois, préfixes propres à chaque environnement |
| Fatigue de jugement de l'auteur | faits et lecteurs IA d'abord ; vidéo seulement ; une question par séance |

## Ce qu'il me faut pour démarrer

1. **Accord pour la phase 0**, et les faits : sauvegardes de la prod, dépôt public ou non.
2. **Arbitrages encore ouverts** (doc 02 §12) :
   - A : seuil de P3, issue en cas d'échec ;
   - B : budgets, correctifs sur `main` ;
   - D : projets existants ;
   - E : liste de parité ;
   - F : délégations ;
   - G : voix off.
3. **Accord GPU pour P1** (environ 1 h avec la variabilité), et la règle de décision de P1 fixée ensemble avant de lancer.
