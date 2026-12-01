# Expérience P4 — écriture de scène à enveloppe et états (H2)

Refonte des fondations, phase 1 : `audit/claude/03-feuille-de-route.md`, P4. Elle est jugée **sur les faits, sans vidéo** (révision du 2026-11-30).

## Question

Une prose écrite par temps de scène, avec une enveloppe courte (lieu, participants, répliques, changements d'état, révélations) lue par le code, vaut-elle l'écriture actuelle ? Et le code peut-il tenir la continuité d'une scène à l'autre ?

## Ce qui est construit

| Pièce | Où | Rôle |
|---|---|---|
| skill `ecriture-scene` | `labo/proposals/ecriture-scene/` | Une scène en 2 à 5 temps. La prose est libre et l'enveloppe exacte. Les objets nouveaux sont déclarés. Il rend aussi l'état narratif de sortie, un résumé et des alertes. |
| contrôles | `labo/src/missions/ecriture.ts` | **Contrat**, bloquant : noms connus, locuteur vu quand il parle à l'écran, aucune réplique dans un film sans dialogue, répliques de l'auteur mot pour mot, chaque fait à révéler révélé et aucun fait à cacher dévoilé. **Signaux** : durée, contradictions de la consolidation, alertes. |
| consolidation du monde | `labo/src/world.ts` | **Code pur.** Il rejoue qui tient quoi, où un objet a été posé, la tenue, la blessure et l'état d'un objet. Il relève trois contradictions : un objet vu ailleurs que là où on l'a posé, un objet tenu par un absent, un objet donné à un absent. |
| chaîne | `labo/src/p4.ts`, `p4-chaine` | Les scènes sont écrites **dans l'ordre**. Chacune reçoit les états calculés par le code, l'état narratif de la précédente, son résumé et les objets déjà déclarés. |

## Corpus

- **259, 261, 264**, 3 scènes chacun : les entrées exactes de l'écriture actuelle. Le bras A est leur sortie stockée, sans appel.
- **Cabine 7, La Dernière Livraison, Le Marché des Ombres**, 2 scènes chacun : la dramaturgie de P8 (sans réflexion, r1) et le texte de l'auteur. On y trouve des dialogues, des objets et des révélations.

## Résultats, chaîne du 2026-11-30

Commit `819c182`, `labo/runs/p4-chaine-2026-11-30-22-17.json`, 30 appels, température 0,7.

| Réglage | Échecs | Renvois | Bloquants restants | Durées de scène | Durée d'appel | Objets déclarés |
|---|---|---|---|---|---|---|
| sans réflexion | 0 | 1 | 0 | 15 sur 15 exactes | 5 à 32 s | 13 |
| avec réflexion | 0 | 1 | 0 | 15 sur 15 exactes | 26 à 223 s | 37 |

**Le contrat tient dans les deux réglages.**
- Sur les films du corpus, les répliques de l'auteur sont reprises mot pour mot et dans l'ordre.
- Chaque révélation tombe dans sa scène, et aucun fait n'est dévoilé avant : « Madeleine est la grand-mère » reste caché dans la rue et se révèle à l'atelier.

**La consolidation : ma première règle était fausse.** Elle a relevé 9 contradictions, dont 8 fausses. Elle situait tout objet au lieu du premier temps où on le voyait, ce qui a donné :
- un sac tenu du début à la fin, signalé dans la forêt ;
- une trappe vue depuis le toit ;
- des horloges vues depuis la rue ;
- un ciré porté par Antoine.

Pire, cet état faux a été transmis à la scène suivante : 264-s2, avec réflexion, a reçu « le sac est sur la plage ». **Corrigé** (commit `93edeae`) : un objet n'a de place que s'il a été posé ou déplacé. La règle est protégée par un test. La chaîne n'a pas été relancée, à la demande de l'auteur.

**Défauts d'écriture prouvés, corrigés dans la consigne** (commit `93edeae`, non relancé) :
- **Avec réflexion, l'écriture déclare le décor et les vêtements comme objets** : voitures, vitrine, banc, porte vitrée, ciré jaune (37 objets, contre 13 sans réflexion). Désormais, le décor appartient au lieu et un vêtement relève d'un changement de tenue.
- **Une alerte prend un changement de lieu entre deux scènes pour une téléportation** (Le Marché des Ombres, scène 2). Désormais, une scène peut commencer ailleurs : le temps passe entre deux scènes.

**Ce qui marche dans les alertes** : 264-s3, sans réflexion, signale à juste titre que « le titre apparaît à l'écran » n'est pas une action visible, et qu'une pierre plate change de lieu sans être transportée.

**Prose : A contre B sur la falaise (264-s2), lecture de Claude.**
- **B est plus propre.** Tout y est visible, sans les phrases de commentaire de A (« C'est le premier choc visuel… », « C'est le moment où elle redevient peintre »), que le découpage devait ensuite écarter. Les temps ont une durée, et la mélancolie du début se voit (« démarche lente, épaules voûtées »).
- **B perd un événement : la découverte de la falaise.** Le premier événement, « elle découvre une falaise aux strates colorées », n'est jamais montré. Elle s'arrête « le regard perdu dans le vide », puis on est « au pied de la falaise ».
- **B est moins dynamique que ce que l'auteur demandait** (« aventureux et dynamique »). Seule la clairière a de l'énergie.
- **A garde la découverte et l'énergie**, mais invente le saut en l'air, la partie que l'auteur a trouvée « un poil ridicule » en vidéo (P2).

Une seule scène a été lue : c'est un indice, pas une preuve. **La perte d'événement est un défaut de fidélité** que le contrat ne voit pas, car les événements sont du texte libre.

## Corrections de la nuit du 2026-11-30 (après les rendus du duel)

Le duel final a utilisé la version **d'avant** ces corrections.

**Défauts constatés** sur les 6 appels de 264 :
- les **3 renvois** portent sur un sac : « la jeune femme tenue par le sac » (inversion) ou « le pinceau tenu par le sac » ;
- la consolidation signale 2 fois, à tort, un pinceau rangé dans le sac et déclaré posé ;
- un **temps de 0 s** (le titre) passe sans contrôle.

**Corrections**
| Correction | Nature |
|---|---|
| un personnage « tenu par » un objet : les deux noms sont échangés (`tenu-par-inverse`) | mécanique |
| un objet « tenu par » un objet : aucun changement (`objet-range`) | mécanique |
| consigne `tenu_par` : l'entité est l'objet, la valeur un personnage ; un objet rangé dans un sac ne change rien | consigne |
| un temps sans durée bloque (`duree-d-un-temps`) | contrat |

**Rejeu sans appel** sur les 6 premières réponses : les 3 renvois disparaissent par le code, le temps de 0 s est bloqué.

**Question avant de lancer** : avec la consigne, le modèle écrit-il encore ces `tenu_par` ou pose-t-il encore le pinceau rangé ? Le renvoi donne-t-il une durée au temps vide ? Essai : 264, 3 chaînes, sans réflexion.

**Résultat** (`labo/runs/p3p5-chaines-2026-12-01-00-46-06.json`, 9 appels) :

| Mesure (premières réponses) | Avant (6 appels) | Après (9 appels) |
|---|---|---|
| `tenu_par` vers un objet | 3 | **0** |
| renvois sur un sac | 3 | **0** |
| faux signaux de continuité | 2 | **0** |
| temps à 0 s | 1 | 1 ; **le renvoi ne l'a pas corrigé** (bloquant restant, échec visible) |

Les 2 « personne » restants sont justes : le sac est posé au pied du mur.

**Seconde correction du temps à 0 s** (consigne, **non vérifiée**) : « chaque temps a sa durée à l'écran, un titre ou une image tenue compris ; jamais 0, prendre ce temps sur les autres ».

## Bilan

- **Retenu : l'enveloppe.** Elle est conforme du premier coup, et elle tient les répliques, les révélations et les durées. Elle apporte ce que l'écriture actuelle n'a pas : un monde lisible par le code d'une scène à l'autre.
- **Réglage : sans réflexion.** Le contrat tient aussi bien, c'est 5 à 8 fois plus rapide, et la réflexion surcharge l'enveloppe d'objets.
- **À surveiller, sans nouveau banc pour l'instant :**
  - chaque événement de la scène doit être visible dans un temps ;
  - les notes de l'auteur (le ton dynamique) doivent être suivies.

  Ces deux points se vérifieront dans le duel final P3+P5, où l'écriture passe dans la chaîne complète.
- **La consolidation corrigée n'est pas encore vérifiée sur de vraies sorties.** Elle le sera à la prochaine écriture, sans chaîne dédiée.
