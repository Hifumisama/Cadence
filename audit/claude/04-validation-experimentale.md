# 04 — Protocole de validation expérimentale

> **Statut (30/11)** : les principes de ce protocole restent valables (référence, variabilité, évaluation croisée, budgets, arrêt). Les critères par lot du §9 se rapportent au plan v1, archivé. Ils seront réécrits avec le plan de migration v2, après validation de l'architecture v2.1. Les hypothèses à tester sont désormais celles de `02` §8, et H1 passe en premier.

Aucun résultat nouveau ici. Les chiffres cités viennent du journal du worker ou de notes, et sont signalés.

## 1. Référence à figer avant toute modification

- Commit `71fde4e` étiqueté.
- Modèle, quantification, réglages llama-swap, `.env` effectif (`LLM_*`), workflows ComfyUI, version d'Open H3 IR.
- Sauvegarde base + médias.
- Chiffres exportés de la base (requêtes en lecture seule prêtes dans `preuves/G` §6).

Ordres de grandeur actuels [journal, 2026-10-16 → 11-27, versions et modèles mélangés, **pas une référence propre**] :

| Genre | n | médiane |
|---|---|---|
| Appel LLM | 1214 | 17 s |
| Image | 332 | 39 s |
| Vidéo | 381 à 398 selon le filtre | environ 3 min |

## 2. Deux natures de validation

### 2.1 « À comportement constant » (lots 1, 6, une partie du 4)

Critère : **les entrées envoyées aux moteurs sont identiques** avant et après (prompt, références, seed, paramètres, dossier LLM). Gratuit, objectif, sans GPU ni lecture. C'est la principale protection de la migration.

### 2.2 « Comportement modifié » (lots 3, 5, 7, 8, bancs P16 et P08)

Essai écrit **avant** lancement : question, variable unique, règle de décision, plafond (appels, minutes GPU), accord de l'auteur.

## 3. Corpus

| Cas | Matière | Capacité | État |
|---|---|---|---|
| A. Film 264 « L'île des couleurs » | sans dialogue, le plus abouti | non-régression | base à vérifier |
| B. Projet 269 « Irina » | dialogue et révélation | P08, répliques | entrées sur disque |
| C. Projet 259 | transformation, action | continuité, mouvement | cartographie des défauts disponible |
| D. Pitch d'une phrase | à écrire | entretien, initiative | gratuit |
| E. Réserve : Les Yeux de Rubis | hors dépôt | scénario fourni, fidélité | **jamais utilisé pendant la mise au point** |

ECLIPSE n'a pas été retrouvé. Le conte au dragon n'existe pas ; il peut remplacer D. Pas sept films : un film complet seulement au passage final.

Deux jeux **gratuits** sont à ajouter :
- des contradictions plantées (heure du jour, tenue, référence absente, réplique sans locuteur, renommage), pour les lots 3, 4 et 7c ;
- les 12 modifications du lot 4, avec leur résultat attendu.

## 4. Niveaux et métriques

| Niveau | Mesure automatique | Jugement |
|---|---|---|
| Intégration | rien perdu ni écrasé ; périmés signalés contre attendus ; faux positifs | aucun |
| Mission isolée | appels, jetons, durée, renvois, invalides, troncatures | défauts cités par un lecteur IA, vérifiés |
| Collaboration | coupes de contexte, inventions marquées « fournies » | lecture ciblée |
| Rendu | durée réelle contre demandée, essais par plan retenu | duel vidéo |
| Film | temps jusqu'au premier plan retenu, temps GPU cumulé, gestes et attentes | une question à l'auteur |
| Matériel | changements de modèle, temps de chargement | aucun |
| Maintenabilité | nombre d'endroits à changer pour une capacité moteur ; tests de contrat | aucun |

Pas de score global.

## 5. Première mesure : la variabilité

