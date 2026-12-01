# Rapport de la nuit du 2026-11-30

Session autonome, selon la charte de la [passation 11](11-reprise-refonte.md).

> **Avant de voter, lis seulement les sections 1 à 3.** La section 4, la fiche du duel, le bilan et les ADR disent ce que contient chaque bras.

## 1. Résumé

1. **Le duel final est prêt** : 27 clips rendus sans échec, deux pages montées, aucune réponse enregistrée. **C'est ce qui t'attend.**
2. **Faits à révéler** : corrigés et vérifiés. Trois autres défauts prouvés corrigés au labo.
3. **Bilan de phase 1** et **ADR 0002 à 0008** : en brouillon, statut « proposé ».
4. Les médias de 264, absents de cette machine, ont été retrouvés sur le serveur ComfyUI.
5. Tout est poussé sur `refonte`. Rien sur `main`, ni prod, ni base, aucun code de la phase 3.

```
Phase 0  Sécurité de main      ██████████  fait
Phase 1  Prototypes au labo    █████████░  il manque ton vote
         P1  traducteur        ██████████  retenu
         P8  narratif          ██████████  faits à révéler corrigés cette nuit
         P2  découpage         ██████████  retenu (dérogation)
         P4  écriture          ██████████  enveloppe retenue
         P3+P5 duel final      █████████░  à jouer
Phase 2  Contrats (ADR)        ██░░░░░░░░  brouillons, pas commencée
Phases 3 à 6                   ░░░░░░░░░░
```

## 2. Décisions gardées pour toi

### Avant de jouer

| # | Décision | Options | Ma recommandation |
|---|---|---|---|
| 1 | **Quelle page jouer ?** (une seule) | a. « même pipeline » : les prompts de `main` re-rendus cette nuit · b. « originaux » : les rendus de `main` du 18/11, prévus par la passation | **a.** Le pipeline de rendu a changé depuis le 18/11 (même prompt, même seed, vidéo différente) ; a compare les textes à matériel égal |
| 2 | **La règle de décision** | a. Cadence vaut `main` s'il gagne ou fait égalité sur **chacune des 3 scènes**, sans défaut de format visible · b. une autre, fixée avant de voter | **a**, l'arbitrage A du doc 02 étendu à 3 scènes |

### Après le vote

| # | Décision | Ce qu'elle débloque |
|---|---|---|
| 3 | Open H3 IR : retrait, adaptateur temporaire avec date, ou maintien (l'ADR 0001 le garde aujourd'hui) | ADR 0006, doc 02 §10 |
| 4 | Point d'étape de la phase 1 : continuer, réorienter, arrêter une approche | la phase 2 |
| 5 | La tranche sans continuation entre clips, alors que `main` sait enchaîner | ADR 0007 |
| 6 | Cabine 7 jouée dans l'appli : où en es-tu ? | la tranche (phase 3) |
| 7 | Les « à trancher » de chaque ADR, avec ma recommandation dans chacun | la phase 2 |

## 3. Ce qui t'attend : le duel

**Lancer la page**, dans PowerShell, depuis le dossier du dépôt :

```powershell
npx tsx labo/src/cli.ts video-duels "D:/Projets Vidéos/Cadence/labo/runs/2026-11-30-23-19-30-rendu-p3p5/meme-pipeline/duels.json"
```

Puis ouvrir l'adresse affichée (`http://127.0.0.1:4751/`). La commande s'arrête seule une fois tes réponses enregistrées. Pour la page « originaux », remplace `meme-pipeline` par `originaux`.

- **3 duels**, un par scène, joués d'un bout à l'autre : environ 4 minutes de vidéo en tout.
- **Une question** : « Laquelle gardes-tu ? » (ou « égalité », « aucune », « je passe »).
- **À regarder** : l'enchaînement des actions ; les défauts de format (sujets confondus, texte parasite, prise manquante) ; le ton aventureux que tu demandais pour la scène 2.

**Le verdict**, après le vote :

```powershell
npx tsx labo/src/cli.ts video-duels-score "D:/Projets Vidéos/Cadence/labo/runs/2026-11-30-23-19-30-rendu-p3p5/meme-pipeline/lecture" --pair "A,B"
```

Je n'ai **pas regardé** les vidéos du duel : contrôle technique seulement (pistes, durées, ni image noire ni silence), et la page servie une fois puis arrêtée. Si le port 4751 est pris, un ancien `node` est à arrêter.

Les vidéos et les pages sont **sur cette machine seulement** (`labo/runs/` et `labo/datasets/` sont ignorés par git) : à copier si tu changes de PC avant de voter.

---

## 4. Détail par étape

> Cette section dit ce que contient chaque bras.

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

### Étape 2 — Duel final P3+P5 (prêt)

