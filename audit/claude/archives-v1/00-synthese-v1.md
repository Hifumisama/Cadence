# Audit des fondations de Cadence — synthèse et arbitrages

29 novembre 2026 · `main` @ `71fde4e` · lecture seule, aucun code modifié.

| Document | Contenu |
|---|---|
| **00** (ici) | verdict, arbitrages, décisions prises par défaut |
| [01](01-audit-existant.md) | audit de l'existant, défauts, matrice de conformité, contestations de la R&D |
| [02](02-architecture-cible.md) | architecture cible, contrats, sources de vérité, options écartées |
| [03](03-plan-migration.md) | plan de migration en 12 lots, mise en prod, retour arrière |
| [04](04-validation-experimentale.md) | référence, corpus, métriques, budgets, critères d'arrêt |
| [preuves/](preuves/) | 8 audits (A à H) et un contre-audit indépendant (Z) |

## Méthode

1. Huit audits parallèles, chacun sur un domaine : données, skills, couche LLM, orchestration, expérience auteur, chaîne scénario → montage, laboratoire, contraintes de migration.
2. Relecture par moi des constats les plus lourds, directement dans le code.
3. Un contre-auditeur indépendant a vérifié 20 affirmations : aucune n'est infirmée, plusieurs sont nuancées.
4. Il a aussi relevé des fautes de cadrage dans ma première version (accords explicites rétrogradés, lot mal classé, lien asset ↔ brief irréalisable, mise en prod absente). Elles sont corrigées ici.

## Verdict

**La refonte presque totale n'est pas justifiée par le code.**

L'ossature de vos fondations existe déjà, au moins à moitié :
- collaboration indirecte : aucun skill n'en appelle un autre ;
- production séparée de l'intégration : propositions, revue, application ;
- prévu et produit distingués ;
- péremption calculée sans cascade ;
- candidats et adoption ;
- deux ordres pour le scénario et le montage ;
- boucles toutes bornées ;
- adaptateur moteur isolé.

Les vrais problèmes sont plus précis et plus urgents :

1. **Des pertes silencieuses de choix de l'auteur.**
   - L'export peut prendre l'aperçu au lieu du rendu final (D1).
   - Une nouvelle variante efface le rendu retenu (C13).
   - Une adoption automatique peut écraser une image importée (D4).
   - Une fiche peut être déclarée à jour d'un texte qu'elle n'a pas lu (D2).
2. **La matière de l'auteur coupée sans le dire** : 6 000 caractères au total, le pitch d'ouverture part en premier (D6).
3. **Des contrôles de jugement qui relancent le modèle et modifient l'œuvre** : 29 relances sur 38 sans motif juste, selon le labo [une seule relecture].
4. **Des risques d'exploitation** :
   - journal de migrations daté dans le futur, donc une nouvelle migration serait sautée en silence sur la prod ;
   - aucune sauvegarde dans le dépôt ;
   - prod redéployée automatiquement sans attendre la CI ;
   - `labo/` exposé à un `git add -A`.
5. **Trois principes validés absents du code** : vision globale de réalisation (P16), information au spectateur (P08), conversation globale après la conception (05 §4).