À entrée égale, trois répétitions (texte : aucune température n'est fixée côté application pour la plupart des skills ; vidéo : trois seeds). Sans elle, aucun écart ne peut être interprété et **aucun seuil de qualité ne doit être posé**.

## 6. Évaluation croisée praticable

1. **Les faits d'abord** : code, puis lecteurs IA pour les défauts, avec citation exacte.
2. L'auteur n'est sollicité que s'il reste un doute qui change la décision.
3. **Pas de duels de textes** pour l'auteur. Des vidéos, à l'aveugle, côtés tirés au sort.
4. Une séance = une décision, une question, avec « égalité / aucune / je passe ».
5. Votes et clés **écrits sur disque**, pas seulement dans un artefact ou une conversation.
6. ChatGPT et Claude : fichiers anonymisés ; ils déclarent ne pas avoir vu le mouvement. Leur accord ne prouve rien (biais partagés ; [NOTE] 1/5 et 0/5 d'accord avec l'auteur).
7. Modèle local : facultatif, jamais juge de sa propre sortie.

## 7. Raisonnement

La R&D (06 §6) veut commencer avec la réflexion activée ; le code la coupe partout, après des délais dépassés et des appels de 110 à 150 s. **C'est l'arbitrage A4.**

- Dans les deux cas, la référence mesurée est **l'état actuel (sans)**, pour que les comparaisons aient un point fixe.
- La réflexion se teste skill par skill, en commençant par ceux de jugement (traitement, relecture), avec temps, jetons, troncatures et qualité.
- Seul l'interrupteur fonctionne avec le serveur actuel : « laisser le modèle doser son effort » n'est pas réalisable aujourd'hui.

## 8. Budgets proposés

Dérivés des médianes, **pas mesurés comme coûts de banc** :

| Essai | GPU estimé |
|---|---|
| Duel vidéo minimal (4 plans × 2 variantes) | environ 25 min |
| Le même avec 3 seeds | environ 75 min |
| Comparaison de texte, 9 scènes × 3 | à calculer après lecture de la base |

Proposition de plafond par lot, à confirmer : **une séance de 75 min de GPU au plus par question**.

## 9. Critères d'arrêt et d'acceptation

**Arrêter** quand la règle de décision est atteinte, le plafond épuisé, ou après deux tours sans écart détectable (on garde l'existant).

| Lot | Accepté si |
|---|---|
| 0 | restauration vérifiée ; une migration mal datée fait échouer un test ; CI verte et bloquante |
| 1 | un test par défaut, rouge avant et vert après (D1 démontré sans GPU en mode stub) ; entrées moteurs identiques |
| 2 | référence rejouable ; variabilité connue |
| 3 | texte de 15 000 caractères transmis entier ou dépassement annoncé ; aucun dépassement de contexte sur le corpus |
| 4 | 12 modifications écrites à l'avance, résultat attendu de chacune, toutes conformes ; aucun faux périmé au premier chargement ; renommage manuel sans rupture |
| 5 | plans marqués immobiles par l'auteur en vidéo : écart dans la variabilité mesurée ; moins d'appels |
| 6 | entrées moteurs identiques |
| 7 | duel vidéo favorable (ou arrêt après deux tours sans écart) |
| 8 | par sous-lot : non-régression sur A, gain sur au moins un autre cas ; réserve E vérifiée à la fin |
| 9 | scène jusqu'aux aperçus en un geste, interruption et reprise réussies |
| 10 | une demande faite depuis une scène aboutit à une proposition visible dans l'atelier |
| Bancs P16, P08 | duel vidéo à l'aveugle sur plans liés (P16) ; cas « révélation » (P08) |

**Non-régression générale** : aucune perte de données, de rendu ou de sélection.

## 10. Leçons déjà acquises (à ne pas rejouer sans raison)

| Leçon | Force |
|---|---|
| Relances de contrôle majoritairement injustifiées et modifiant l'œuvre | assez solide (traces), un seul lecteur |
| Réflexion non gagnante sur l'écriture de scène | faible (2 scènes) |
| Open H3 IR bat un LLM seul (4/4) ; le style de mise en scène perd (4/4) | moyenne : clé et vidéos présentes, votes non retrouvés |
| Le découpage structuré appauvrit l'écriture (3/3) | moyenne à faible |
| Les écarts des fiches viennent surtout d'entrées contradictoires | moyenne, un lecteur non aveugle |
| La matière écrite compte plus que le modèle vidéo | faible |
