# Bilan de la phase 1 — brouillon, duel final joué

Refonte des fondations, point d'étape 1. Rédigé la nuit du 2026-11-30, mis à jour le 2026-12-01 après le vote. **Rien n'est décidé ici** : continuer, réorienter ou arrêter une approche est ta décision.

**Duel final : la chaîne Cadence ne vaut pas encore `main`** (0 victoire, 1 égalité, 2 défaites sur 3 scènes). [Diagnostic](experiment-p3p5-final.md#diagnostic).

## En une page

| Mission | Prototype | Verdict à ce jour | Réglage |
|---|---|---|---|
| Traducteur MiniMax H3 | P1 | **retenu** (1 victoire, 2 égalités contre Open H3 IR, sans répliques) | sans réflexion |
| Dramaturgie | P8 | **retenue** ; faits à révéler corrigés | sans réflexion |
| Évaluation narrative | P8 | retenue comme avis, pas comme barrière | avec réflexion |
| Découpage | P2 | **retenu par ta dérogation** | avec réflexion |
| Écriture à enveloppe | P4 | **enveloppe retenue** (jugée sur les faits) | sans réflexion |
| Vision de réalisation | P5 | **non confirmée** (jugée seulement dans la chaîne entière) | avec réflexion |
| Chaîne complète contre `main` | P3 | **pas à parité** | — |

## Ce qui est retenu, avec les preuves

### Traducteur (P1)
- Texte : sans réflexion, avec la correction des chevrons, 24 premières réponses sur 24 conformes. Cette nuit : **15 sur 15** conformes du premier coup (la correction a servi sur les 15).
- Vidéo : sonde de 3 clips, 1 victoire et 2 égalités contre Open H3 IR après le lexique des valeurs de plan.
- Deux corrections mécaniques de plus depuis : lexique des mouvements, langue des répliques.
- **Pas testé en vidéo : les répliques.** 264 n'en a pas.

### Dramaturgie et évaluation (P8)
- Dramaturgie : conforme du premier coup dans les deux réglages ; qualité équivalente à la lecture.
- Faits à révéler : règle corrigée cette nuit (liste vide sur 264, vraies révélations gardées).
- Évaluation : sans réflexion, 6 scénarios sur 10 sans aucun constat ; avec réflexion, citations exactes et constats vérifiables. Gravité instable.

### Découpage (P2)
- Duels : gagne la scène longue (mise en scène, transitions), perd deux fois la scène courte sur deux défauts diagnostiqués. Retenu par dérogation.
- Apports : vocabulaire fermé, durées tirées du contenu, contradiction signalée au lieu d'être réparée (vérifié de nouveau cette nuit sur la scène 3).

### Écriture à enveloppe (P4)
- 15 durées de scène sur 15 exactes, répliques et révélations à leur place.
- Cette nuit, sur 264 : 6 scènes, 0 bloquant, 3 renvois ; une chaîne sur deux perd un événement (le titre à l'écran).

## Ce qui reste ouvert

| Sujet | État | Proposition |
|---|---|---|
| Parité avec `main` (duel final) | non atteinte ; Open H3 IR reste | corriger les défauts diagnostiqués, puis décider d'une vérification |
| Plans longs et uniques | 7,8 s par plan contre 3,2 s ; cause non isolée | règle de rythme au découpage et à la vision, à juger en vidéo |
| Écriture qui ajoute une action contraire à l'événement | vue sur la scène 1 ; aucun contrôle | relier chaque temps à son événement (ADR 0004) ne suffit pas seul : consigne à préciser |
| **Cabine 7 jouée dans l'appli** | aucune trace dans le dépôt, à confirmer par toi ; les identités du labo sont écrites par Claude | à faire avant la tranche (phase 3), qui s'appuie sur Cabine 7 |
| Répliques en vidéo | jamais rendues avec la chaîne Cadence | à juger au premier rendu de la tranche |
| Fidélité aux événements | aucun contrôle : les événements sont du texte libre | contrat à décider (ADR 0004) |
| Scène du scénario fourni perdue (dramaturgie) | maintenant bloquante ; première réponse : 6 appels sur 50 sur Le Marché des Ombres ; le renvoi en récupère 1 sur 2 | ancres de position dans le noyau (ADR 0002) |
| Titre du film à l'écran | les mots ne passent pas de l'écriture au découpage | porter le titre comme donnée du plan (ADR 0005 et 0006) |
| État d'un décor (mur effacé ou peint) | le découpage choisit parfois l'image du mauvais état | variantes d'état des identités (doc 02 §2.3), à traiter en phase 3 |
| Consolidation du monde | 2 faux signaux (objet rangé dans un sac), disparus après correction de la consigne (0 sur 9 appels) | garder en signal ; un contenant n'est toujours pas modélisé |
| Temps d'écriture à 0 s | maintenant bloquant ; le renvoi ne l'a pas corrigé une fois ; consigne renforcée, non vérifiée | à vérifier à la prochaine écriture |
| Ambiance par scène | une scène à plusieurs lieux répète toute sa progression dans chaque clip | ambiance par plan ou par lieu (ADR 0008) |

### P6, la réflexion
Pas un chantier à part : réglage fixé mission par mission (tableau ci-dessus).

### P7, taille des dossiers
Mesurée cette nuit sur 264 et le corpus (premier appel de chaque cas) :

| Mission | Jetons d'entrée | Jetons de sortie |
|---|---|---|
| dramaturgie | 1 300 à 2 600 | 600 à 1 800 |
| écriture d'une scène | 2 700 à 3 100 | 500 à 1 500 |
| vision (film) | 1 400 | 1 700 (réflexion comprise) |
| découpage d'une scène | 2 800 à 3 400 | 3 800 à 14 700 (réflexion comprise) |
| traduction d'un clip | 1 900 à 2 100 | 400 à 750 |

Tout tient très loin sous le budget de 44 000 jetons. **Pas mesuré sur un long texte d'auteur** : c'est le seul cas qui déciderait du passage par séquence.

## Ce que tu auras à décider

1. La suite du duel final : corriger et revérifier, déroger, ou réorienter. En attendant, Open H3 IR reste ([ADR 0001](../../docs/adr/0001-open-h3-ir-garde-style-retire.md)).
2. Les arbitrages encore ouverts du doc 02 §12 : A (seuil et issue), B (budgets), E (liste de parité), F (délégations), G (voix off).
3. Les [ADR proposés](../../docs/adr/) de la phase 2.
4. Continuer vers la phase 2, réorienter, ou arrêter une approche.
