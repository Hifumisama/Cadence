# 03 — Plan de migration

Révisé après contre-audit (`preuves/Z`).

## 1. Méthode

- **Couture par couture**, derrière l'interface existante. Pas de réécriture parallèle (deux workers ne peuvent pas partager une base).
- **Expand / contract** : chaque lot ajoute et bascule ; les suppressions sont regroupées dans un lot de contraction final, après sauvegarde vérifiée. Fin de « supprimer sans migrer ».
- **Pas de double écriture.** Drapeaux rares, chacun avec sa date de retrait.
- **Projets existants** : donnée nouvelle absente = comportement actuel. Aucune renumérotation (les chemins de médias en dépendent).
- **Chaque lot peut être le dernier.**

Risques selon `CLAUDE.md`. Tailles S/M/L = **estimation de lecture**, pas une mesure. **Le goulot est ton temps** (sauvegardes, séances GPU, votes), pas le code.

## 2. Mise en production pendant le chantier

Point non traité dans la première version.

- **Avant le lot 1** : prod épinglée sur une étiquette `sha-…`, ou Watchtower coupé. Pas de déploiement automatique pendant le chantier.
- **Migrations des lots 1 à 10 additives seulement** (colonnes nullables) : l'ancien web reste compatible avec le nouveau schéma, ce qui couvre la fenêtre web neuf / worker ancien et l'inverse.
- **Déploiement d'un lot** : sauvegarde, montée de l'image (le worker migre au démarrage, `scripts/docker/worker-entrypoint.sh:20`), vérification des comptages, puis seulement on rouvre l'usage.
- **Lot de contraction** (suppressions) : procédure de maintenance écrite (arrêt, sauvegarde, migration, contrôle). Le retour à une image précédente n'est plus possible ensuite ; c'est déjà le cas depuis la migration 0089.
- Une migration qui échoue fait redémarrer le worker en boucle : la sauvegarde du même instant est le filet.

## 3. Vue d'ensemble

```
0 Filets
└─ 1 Défauts de données
   └─ 2 Référence mesurée
      ├─ 3 Fidélité des entrées LLM ─┬─ 5 Contrôles ─┐
      ├─ 4 Péremption et impacts     │               ├─ 8 Skills
      ├─ 6 Capacités moteur ─────────┴───────────────┘
      ├─ 7 Compilation (banc)
      ├─ 9 Production par scène (après 4)
      └─ 10 Conversation (après 4)
11 Contraction ; bancs P16 et P08 en parallèle dès le lot 2
```

| Lot | Contenu | Risque | Taille | GPU | Point d'étape |
|---|---|---|---|---|---|
| 0 | Filets | sans risque | M | non | ✔ |
| 1 | Défauts de données | faible | M | non | ✔ |
| 2 | Référence mesurée | sans risque | M | oui, sur accord | ✔ |
| 3 | Fidélité des entrées LLM | moyen | M | comparaison | |
| 4 | Péremption, impacts, lien asset ↔ brief | moyen | M | non | ✔ |
| 5 | Contrôles | moyen | S | comparaison | |
| 6 | Capacités moteur, dette | faible | S | non | |
| 7 | Contexte de compilation | moyen | S | banc | |
| 8 | Skills | moyen à haut | L, en 4 sous-lots | banc | ✔ |
| 9 | Production par scène | moyen | M | essai réel | |
| 10 | Conversation globale, étape 1 | moyen | M | non | ✔ |
| 11 | Contraction | moyen | S | non | |
| Bancs | Vision de réalisation (P16), information au spectateur (P08) | — | — | oui | décision |

À chaque point d'étape : bilan, `BACKLOG.md` mis à jour, et tu décides de continuer, réordonner ou t'arrêter.

## 4. Les lots

### Lot 0 — Filets

1. Sauvegarde base + médias du même instant, et **une restauration essayée** (comptages identiques). Acter si les latents sont jetables.
2. Prod épinglée (§2). Tag git sur `71fde4e`.
3. CI : régler knip, publier les images **seulement si la CI passe**, sortir `agents/**` du `paths-ignore`, passer à `npm ci`.
4. Migrations :
   - écrire la règle de datation du journal et ajouter un test (horodatages strictement croissants, une nouvelle entrée postérieure à la dernière) ;
   - ajouter un test « base migrée = `schema.ts` » par `information_schema` : `db:generate` est cassé (instantanés arrêtés à 0012), le reconstruire n'est pas nécessaire ;
   - corriger `CLAUDE.md`.
5. `labo/` ignoré sur `main`. `essais/` sauvegardé hors du PC.
6. Postgres local disponible pour les tests de base.

