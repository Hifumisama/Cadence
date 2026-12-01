# 0004 — Contrat de l'écriture de scène : prose libre, enveloppe courte

Statut : **proposé** (2026-11-30, brouillon de la nuit autonome).

## Contexte

P4 (`labo/proposals/ecriture-scene/`, `labo/src/missions/ecriture.ts`, `labo/src/world.ts`, [fiche](../../labo/proposals/experiment-p4-ecriture.md)). Architecture : doc 02 §2.1.

## Décision proposée

**Une scène par appel, dans l'ordre du récit chronologique, sans réflexion** (contrat tenu aussi bien, 5 à 8 fois plus rapide ; la réflexion surcharge l'enveloppe d'objets).

**Entrée** : `cadre`, `film` (titre, propos), `scene` (titre, position, fonction, résumé, événements, ambiance, durée, et selon le cas `texteAuteur`, `notesAuteur`), `entites`, `etatsEntree` (calculés + narratif), `voisines`, `informations` (à révéler ou à cacher).

**Sortie** : `temps` (2 à 5), chacun avec une **prose libre** et une **enveloppe exacte** : titre, lieu, participants, répliques (locuteur, texte, langue, mode), changements d'état (`tenu_par`, `lieu`, `tenue`, `blessure`, `etat`), faits révélés, durée. Puis `nouveauxObjets`, `etatSortie`, `resume`, `alertes`.

**Règles**

| Règle | Catégorie | Effet |
|---|---|---|
| noms connus (lieux, personnages, objets déclarés) | contrat | bloquant |
| un locuteur à l'écran est parmi les participants | contrat | bloquant |
| aucune réplique dans un film sans dialogue | contrat | bloquant |
| répliques de l'auteur mot pour mot, une fois, dans l'ordre | contrat | bloquant |
| chaque fait à révéler révélé, aucun fait à cacher dévoilé | contrat | bloquant |
| changement d'état sur un nom connu, valeur valide | contrat | bloquant |
| chaque temps a une durée | contrat | bloquant |
| guillemets autour d'une réplique retirés | correction mécanique | — |
| « un personnage tenu par un objet » échangé ; « un objet tenu par un objet » ignoré | correction mécanique | — |
| durée à ±20 % ; contradictions du monde ; alertes | pratique | signal |

**États** : le code les rejoue d'une scène à l'autre (`world.ts`) ; l'état narratif est la prose `etatSortie` de la scène précédente.

## À trancher

1. **Événement perdu** : le contrat ne le voit pas, les événements sont du texte libre (une chaîne sur deux perd un événement sur 264, la nuit du 30/11). Option : donner un identifiant à chaque événement et exiger que chaque temps cite ceux qu'il montre. **Recommandé** : cela colle aux identifiants stables (doc 02 §2.2).
2. **Temps de 0 s** : bloquant depuis la nuit du 30/11, mais le renvoi ne l'a pas corrigé la seule fois où il a servi. Consigne renforcée, non vérifiée.
3. **Consolidation** : signal seulement. Ses 2 signaux faux (objet rangé dans un sac) ont disparu avec la consigne sur `tenu_par` (0 sur 9 appels) ; les contenants ne sont toujours pas modélisés.