**Recommandation : consolider par coutures** (option B du doc 02), avec une règle qui empêche d'aggraver la table `plans`, aujourd'hui pivot de tout. Ainsi la refonte du noyau de données (option A') reste possible le jour où un besoin la déclenche.

**Niveau de risque.** Pris lot par lot, le plan va de « sans risque » à « moyen ». Deux points seulement sont à haut risque : la refonte du noyau (A'), et la fusion des deux skills de scénario. Les deux sont soumis à un banc ou à un déclencheur.

## Ce que je conteste dans la R&D (détail : 01 §6)

- **« Les modèles ne cohabitent pas »** : vrai pour l'upscale et la création, faux pour le reste. Le coût d'un swap n'est mesuré nulle part.
- **La limite de 10 s** est une décision de l'application (mémoire, précision du geste), pas du workflow.
- **La conversation globale n'existe pas** après la conception, contrairement à ce qu'indique le chantier 05.
- **Les documents ne parlent pas d'Open H3 IR**, qui décide aujourd'hui la mise en scène de chaque plan. Réalisation et fabrication sont donc dans le même appel.
- **Pas de base de connaissances générique, pas d'automate de cycle de vie, pas d'orchestrateur par objectifs, pas d'agent de diégèse** : chacun doublerait ce qui existe sans corriger un défaut observé.
- **Les contrats doivent contraindre l'enveloppe, pas la prose créative** : le découpage structuré a perdu 3 duels sur 3.
- **Les lecteurs IA trouvent des défauts mais ne prédisent pas ton goût** (1 sur 5 et 0 sur 5) [note].

## Arbitrages qui te reviennent

**A1 — Ambition du chantier**
- **B. Consolider par coutures (recommandé).** Lots 0 à 11, chacun livrable seul, avec la règle 8 qui garde la porte ouverte à A'.
- A'. Refondre maintenant le noyau de données (tables séparées récit / réalisation / clip), interface et worker gardés. Coût estimé de 4 à 6 fois la forme minimale ; aucun défaut observé ne l'exige.
- C. S'arrêter aux lots 0 à 2 (filets, défauts, référence).

**A2 — Plan cinématographique et clip** (R07, que tu as validé)
- **Forme minimale (recommandé).** Un clip = une ligne `plans`. Les plans courts sont les prises de la fiche ; un plan long est une chaîne `suite`, montrée comme un seul plan à la lecture.
- Forme complète : une table « plan de réalisation » au-dessus des clips. C'est l'option A'. Déclencheur proposé : devoir diriger un plan continu de plus de 10 s comme un seul objet.

**A3 — Après la création des assets, qui fait foi ?**
- **L'asset pour l'apparence, le brief pour le rôle et la voix (recommandé).**
- Le brief pour tout, l'asset en simple copie.

**A4 — Réflexion du modèle** (ta préférence écrite en 06 §6 contre les mesures du dépôt)
- **Mesurer sur la base actuelle sans réflexion, puis l'activer skill par skill là où elle gagne (recommandé).**
- L'activer partout d'abord, comme le dit 06. Coût connu : appels de 110 à 150 s, des délais dépassés.

**A5 — Contrôles de jugement** (immobilité, gestes répétés…)
- **Les montrer sans relancer le modèle (recommandé).** Un réglage permet de revenir en arrière si les plans immobiles reviennent en vidéo.
- Garder la relance automatique.

**A6 — Forme des principes validés absents du code**
- **Recommandé :**
  - P16 et P08 : un banc d'abord (lot dédié s'il est favorable) ;
  - conversation globale : un point d'entrée sur chaque page, dont la page fixe la portée.
- Les construire directement.

**A7 — Conditions du chantier**
- **Prod épinglée pendant le chantier (recommandé)**, ou Watchtower coupé.
- Place face au « Prochain » du backlog (leçons du film 264, affiche, rejouer le 259) : avant, après, ou en alternance.
- Budget global en soirées, et un point d'étape après les lots 0, 1, 2, 4, 8 et 10.

## Faits que toi seul connais

1. Existe-t-il une sauvegarde de la prod (base et partage NAS) ? Y a-t-il en prod des films à préserver ?
2. Le dépôt GitHub est-il public ? Si oui, `labo/` est à protéger avant tout.
3. En usage réel, le LLM et ComfyUI cohabitent-ils sans ralentissement gênant ?
4. Où se trouve ECLIPSE ?
5. La voix des personnages (réglée sur leur fiche) doit-elle piloter la vidéo ? Aujourd'hui, elle n'a aucun chemin jusqu'au rendu.

## Décidé par défaut (conteste d'un mot)

- Corriger D1 à D10 et C13 (doc 01 §3.1), chacun avec un test ; D1 vérifié d'abord en mode stub et à l'écran.
- Plans déjà touchés par D1 : liste en lecture seule, réparation sur ton accord.
- CI verte puis bloquante ; `agents/**` déclenche la publication ; `npm ci`.
- Test de datation du journal de migrations ; test « base migrée = `schema.ts` » ; on n'essaie pas de réparer `db:generate`.
- `labo/` ignoré sur `main`.
- Réglage FPS retiré de l'interface plutôt qu'injecté.
- Code mort retiré : `VID_REF2VA`, `injecterValeurs`, `sansReflexion`, paramètres jamais lus.
- Dépassement du budget de contexte : jamais de coupe de ta matière ; Cadence le dit et propose un résumé que tu valides.
- Lien asset ↔ brief par un identifiant posé par le code, reporté à chaque réécriture du brief.
- Péremption et sécurité des fiches par `plans.fiche_base` : le brief du compilateur est enregistré et comparé. Pas de mécanisme générique d'empreintes.
- Traces enrichies (réglages effectifs, raison d'arrêt, commit) ; temps de chargement des modèles au journal.
- Capacités du moteur dans un seul module ; les règles nées de défauts du moteur sont déplacées, pas supprimées.
- Répliques et états restent dans la prose ; aucun stockage structuré imposé à l'écriture.
- Pas de nouveau dossier de premier niveau avant la réorganisation de `lib/` déjà prévue.
- Migrations additives jusqu'au lot de contraction, qui suit une procédure de maintenance.
- Référence du corpus : 264, Irina (269), 259, un pitch d'une phrase ; réserve tirée des Yeux de Rubis.
- Pas de duel de textes pour toi : des vidéos à l'aveugle, votes enregistrés sur disque.

## Prochaine étape proposée

Tes réponses à A1-A7 et aux faits. Ensuite, sur ton « go » : le **lot 0** (sauvegarde et restauration, prod épinglée, CI, garde-fous de migration, `labo/`), puis la vérification de D1.