**Réussi si** : restauration vérifiée ; une migration mal datée fait échouer un test ; CI verte et bloquante.

### Lot 1 — Défauts de données (entrées des moteurs inchangées)

| # | Correctif | Test |
|---|---|---|
| D1 | Quand l'upscale de l'essai retenu se termine, le final devient le retenu. Puis : liste en lecture seule des plans déjà touchés, réparation et ré-export sur ton accord | test sans GPU (`COMFYUI_MODE=stub`) + vérification à l'écran |
| C13 | Lancer une variante ne retire plus le rendu retenu ; l'état « en itération » reste affiché | test montage |
| D4 | Pas d'adoption automatique si l'asset a changé depuis le lancement | test |
| D5 | Chaque applier relit la valeur courante avant d'écrire | un test de modification concurrente par applier |
| D2, D3 | `plans.fiche_base` enregistrée au lancement ; arrêt avec raison si le brief a changé | test |
| D9 | Interrompre ComfyUI au dépassement de délai | test sur le client stub |
| D10 | Retirer le réglage FPS de l'interface | — |

C13 était présenté comme un arbitrage dans la version précédente. C'est un accord explicite violé par le code : c'est un défaut.

**Réussi si** : un test par défaut, rouge avant et vert après ; entrées des moteurs identiques (instantanés).

### Lot 2 — Référence mesurée

1. Traces : réglages effectifs, raison d'arrêt, commit, première réponse et constats d'un renvoi.
2. Journal : temps de chargement des modèles.
3. **Tests de caractérisation** sans GPU : entrées LLM construites (instantanés), sorties réelles d'`agent_traces` rejouées dans les appliers sur base jetable, graphes ComfyUI injectés, un cycle de job en mode stub.
4. Corpus figé, chiffres exportés, **variabilité à entrée égale** (doc 04).

**Réussi si** : on prouve qu'un changement « à comportement constant » envoie exactement les mêmes entrées aux moteurs, et on connaît la variabilité.

### Lot 3 — Fidélité des entrées LLM (après la référence)

1. D6, D7 : plus de coupe de la matière de l'auteur ni des plans de l'inventaire ; règle de dépassement de budget (doc 02 §5.3).
2. D8 : message de renvoi exact ; garder la première réponse valide.
3. `delegue` gardé jusque dans le brief ; statuts transmis aux skills.
4. États d'entrée et de sortie transmis à l'inventaire, à la fiche, à l'itération.
5. Priorité des sources dans les dossiers, une mission à la fois, découpage de `context.ts` sur place.

