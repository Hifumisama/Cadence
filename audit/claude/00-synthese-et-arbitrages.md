# Refonte des fondations de Cadence : où on en est

30 novembre 2026 · aucun code modifié.

| Document | Statut |
|---|---|
| [01 Audit de l'existant](01-audit-existant.md) | valide : défauts, risques, matrice de conformité |
| [02 Architecture cible v2.2](02-architecture-cible.md) | orientation validée par GPT ; ses 8 réserves intégrées |
| [03 Feuille de route](03-feuille-de-route.md) | **validée** (auteur et GPT, 30/11, avec 4 précisions de GPT intégrées) ; phase 0 en cours |
| [04 Validation expérimentale](04-validation-experimentale.md) | principes valides ; critères par lot de la v1 périmés |
| [retours GPT et auteur sur la v1](retours-gpt-auteur-2026-11-29.md) · [retour GPT sur la v2.1](retours-gpt-v2-1.md) | trace des échanges |
| [preuves/](preuves/) | A-H audits, I Open H3 IR, J inventaire, Z et Y contre-audits |
| [archives-v1/](archives-v1/) | consolidation, rejetée |

## Ce qui a changé en v2.2 (réserves de GPT)

1. **On ne reconstruit pas Open H3 IR.** Le traducteur part minimal. Une règle n'entre que si un défaut constaté la justifie.
2. **Le banc H1 est découpé en trois** :
   - H1a, la traduction d'une réalisation donnée ;
   - H1b, la qualité du découpage ;
   - H1c, la chaîne complète contre `main`.
3. **Référence active, protection et délégation sont distinguées.**
   - Adopter n'est pas figer : une identité adoptée peut avoir des variantes d'état.
   - La protection porte sur ce que tu as touché, pas sur tout l'objet.
   - Les propositions se revoient par lot.
4. **Deux forces de dépendance** : directe (« à réexaminer ») et contextuelle (« peut-être concerné »). Les alertes sont regroupées par cause, et la précision de la péremption est mesurée.
5. **États sous deux formes** : calculés pour le simple (possessions, blessures), narratifs pour le complexe (psychologie, relations).
6. **Un échec arrête l'approche testée**, déclenche un diagnostic et une réévaluation ; il n'arrête pas la refonte.
7. **Aucune limite de durée du film** : le budget de contexte se calcule sur des mesures, et le travail par séquence s'active dès qu'il le faut.
8. **Liste de parité complétée** (modifications de scènes et de plans, raccords, régénérations ciblées, diagnostic). **Un court-métrage complet sur le nouveau noyau avant la bascule.**

## Arbitrages (02 §12) — validés par l'auteur le 30/11 selon ces recommandations

| # | Question | Recommandation |
|---|---|---|
| A | Seuil de P3 (chaîne complète) et issue en cas d'échec | pas moins bon qu'Open H3 IR sur chaque scène, zéro erreur de format ; sinon diagnostic, la bascule attend |
| B | Budgets par phase ; correctifs sur `main` | budgets fixés par toi ; oui aux 3 correctifs qui protègent tes films |
| D | Projets existants | pas d'import ; exporter les films finis |
| E | Liste de parité | à valider |
| F | Délégations par défaut | fabrication et réalisation appliquent, hors éléments protégés |
| G | Voix off dans un film « sans dialogue » | permise |

Le C est tranché par la réserve 7.

**Faits** : sauvegardes de la prod ; dépôt public ou non (pour `labo/`) ; cohabitation réelle des modèles ; ECLIPSE.

## Pour démarrer

1. **Phase 0** sur ton accord : sécurité de `main`, indépendante du reste.
2. **P1** au labo (traducteur minimal) : environ 1 h de GPU, et la règle de décision fixée ensemble avant de lancer.