- Fiche écrite et commitée **avant** tout appel (`719f6d1`) : [experiment-p3p5-final.md](../proposals/experiment-p3p5-final.md). Elle donne les essais, les chiffres, les choix entre répétitions et **les défauts du bras B vus sur le texte avant rendu**, non corrigés exprès.
- Médias de 264 : le serveur ComfyUI avait les 11 images de référence et les 12 rendus de `main`. Copiés (lecture seule) dans `labo/runs/p3p5-media/`, ignoré par git, avec leur provenance. Les 6 images envoyées aussi par le labo le 30/11 sont identiques à l'octet.
- Outillage ajouté : mission « vision de réalisation », rendus « suite » au labo, commandes `p3p5-*`.
- Rendus : 27/27, 74 min, aucune panne.
- Déterminisme confirmé à pipeline constant (PSNR infini sur 1379).

### Étapes 3 et 4 — Bilan et ADR (brouillons)

- [Bilan de la phase 1](../proposals/bilan-phase-1.md), avec la mesure des dossiers (P7) tirée des essais de la nuit.
- ADR [0002](../../docs/adr/0002-contrat-dramaturgie.md) dramaturgie, [0003](../../docs/adr/0003-contrat-evaluation-narrative.md) évaluation, [0004](../../docs/adr/0004-contrat-ecriture-de-scene.md) écriture, [0005](../../docs/adr/0005-contrat-decoupage-et-vision.md) découpage et vision, [0006](../../docs/adr/0006-contrat-traducteur-minimax-h3.md) traducteur, [0007](../../docs/adr/0007-profil-moteur-minimax-h3.md) profil moteur, [0008](../../docs/adr/0008-plan-et-clip.md) plan et clip.
- Aucun schéma de données, aucune migration, aucun code de la phase 3.
- `BACKLOG.md` : ligne « En cours » mise à jour.

### Étape 5 — Corrections prouvées (fait)

Appliquées **après** les rendus : le duel n'en dépend pas.

| Défaut | Correction | Vérification | Résultat |
|---|---|---|---|
| écriture : les 3 renvois de la nuit portaient sur un sac | 2 corrections mécaniques et 1 consigne sur `tenu_par` | rejeu sans appel, puis 9 appels | renvois sur un sac 3 → 0 ; faux signaux de continuité 2 → 0 |
| écriture : un temps de 0 s passait | contrôle bloquant `duree-d-un-temps` | rejeu, puis les mêmes 9 appels | bloqué ; **le renvoi ne l'a pas corrigé**. Consigne renforcée ensuite, **non vérifiée** |
| dramaturgie : une scène du scénario disparaît | contrôle bloquant `scenario-couvert` | rejeu des 40 réponses, puis 20 appels | bloque les 4 pertes et rien d'autre ; le renvoi récupère **1 sur 2**, l'autre échoue visiblement |

Détail dans les fiches [P4](../proposals/experiment-p4-ecriture.md) et [P8](../proposals/experiment-p8-narratif.md).

**Non corrigés, parce qu'ils demandent un choix de forme** : les trois « à trancher » des ADR 0005 et 0008 et le plafond de références non vérifié par la planification (ADR 0007), vu à la lecture du code et jamais en défaut.

### Ce qui a échoué

- Le premier lancement du labo (copie de dossier) : aucun appel parti, corrigé.
- Aucun rendu, aucun appel au modèle en échec ensuite. Aucun arrêt pour mémoire basse.

## 5. Décidé par défaut

- Modèle LLM : celui des essais de la phase 1.
- Étape 1 : 36 appels de plus que les 4 prévus, pour vérifier que la règle ne supprime pas de vraies révélations et qu'elle n'est pas la cause de la scène perdue.
- Duel : récit = traitement existant de 264 (pas de nouvelle dramaturgie) ; durées de scène visées = celles de l'app (15, 40, 58 s, alors que le traitement vise 47 s pour la scène 2) ; style et musique = ceux des clips de référence de P1.
- Duel : bras A re-rendu sur le pipeline actuel, en plus des rendus d'origine prévus par la passation (décision 1).
- Vision de réalisation : forme décrite dans la fiche, un appel avec réflexion.
- Identités de la scène 3 réécrites en français depuis les fiches de `main` (`labo/datasets/p3p5-identites.json`, ignoré par git).
- Seuil de la scène perdue : 60 % de la durée demandée (option 1 de l'ADR 0002).
- Écriture : un objet « tenu par » un objet est ignoré, un personnage « tenu par » un objet est inversé, sans renvoi.

## 6. Temps GPU et LLM

| Poste | Quantité | Temps de calcul |
|---|---|---|
| LLM | 97 appels, 104 réponses | 30 min |
| Rendus vidéo | 27 clips | 74 min |

Session de 23 h 38 à environ 1 h 50. La file ComfyUI était vide avant chaque séance, et l'est à la fin ; aucun serveur de duel ne tourne.
