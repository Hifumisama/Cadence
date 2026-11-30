# Expérience P8 — axe narratif : dramaturgie et évaluation narrative

Refonte des fondations, phase 1 : `audit/claude/03-feuille-de-route.md`, P8. Aucun GPU vidéo : 44 appels de texte au modèle local.

## Question

1. Le modèle local produit-il une **dramaturgie** structurée et cohérente (propos, enjeux, arcs, scènes en événements visibles, faits à révéler rattachés à une scène), avec ou sans réflexion ?
2. Produit-il une **évaluation narrative** utile, chaque constat appuyé sur une citation exacte, sans réécrire le texte ?

## Jeux

- `p8-dramaturgie`, 6 cas :
  - le pitch d'une phrase (le dragon de la R&D) ;
  - les briefs de 264 et 259 ;
  - les 3 scénarios fournis du corpus.
- `p8-evaluation`, 5 cas : les scénarios de 264 et 259, et les 3 scénarios du corpus.
- Bras : `sans` et `avec` réflexion, température 0,7, 2 répétitions.

Les textes de 264 et 259 restent dans les jeux ignorés par git.

## Contrôles (code, certains seulement)

- **Dramaturgie** :
  - bloquants : titres de scène uniques, révélation qui vise une scène existante, structure non vide ;
  - signal : durée totale.
- **Évaluation** : bloquant, chaque citation est retrouvée **mot pour mot** dans le scénario. Seules les apostrophes, les guillemets et les espaces sont normalisés.

## Résultats, 2026-11-30

### Dramaturgie

Essai `labo/runs/2026-11-30-11-24-54-dramaturgie-p8-dramaturgie`, 24 appels.

| Réglage | Échecs | Renvois | Bloquants restants | Durée moyenne | Jetons de sortie |
|---|---|---|---|---|---|
| sans réflexion | 0 | 0 | 0 | 16 s | 1 400 |
| avec réflexion | 0 | 0 | 0 | 51 s | 4 400 |

Les deux réglages sont conformes du premier coup. Il y a un seul signal, une durée, sans réflexion.

**Qualité (lecture de Claude, à la demande de l'auteur, sans duel) : pas d'écart net entre les deux réglages.**
- **Fidélité.** Les deux respectent les scénarios fournis : mêmes événements, répliques reprises, peu d'inventions, et chacune déclarée. Avec réflexion, l'outil scinde parfois une scène de l'auteur (La Dernière Livraison) et le dit.
- **Granularité.** Sans réflexion, l'outil découpe parfois très fin : 264 donne 13 scènes de 10 s, contre 6 de 20 s avec réflexion. C'est utile pour la réalisation, mais ce n'est plus vraiment de la dramaturgie.
- **Arcs.** Sur le pitch du dragon, la version sans réflexion est plus dramatique (le dragon menaçant se révèle blessé). Avec réflexion, l'arc est plus plat. Sur Le Marché des Ombres, la version avec réflexion est plus complète : 6 révélations, et l'ombre devient un personnage.
- **Défaut commun aux deux réglages : les « faits à révéler » sont souvent banals.** Exemples : « la petite fille a une gourde », « l'île est colorée », « la fresque va être peinte ». Ce sont des faits du décor, et non des informations retenues au spectateur puis livrées. Le défaut est prouvé dans les deux réglages, il appelle donc une correction de consigne : un fait à révéler est une information que le spectateur ignore et dont la découverte change sa lecture. On corrigera au prochain essai de la dramaturgie, par une seule règle, conformément au protocole.

### Évaluation narrative

Essai `labo/runs/2026-11-30-13-53-16-evaluation-narrative-p8-evaluation`, 20 appels.

| Réglage | Échecs | Renvois | Bloquants restants | Durée moyenne | Jetons de sortie | Évaluations sans aucun constat |
|---|---|---|---|---|---|---|
| sans réflexion | 0 | 2 | 2 | 14 s | 940 | **6 / 10** |
| avec réflexion | 0 | 3 | 0 | 66 s | 5 900 | 1 / 10 |

**Les deux citations fautives sont de vraies erreurs de copie, et le contrôle a raison :**
- « **Elle** se lève d'un bond… » au lieu de « **La jeune femme** se lève d'un bond… » (264) ;
- « gravée « A. V » » au lieu de « gravée « A. V. » » (La Dernière Livraison) : le point manque.

Sans réflexion, le renvoi ne les a pas corrigées. Avec réflexion, les 3 renvois ont tous abouti.

**Lecture des constats (Claude, sur pièces) :**
- **Sans réflexion, la relecture est complaisante.** 6 évaluations sur 10 ne relèvent rien, dont les 4 de Cabine 7 et du Marché des Ombres. Elles ne donnent alors que des points forts.
- **Avec réflexion**, les constats sont précis et se vérifient dans le texte :
  - la cause de l'arrêt de la cabine n'est jamais montrée ;
  - la photo qui fonde la révélation de La Dernière Livraison n'est pas visible à l'écran ;
  - le revirement d'Antoine est abrupt.
- **La gravité est instable d'une répétition à l'autre.** Sur La Dernière Livraison, une répétition donne 3 constats mineurs, l'autre 7 dont 3 majeurs. Sur Le Marché des Ombres, une répétition ne relève rien.
- L'évaluation n'a réécrit aucun passage.

## Décisions provisoires

| Mission | Réglage retenu | Raison |
|---|---|---|
| dramaturgie | **sans réflexion** | aussi conforme et de qualité équivalente à la lecture, 3 fois plus rapide ; duel écarté par l'auteur, qui s'en remet à la lecture de Claude |
| évaluation narrative | **avec réflexion** | sans réflexion, elle laisse passer 6 scénarios sur 10 sans rien relever ; avec réflexion, toutes les citations finissent exactes |

**Contrat provisoire de l'évaluation narrative :**
- ne relever que des constats appuyés sur une citation exacte, vérifiée par le code ;
- ne rien réécrire ;
- donner une gravité indicative seulement : elle varie trop pour trier ou bloquer quoi que ce soit.

Pour un avis stable, il faudra soit agréger 2 lectures, soit faire relire par l'auteur les seuls constats majeurs. C'est à mesurer dans P4.

## Suite

- Corriger la consigne des faits à révéler, puis relancer la dramaturgie une fois, sans réflexion.
- P4, l'écriture de scène, réutilisera l'évaluation narrative comme relecteur.