**Mesure** : jetons par appel contre le budget de 44 000 (risque de saturation de l'inventaire [HYPOTHÈSE]).
**Réussi si** : un scénario de 15 000 caractères arrive entier, ou l'application dit ce qui manque ; aucun dépassement de contexte sur le corpus ; lecture IA des sorties sans perte constatée de la matière de l'auteur.

### Lot 4 — Péremption, impacts, lien asset ↔ brief

1. Péremption avec raisons, à partir de `fiche_base` (description d'asset, ambiance, références, répliques, durée, temps fort) ; liaison `coupe` → `suite` ; parent d'un asset dérivé.
2. Impacts annoncés avant de changer une image, une description ou une ambiance.
3. `iteration-plan` : un changement d'événement ou de réplique demande confirmation (R09).
4. Lien asset ↔ entrée de brief (doc 02 §4) : rapport à blanc des orphelins, remplissage, bascule de la lecture.

**Réussi si** :
- **jeu de 12 modifications écrites à l'avance**, avec le résultat attendu de chacune (périmé ou non, raison), toutes conformes ;
- au premier chargement d'un projet restauré, aucun plan n'est périmé (absence de `fiche_base` = inconnu) ;
- renommer un personnage à la main garde le lien.

**On arrête si** les alertes deviennent du bruit à l'usage : on retire les raisons fautives.

### Lot 5 — Contrôles

Classer chaque contrôle en bloquant ou signalement ; plus de renvoi sur signalement (arbitrage A5) ; signalements montrés ; la relecture ne les reçoit plus comme obligations.

**Mesure** : sur le corpus A à C, 3 répétitions, nombre de plans que **tu marques immobiles en vidéo**, avant et après ; nombre d'appels.
**On arrête si** l'écart dépasse la variabilité mesurée au lot 2 : un réglage rétablit le renvoi.

### Lot 6 — Capacités moteur et dette

Module unique de capacités ; injection dans les skills ; retrait du code mort (`VID_REF2VA`, `injecterValeurs`, `page-agent.ts` si le lot 10 ne le réutilise pas, `sansReflexion`, paramètres jamais lus) ; `GLOSSARY.md` (unité de tournage, prise, chaîne) ; ADR des décisions de ce dossier.
**Réussi si** : entrées des moteurs identiques ; dossiers des skills différents seulement sur les lignes attendues.

### Lot 7 — Contexte de compilation (banc)

Une variable à la fois : 7a ligne de style figée par le code ; 7b fin du plan précédent pour un `suite` ; 7c avertissements de contradiction avant compilation (déterministe, jeu de contradictions plantées).
**On arrête si** deux tours se passent sans écart : on garde l'existant et on corrige `brief-schema.json`, qui promet un comportement absent.

### Lot 8 — Skills (4 sous-lots, un à la fois)

- 8a : textes périmés et contradictoires. Relecture du diff, sans banc.
- 8b : `prompt-asset`, avec des guides par type et l'affiche à part ; les traits décidés sont rendus en français et proposés pour la fiche de l'asset.
- 8c : `iteration-plan` reçoit son contexte complet ; l'entretien distingue « on peut créer » de « à préciser ».
- 8d : fusion `scenario-scene` + `scenario-episode`, après un banc vidéo (déjà préparé sur `labo-qualite`).

On garde l'ancienne version tant que le corpus n'a pas tranché.

### Lot 9 — Production par scène

Ajouts :
- une étape `rendu` optionnelle ;
- « Prépare cette scène » ;
- un arrêt après les aperçus ;
- une reprise qui consulte ComfyUI ;
- la réécriture d'une scène par consigne.

**Réussi si** : une scène va jusqu'aux aperçus en un geste, et peut être interrompue puis reprise.

### Lot 10 — Conversation globale, étape 1

Un point d'entrée sur chaque page (film, scène, plan, asset), dont la page fixe la portée. Les résultats passent par les propositions, avec la même revue. Pas de routage par LLM.
**Réussi si** : une demande faite depuis une scène aboutit à une proposition visible dans l'atelier, sans réexpliquer le contexte.

### Lot 11 — Contraction

Suppression :
- des replis arrivés à échéance (rapprochement par nom, ancienne péremption) ;
- des colonnes mortes (`scenes.genre`, `plan_refs.retention`, `duree_montage_secondes` si inutile, `megapixels` hérités…).

La procédure de maintenance est décrite au §2.

### Bancs des principes validés : P16 et P08

Ils démarrent dès que la référence existe (lot 2).

**Vision de réalisation (P16).** Une note de réalisation courte, par film et par scène, est donnée au compilateur et au scénariste. Elle est comparée à l'existant sur des **plans liés** d'une même scène.

L'ADR 0001 ne tranche pas cette question. Il a testé autre chose : un paragraphe de style de réalisateur, par genre, sur 4 plans indépendants, avec une seule seed. Il montre seulement que des consignes de mise en scène peuvent nuire, d'où le banc.

**Information au spectateur (P08).** Le test porte sur le cas « révélation » (projet 269) : une ligne « ce que le spectateur sait » ajoutée au traitement.

Pour l'un comme pour l'autre : si le banc est favorable, l'implémentation passe dans un lot dédié et additif, en respectant la règle 8. Sinon, le principe reste porté par la prose et les skills.

## 5. Projets existants et données

| Donnée | Traitement |
|---|---|
| Projets, plans, assets, rendus | lus sans conversion |
| `fiche_base` | absente = « inconnu », pas « périmé » |
| Lien asset ↔ brief | rempli avec rapport ; non résolu = repli par nom jusqu'au lot 11 |
| `delegue` | pas de reconstitution sur l'ancien |
| Plans touchés par D1 | liste, puis réparation sur accord |
| Latents | non sauvegardés par Cadence ; repli image prévu |

## 6. Dette, défauts, améliorations

| Nature | Lots |
|---|---|
| Risque d'exploitation | 0 |
| Défaut actuel | 1, 3 (D6-D8) |
| Dette historique | 6, 11 |
| Amélioration issue des fondations | 3, 4, 5, 9, 10 |
| Hypothèse créative à prouver | 7, 8, bancs P16 et P08 |

## 7. Règles de conduite

- Une branche par lot, `main` toujours déployable, fusion avec sauvegarde fraîche.
- Commits sur demande seulement. Aucune dépendance ajoutée. Aucun GPU sans accord.
- Ce plan entre en concurrence avec le « Prochain » du `BACKLOG.md` (leçons du film 264, affiche, rejouer le 259) : à trier par toi.
