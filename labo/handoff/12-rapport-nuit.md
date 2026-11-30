# Rapport de la nuit du 2026-11-30

Session autonome, selon la charte de la [passation 11](11-reprise-refonte.md). **Rapport en cours** : les rendus du duel tournent.

## 1. Résumé

- **Faits à révéler** : corrigés et vérifiés.
- **Duel final P3+P5** : texte prêt, 27 clips en cours de rendu. Les médias de 264 ont été retrouvés sur le serveur ComfyUI.
- **Bilan de phase 1** et **ADR 0002 à 0008** : en brouillon, statut « proposé ».

```
Phase 0  Sécurité de main      ██████████  fait
Phase 1  Prototypes au labo    █████████░  il manque ton vote
         P1  traducteur        ██████████  retenu
         P8  narratif          ██████████  faits à révéler corrigés cette nuit
         P2  découpage         ██████████  retenu (dérogation)
         P4  écriture          ██████████  enveloppe retenue
         P3+P5 duel final      ███████░░░  rendus en cours
Phase 2  Contrats (ADR)        ██░░░░░░░░  brouillons, pas commencée
Phases 3 à 6                   ░░░░░░░░░░
```

## 2. Décisions gardées pour toi

À compléter après les rendus.

## 3. Ce qui t'attend

À compléter après les rendus.

## 4. Détail par étape

### Mise en route sur la nouvelle machine

| Écart constaté | Ce que j'ai fait |
|---|---|
| Le modèle du `.env` (`gemma4-26b-A4B`) n'existe plus sur le serveur LLM | `qwen3.8-27b-swift1.5-mtp-thinking-m`, celui des essais de la phase 1, passé à chaque commande ; `.env` inchangé |
| `fs.cpSync` (Node 24.6) arrête le processus sans message quand le chemin contient « Vidéos » : le labo ne pouvait lancer aucun essai | copie écrite à la main (`labo/src/files.ts`), commit `727d425` |
| `node_modules` en retard sur la branche (`zod`, `knip` absents) | `npm install`, fichier de verrouillage inchangé, aucune dépendance ajoutée |
| Cache `.next/dev/types` d'une autre branche : typecheck en échec | déplacé dans le dossier temporaire de la session (Next le recrée) |

### Étape 1 — Faits à révéler (fait)

- Correction et vérification : commit `3d6539e`, détail dans [la fiche P8](../proposals/experiment-p8-narratif.md).
- 264 : liste vide aux deux répétitions. Dragon : un seul vrai secret. Aucun fait de décor.
- Contrôle ajouté (non prévu) : les vraies révélations de Cabine 7, La Dernière Livraison et Le Marché des Ombres sont gardées.
- **Défaut antérieur découvert** : une scène du scénario fourni disparaît parfois (ancienne consigne 1/14, nouvelle 3/16, même cas).
- Essais : `labo/runs/2026-11-30-22-42-29…22-50-50-dramaturgie-p8-dramaturgie`. 40 appels, 0 échec.

### Étape 2 — Duel final P3+P5

- Fiche écrite et commitée **avant** tout appel (`719f6d1`) : [experiment-p3p5-final.md](../proposals/experiment-p3p5-final.md).
- Texte du bras B : écriture r1, vision, découpage r1, 15 traductions conformes. Détail et défauts vus sur le texte dans la fiche.
- **Médias de 264** : absents de cette machine, mais le serveur ComfyUI avait les 11 images de référence et les 12 rendus de `main`. Copiés (lecture seule) dans `labo/runs/p3p5-media/`, ignoré par git. Les 6 images envoyées aussi par le labo aujourd'hui sont identiques à l'octet.
- Rendus : 27 clips (12 pour A re-rendu, 15 pour B), en cours.

### Étapes 3 et 4 — Bilan et ADR (brouillons)

- [Bilan de la phase 1](../proposals/bilan-phase-1.md), avec la mesure des dossiers (P7) tirée des essais de la nuit.
- ADR [0002](../../docs/adr/0002-contrat-dramaturgie.md) dramaturgie, [0003](../../docs/adr/0003-contrat-evaluation-narrative.md) évaluation, [0004](../../docs/adr/0004-contrat-ecriture-de-scene.md) écriture, [0005](../../docs/adr/0005-contrat-decoupage-et-vision.md) découpage et vision, [0006](../../docs/adr/0006-contrat-traducteur-minimax-h3.md) traducteur, [0007](../../docs/adr/0007-profil-moteur-minimax-h3.md) profil moteur, [0008](../../docs/adr/0008-plan-et-clip.md) plan et clip.
- Aucun schéma de données, aucune migration, aucun code de la phase 3.
- `BACKLOG.md` : ligne « En cours » mise à jour.

## 5. Décidé par défaut

- Modèle LLM : celui des essais de la phase 1.
- Étape 1 : 36 appels de plus que les 4 prévus, pour vérifier que la règle ne supprime pas de vraies révélations et qu'elle n'est pas la cause de la scène perdue.
- Duel : récit = traitement existant de 264 (pas de nouvelle dramaturgie) ; durées de scène = celles de l'app (15, 40, 58 s, alors que le traitement vise 47 s pour la scène 2) ; style et musique = ceux des clips de référence de P1.
- Duel : bras A re-rendu sur le pipeline actuel, en plus des rendus d'origine prévus par la passation.
- Vision de réalisation : forme décrite dans la fiche, un appel avec réflexion.
- Identités de la scène 3 réécrites en français depuis les fiches de `main` (`labo/datasets/p3p5-identites.json`, ignoré par git).

## 6. Temps GPU et LLM

À compléter.
