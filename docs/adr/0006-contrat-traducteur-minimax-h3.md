# 0006 — Contrat du traducteur MiniMax H3

Statut : **proposé** (2026-11-30, brouillon de la nuit autonome).

**Contredirait l'[ADR 0001](0001-open-h3-ir-garde-style-retire.md)** (« Open H3 IR reste le compilateur ») s'il est accepté avec le retrait d'Open H3 IR. Cette partie dépendait du duel final : le 2026-12-01, la chaîne Cadence **n'a pas atteint la parité** ([fiche](../../labo/proposals/experiment-p3p5-final.md)). **L'ADR 0001 reste en vigueur.**

Pourquoi le rouvrir : le banc de 0001 opposait Open H3 IR à un LLM seul qui décidait aussi la mise en scène, sans règle ni contrôle. Ici, la réalisation est décidée en amont et le traducteur est tenu par des contrôles.

## Contexte

P1 (`labo/proposals/h3-traducteur/`, `labo/src/missions/h3-traducteur.ts`, [fiche](../../labo/proposals/experiment-p1-traducteur.md)). Doc 02 §5.1.

## Décision proposée

**Un clip par appel, sans réflexion, température 0,1, renvois sur les seuls bloquants, échec explicite.**

**Entrée** : durée, style, ambiance, `sujets` (numéro d'image, nom, type, description), `plans` (début, fin, valeur, angle, mouvement, action, son, répliques), `sonGlobal`, `musique` ou null. En français, sans syntaxe moteur.

**Sortie** : les six sections en anglais.

**Règle d'entrée d'une règle** : elle cite sa source, et le défaut constaté qui la justifie. Les conventions d'Open H3 IR n'entrent pas.

| Règle | Catégorie |
|---|---|
| six sections présentes ; sujets définis ; étiquettes connues ; type de tâche ; marqueurs de conservation ; format des prises | moteur (bloquant) |
| aucune prise après la fin effective (grille 17k+5) | matériel (bloquant) |
| une prise par plan, aux mêmes instants ; valeur de plan du lexique ; répliques mot pour mot ; musique du cadre | contrat (bloquant) |
| 350 à 500 mots | pratique (signal ; non suivie : 106 à 215 mots la nuit du 30/11, sans effet prouvé) |

**Corrections mécaniques** : étiquettes entre chevrons (utile sur 15 réponses sur 15 la nuit du 30/11) ; langue des répliques.

## À trancher

- Retrait d'Open H3 IR, ou adaptateur temporaire derrière le profil moteur, avec date de retrait (arbitrage A).
- **Répliques jamais jugées en vidéo.**
- Retouche minimale d'un prompt : mode du traducteur (doc 02 §1.1), pas prototypé.
