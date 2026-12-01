# 0002 — Contrat de la mission « dramaturgie »

Statut : **proposé** (2026-11-30, brouillon de la nuit autonome). Rien n'est accepté sans ta décision au point d'étape de la phase 1.

## Contexte

Mission prototypée dans P8 (`labo/proposals/dramaturgie/`, `labo/src/missions/narratif.ts`, [fiche](../../labo/proposals/experiment-p8-narratif.md)). Architecture : doc 02 §1.1 et §2.1.

## Décision proposée

**Réglage** : un appel, sans réflexion (aussi conforme et de qualité équivalente à la lecture, 3 fois plus rapide).

**Entrée**

| Champ | Contenu |
|---|---|
| `cadre` | durée en secondes, langue des répliques ou « Sans dialogue », style, musique ; contraignant |
| `vision` | `pitch`, et selon le cas `momentsValides`, `documentsAuteur`, `personnages`, `lieux`, `notes` |

**Sortie** : `propos`, `enjeux`, `personnages` (désir, obstacle, arc), `sequences` → `scenes` (titre, lieu, résumé, durée, événements visibles), `faitsAReveler` (fait, qui le sait, scène de révélation ; **liste vide admise**), `inventions`, `questions`.

**Règles**

| Règle | Catégorie | Effet | Source |
|---|---|---|---|
| titres de scène uniques | contrat | bloquant | une révélation doit pouvoir désigner une scène |
| chaque révélation vise une scène existante | contrat | bloquant | même raison |
| structure non vide | contrat | bloquant | — |
| un fait à révéler est caché, et sa découverte change la lecture | consigne | — | P8 : faits de décor dans les deux réglages ; corrigé et vérifié le 2026-11-30 |
| durée totale à ±20 % | pratique | signal | estimation à ce stade |
| scénario fourni : durée au moins égale à 60 % de la demande | contrat | bloquant | scène du scénario perdue (nuit du 30/11) |

## À trancher

**La scène perdue.** Avec un scénario fourni, la structure s'arrête parfois après la première scène (première réponse : 6 appels sur 50, ancienne et nouvelle consigne). Options :

1. rendre `duree` bloquant quand `documentsAuteur` contient un scénario et que la durée tombe sous 60 % ;
2. un contrôle de couverture : chaque réplique de l'auteur se retrouve dans les événements (certain, mais la mission n'est pas tenue aujourd'hui de les citer) ;
3. découper le scénario en ancres par le code et exiger que chaque ancre soit couverte (doc 02 §7, scénario 1).

**Appliqué au labo la même nuit** : 1 (`scenario-couvert`). Il bloque les 4 pertes rejouées et rien d'autre ; sur 20 appels neufs, le renvoi récupère 1 perte sur 2, l'autre échoue visiblement.

**Recommandation** : 3 dans le noyau, parce qu'elle sert aussi la fidélité et les ancres de position ; garder 1 en attendant.

## Pas décidé ici

Le stockage (tables du doc 02 §2.1) et le travail par séquence pour un long texte (non mesuré).
