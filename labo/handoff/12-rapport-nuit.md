# Rapport de la nuit du 2026-11-30

Session autonome, selon la charte de la [passation 11](11-reprise-refonte.md). **Rapport en cours**, mis à jour après chaque étape.

## 1. Résumé

- **Faits à révéler** : corrigés et vérifiés.
- **Duel final P3+P5** : en préparation. Les médias de 264, absents de cette machine, sont sur le serveur ComfyUI.
- Bilan de phase 1 et ADR : à faire.

```
Phase 0  Sécurité de main      ██████████  fait
Phase 1  Prototypes au labo    ███████░░░  en cours
         P1  traducteur        ██████████  retenu
         P8  narratif          ██████████  faits à révéler corrigés cette nuit
         P2  découpage         ██████████  retenu (dérogation)
         P4  écriture          ██████████  enveloppe retenue
         P3+P5 duel final      ░░░░░░░░░░  en préparation
Phase 2  Contrats (ADR)        ░░░░░░░░░░
Phases 3 à 6                   ░░░░░░░░░░
```

## 2. Décisions gardées pour toi

À compléter.

## 3. Ce qui t'attend

À compléter.

## 4. Détail par étape

### Mise en route sur la nouvelle machine

| Écart constaté | Ce que j'ai fait |
|---|---|
| Le modèle du `.env` (`gemma4-26b-A4B`) n'existe plus sur le serveur LLM | `qwen3.8-27b-swift1.5-mtp-thinking-m`, celui des essais de la phase 1, passé à chaque commande ; `.env` inchangé |
| `fs.cpSync` (Node 24.6) arrête le processus sans message quand le chemin contient « Vidéos » : le labo ne pouvait lancer aucun essai | copie écrite à la main (`labo/src/files.ts`), commit `727d425` |
| `node_modules` en retard sur la branche (`zod`, `knip` absents) | `npm install`, fichier de verrouillage inchangé, aucune dépendance ajoutée |
| Cache `.next/dev/types` d'une autre branche : typecheck en échec | déplacé dans le dossier temporaire de la session (Next le recrée) |

Ensuite : typecheck et `knip` propres, 927 tests réussis, 12 ignorés, 0 échec.

### Étape 1 — Faits à révéler (fait)

- Correction et vérification : commit `3d6539e`, détail dans [la fiche P8](../proposals/experiment-p8-narratif.md).
- 264 : liste vide aux deux répétitions. Dragon : un seul vrai secret. Aucun fait de décor.
- Contrôle ajouté (non prévu) : les vraies révélations de Cabine 7, La Dernière Livraison et Le Marché des Ombres sont gardées.
- **Défaut antérieur découvert** : une scène du scénario fourni disparaît parfois (ancienne consigne 1/14, nouvelle 3/16, même cas).
- Essais : `labo/runs/2026-11-30-22-42-29…22-50-50-dramaturgie-p8-dramaturgie`. 40 appels, 0 échec.

## 5. Décidé par défaut

- Modèle LLM : celui des essais de la phase 1 (voir ci-dessus).
- Étape 1 : 32 appels de plus que les 4 prévus, pour vérifier que la règle ne supprime pas de vraies révélations et qu'elle n'est pas la cause de la scène perdue.

## 6. Temps GPU et LLM

À compléter.
