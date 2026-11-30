# 01 — Audit de l'existant

29 novembre 2026 · branche `main`, commit `71fde4e` · lecture seule.

Preuves détaillées : `preuves/A` à `preuves/H` (8 audits parallèles). Les constats qui portent le plus de poids ont été relus par moi dans le code ; ils sont marqués **✔**.

**Étiquettes** : [CODE] lu dans le dépôt · [TESTÉ] exécuté ou mesuré · [NOTE] rapporté par un bilan ou un journal, non rejoué · [HYPOTHÈSE] non démontré.

## 1. Périmètre et méthode

| Élément | État |
|---|---|
| Code audité | `main` @ `71fde4e`, 462 commits |
| Référence technique [TESTÉ] | typecheck OK ; 864 tests, 855 réussis, 9 ignorés (base absente) ; `knip` sort en code 1 |
| Non exécuté | application, navigateur, GPU, LLM, base de données (Docker éteint) |
| Non consulté | prod, machine GPU distante, état de la CI sur GitHub |
| Travaux non intégrés | `labo-qualite` (poussée), `chantier-prises-planche` (locale seulement), `deploiement-gpu-runpod` |
| Configuration effective | `.env` lu sans recopier de secret ; deux lignes `LLM_LOCAL_MODELE` ; `LLM_CONTEXTE_TOTAL=44000` |

**Aucun défaut listé ici n'a été reproduit à l'écran.** Ils viennent de la lecture du code.

## 2. Ce que fait réellement Cadence

```
Formulaire (cadre) → Entretien (conversation + notes) → Brief
  → [films > 90 s : traitement] → Scénario (scènes, plans en prose)
  → Relecture → Inventaire (assets + références par plan) → Images
  → Fiche de plan (traduction → Open H3 IR → 6 sections H3)
  → Rendu (aperçu → upscale → finition) → Montage → Export ffmpeg
```

- **Orchestration** : dans le code. Aucun skill n'en appelle un autre. Les sorties d'agents passent par `propositions` → appliers.
- **Exécution** : worker séparé, file en base, une voie ComfyUI et une ou plusieurs voies LLM **en parallèle** ✔ (`worker/index.ts:378-386`).
- **Enchaînements composés** : `demandes` (itération de plan, fiche de plan, ajout de plan, ajout de scène) et `creations_projet` (installateur, jusqu'au scénario relu).

### Où vivent les connaissances

| Connaissance | Référence de fait | Remarque |
|---|---|---|
| Cadre | `conceptions.contenu`, recopié dans `briefs` et `projects` | Écrivain unique respecté |
| Vision, intentions | `briefs.contenu` + messages de l'entretien | Messages plafonnés à la relecture |
| Récit | `scenes` + `plans.description` (prose) | Contient aussi états, répliques, consignes |
| Personnages, lieux, objets | `briefs.contenu` **et** `assets` | Reliés par égalité de nom, aucun lien stocké |
| Identité visuelle | `assets.fichier`, `description`, `promptGeneration` | |
| Voix | `briefs.personnages[].voix` | N'atteint pas la vidéo |
| États diégétiques | `scenes.traitement.etatEntree/Sortie` | Films > 90 s seulement |
| Intention de réalisation | consigne dans la prose, ambiance de scène, temps fort | Pas de vision globale |
| Fabrication | `plans` (durée, seed…), `plan_prompt_sections`, `plan_refs`, `jobs` | |
| Montage | `montage_entrees` | Conforme à la règle des deux ordres |

Détail : `preuves/A` §1 et `preuves/F` §1.

### Responsabilités exercées par les skills

| Skill | Familles R&D cumulées | Point saillant |
|---|---|---|
| `scenario-scene` | récit, état du monde, découpage, fabrication | Définit un plan comme « un appel de génération vidéo » |
| `scenario-episode` | idem, 4 portées | Règles différentes de `scenario-scene` (pas de temps fort, pas de contrôle de mouvement) |
| `prompt-asset` | conception artistique, fabrication | Décide l'identité directement dans le prompt anglais du moteur |
| `iteration-plan` | diagnostic, réalisation, récit | Peut réécrire événements et répliques sans limite d'autorité |
| `notes-entretien` | accompagnement, diégèse, artistique | Meilleure provenance du dépôt (citation vérifiée) |
| `conversation-agent` | accompagnement, récit, artistique | Suffisance = complétude de fiche |
| `inventaire-assets` | diégèse, artistique, fabrication | Lit chaque plan coupé à 400 caractères |
| `traitement-episode` | récit, états, ambiance | Le mieux délimité des skills d'écriture |
| `relecture-scenario` | évaluation | Systématique dans l'installateur |
| `traduction-intent`, `retouche-prompt`, `references-plan` | fabrication pure | Bien isolés, à garder |
| `accroche-scenariste` | accompagnement | Recouvre `lib/agents/hook.ts` |

Détail et poids des systèmes : `preuves/B`.

## 3. Constats

### 3.1 Défauts actuels (à corriger quelle que soit la suite)

| # | Défaut | Preuve | Effet |
|---|---|---|---|
| D1 ✔ | **L'export peut prendre l'aperçu au lieu du rendu upscalé.** La passe de nuit relance avec `garderPret`, le rendu retenu reste l'aperçu, le worker ne le déplace pas, le montage le préfère. | `app/plans/actions.ts:224`, `lib/renders/job-retry.ts:74`, `worker/index.ts:159-164`, `lib/montage/queries-montage.ts:71` | Plans validés « prêt à upscaler » passés par le bouton « passage de nuit ». Démontrable sans GPU (mode stub), à confirmer aussi à l'écran. |
| C13 ✔ | **Lancer une variante efface le rendu retenu.** Le montage retombe sur le plus récent : une variante non choisie entre au film dès qu'elle réussit, et le raccord du plan suivant change. | `lib/renders/job-retry.ts:74`, `queries-montage.ts:71`, `lib/clips/queries-continuity.ts` | Choix écrit le 2026-10-12, mais contraire à C13, **accord explicite** : classé défaut. |
| D2 ✔ | Une fiche compilée est marquée à jour du texte **présent à l'application**, pas du texte compilé. | `lib/agents/appliers/sheet.ts:163-168` | Péremption invisible si le texte change pendant la compilation. |
| D3 ✔ | La fiche appliquée efface et remplace les références d'image du plan sans comparer. | `appliers/sheet.ts:138-150` | Une référence ajoutée pendant la tâche disparaît. |
| D4 ✔ | L'adoption automatique d'image écrase fichier et prompt sans vérifier qu'ils n'ont pas bougé. | `lib/assets/generation-adoption.ts:15-40`, `worker/images.ts` | Une image importée à la main peut être perdue définitivement. |
| D5 | Les propositions n'ont pas de garde : `avant` est enregistré mais jamais comparé à l'état courant. | `lib/agents/proposal-db.ts:190-221` | Une retouche manuelle peut être écrasée sans confirmation. |
| D6 ✔ | **La matière de l'auteur est coupée sans le dire** : 3 000 caractères par message, 6 000 au total, les plus anciens abandonnés. Plafond voulu (« light context »), mais muet. | `lib/agents/context.ts:225-242` | Un scénario fourni est tronqué. Le pitch d'ouverture part en premier. |
| D7 ✔ | L'inventaire lit chaque plan coupé à 400 caractères. | `context.ts:815` | Fin du récit et répliques probablement hors champ [HYPOTHÈSE sur la fréquence]. |
| D8 ✔ | Le renvoi automatique annonce toujours une erreur de schéma, même pour une remarque de style ; si la 2ᵉ réponse est invalide, la 1ʳᵉ, valide, est perdue. | `lib/llm/execute.ts:60-66`, `:130-147` | Le modèle est trompé ; tâche en échec évitable. |
| D9 ✔ | Au dépassement de délai, le prompt ComfyUI n'est pas interrompu. | `worker/index.ts:300-303` | Le rejeu peut s'empiler derrière [effet réel : HYPOTHÈSE]. |
| D10 | Le réglage FPS est éditable mais jamais injecté. | `worker/comfyui/mapping.ts:49`, `preuves/D` §8 | Réglage sans effet. |

### 3.2 Risques d'exploitation (à traiter avant toute évolution)

| # | Risque | Preuve |
|---|---|---|
| O1 ✔ | **Le journal de migrations est daté dans le futur** (0089 = 2026-12-13). Une migration datée d'aujourd'hui serait sautée en silence sur une base existante, et jouée sur une base neuve : les tests resteraient verts. | `db/migrations/meta/_journal.json`, `drizzle-orm/pg-core/dialect.js:62` |
| O2 | `npm run db:generate` est inutilisable (instantanés arrêtés à 0012) [TESTÉ]. `CLAUDE.md` l'annonce encore. | `preuves/H` §3 |
| O3 | Aucune sauvegarde de base ni de médias dans le dépôt. | `preuves/H` §4 |
| O4 ✔ | La publication des images ne dépend pas de la CI ; la prod suit `latest` et Watchtower redémarre seul. | `.github/workflows/images-app.yml`, `docker-compose.prod.yml` |
| O5 ✔ | `paths-ignore: "**.md"` : un commit qui ne touche que des `SKILL.md` ne publie rien [comportement GitHub non testé ici]. | `images-app.yml` |
| O6 ✔ | `knip` échoue, donc la CI est vraisemblablement rouge. | [TESTÉ] |
| O7 ✔ | `labo/` n'est ni suivi ni ignoré sur `main` : un `git add -A` y ajouterait textes et données de tes projets. Le README du labo indiquerait que le dépôt est public [NOTE, à vérifier]. | `git status` |
| O8 | `essais/` et `labo/runs/` n'existent que sur ce PC. | `preuves/G` §0 |

### 3.3 Manques par rapport aux fondations (améliorations, pas des défauts)

1. **Péremption partielle** : elle voit fichier d'asset, prompt, durée, texte du plan, raccord. Elle ignore description d'asset, ambiance de scène, brief, style, temps fort, passage `coupe` → `suite`, parent d'un asset dérivé.
2. **Compilateur aveugle au contexte** ✔ : Open H3 IR reçoit narration, ambiance, références, répliques, durée, seed, temps fort (`lib/h3ir/brief.ts:186-212`). Ni style, ni plan précédent, ni film.
3. ✔ `brief-schema.json` dit que la clause de style ouvre chaque description vidéo. **Le code ne le fait pas.** Elle avait été retirée au rendu faute d'effet ; le lien avec les styles qui dérivent d'une fiche à l'autre [NOTE, audit du 24/11] reste une hypothèse.
4. **Pas de vision globale de réalisation** (P16), ni de représentation de l'information au spectateur (P08).
5. **Pas de conversation globale après la conception.** `lib/agents/page-agent.ts` n'est importé que par son test ✔.
6. **Les contrôles de jugement relancent le modèle** comme des erreurs. Labo [NOTE, un seul lecteur] : 29 renvois sur 38 sans alerte juste ; 19 sur 23 « gestes répétés » ajoutent un geste dicté par le message.
7. **Capacités du moteur dispersées** : durées recopiées dans 4 skills, 4 constantes pour « 6 images », 2 contre 3 vidéos de référence.
8. **Traces insuffisantes comme référence** : ni réglages effectifs, ni raison d'arrêt, ni commit ; appels internes d'Open H3 IR non tracés.
9. **Provenance perdue en route** : `delegue` disparaît au passage au brief ; les statuts ne sont pas transmis aux skills.

### 3.4 Dette à retirer

`VID_REF2VA.json` et `injecterValeurs`/`cablerSortie` (appelés par les tests seulement) · `scenes.genre` · `dureeMontageSecondes` (recopie) · `plan_refs.retention` · applicateur `projet` mort · `page-agent.ts` · `sansReflexion` · paramètre `duree_plafond_secondes` · commentaires « une seule tâche à la fois » · `CLAUDE.md` sur l'anglicisation (fichiers et commentaires déjà traduits).

## 4. Ce qui est sain et qu'il faut garder

- La chaîne **sortie JSON → proposition → revue → application**, avec verrou de portée. C'est déjà le « mécanisme commun d'intégration » de C04.
- La provenance de l'entretien, **vérifiée par citation**.
- Les **instantanés** de ce qui a été soumis (`jobs`, `asset_generations`), l'historique des prompts.
- La **péremption calculée** à la lecture, sans cascade ni régénération.
- **Candidat puis adoption** pour les images ; essais numérotés pour la vidéo.
- Les **deux ordres** et le montage non destructif (P18 en grande partie satisfait).
- La file en base, les règles d'ordonnancement pures et testées, la reprise, l'annulation vérifiée.
- **Toutes les boucles sont bornées.** Aucun appel croisé incontrôlé.
- `lib/h3ir/` + `traduction-intent` + `retouche-prompt` : un adaptateur moteur déjà isolé. Client ComfyUI derrière une interface, avec stub.
- Le formulaire court, les accroches, les cartes de questions, la carte « changement de direction », les onglets sans verrou.
- Pas de cycle d'imports à l'exécution ; `lib` n'importe ni `app` ni `worker`.

## 5. Matrice de conformité

C = compatible · P = partiel · I = incompatible ou absent · NV = non vérifié.

| Référence | Preuve | St. | Conséquence | Action | Risque | Validation | Lot |
|---|---|---|---|---|---|---|---|
| P01-P03 co-création, vision non figée | carte « changement de direction », péremption | P | On peut changer d'avis, sans voir les conséquences avant | Impacts annoncés avant | moyen | test d'usage | 4 |
| P04 formulaire court | 4 choix, `lib/projects/design.ts` | C | — | Garder | — | — | — |
| P05 entretien maturation | `conversation-agent` | P | Vise la complétude d'une fiche | Séparer « peut créer » et « à préciser » | moyen | essai auteur | 8c |
| P06 suffisance | « Terminer l'entretien » | C | — | Garder | — | — | — |
| Scénario fourni préservé (05 §3) | D6 | I | Texte tronqué | Ne plus couper ; dire le dépassement | moyen | test sur texte long | 3 |
| P07 scénario cinéma | actions visibles exigées | P | Règles moteur mêlées au récit | Les injecter comme données | moyen | banc vidéo | 6, 8 |
| P08 information au spectateur (validé) | aucun champ ni règle | I | Révélations non pilotées | Banc sur le cas « révélation » | faible | banc | banc P08 |
| P09 fiches d'entités | brief + assets liés par nom | P | Divergence silencieuse | Identifiant posé par le code, reporté à chaque réécriture | moyen | rapport à blanc | 4 |
| P10-P11, R05 états | `etatEntree/Sortie` | P | Continuité reconstruite par chaque skill | Transmettre l'existant | faible | comparaison de fiches | 3 |
| P12, P14 identité / affiche | image du héros en source | C | — | Garder | — | — | — |
| P13 ressources réutilisables | personnages + lieux puis états | P | Cohérence portée par une clause texte | Rien maintenant | — | — | — |
| P15-P16 vision de réalisation (validé) | absente | I | Mise en scène décidée plan par plan | Banc sur plans liés, puis lot dédié si favorable | élevé | aveugle | banc P16 |
| P17 son | musique par le code ; voix sans chemin | P | Timbre non maîtrisé | Décision produit | — | écoute | arbitrage |
| P18, R08 montage prévu / effectif | `montage_entrees` | C | (D1) | Corriger D1 | faible | test stub | 1 |
| P19, R11 analyse à la demande | planche jamais automatique | C | — | Garder | — | — | — |
| P20 engagement éclairé | « N plans citent » seulement | P | Pas d'impact avant un changement | Impacts calculés | moyen | test | 4 |
| R01 fidélité distribuée | renvois qui dictent des gestes, troncatures | P | Vision altérée ou ignorée | D6-D8, contrôles en signalements | moyen | corpus | 3, 5 |
| R02-R03 convergence | 1 renvoi max, tout borné | C/P | Le renvoi modifie l'œuvre sans trace | Garder la 1ʳᵉ réponse, tracer | faible | test | 2, 5 |
| R04 création distribuée | inventaire, assets manquants | C | — | Garder | — | — | — |
| R06 indépendance artistique | identité dans `promptGeneration` | P | Changer de moteur perd des décisions | Remonter les traits en français | moyen | 5 assets relus | 8b |
| R07, O08 plan ≠ clip (validé) | une seule table `plans` | P | 10 s dans la dramaturgie ; continu = chaîne `suite` | Forme minimale, ou table de réalisation | **élevé** pour la forme complète | arbitrage A2 | 6 ou A' |
| R09 périmètres | `iteration-plan` réécrit le récit | P | Événement modifié sans arbitrage | Confirmation sur changement narratif | faible | test | 4 |
| R10 accessibilité | aucun skill à choisir | C | — | Garder | — | — | — |
| C01, C04 collaboration indirecte, intégration | orchestration + appliers | C | D5 | Relecture avant écriture | faible | test de concurrence | 1 |
| C02 anatomie de contrat | schémas par skill | P | Besoins en texte libre | Ne pas généraliser | — | — | — |
| C03 contexte riche | coupes silencieuses | P | Matière perdue | Priorités + coupes déclarées | moyen | instantanés d'entrées | 3 |
| C05, C07 autorité, validations | portée, cochage, « prêt » | P | Jugement traité comme structure | Deux classes de contrôle | moyen | corpus | 5 |
| C06 difficultés | contradictions arbitrées en silence par le compilateur [NOTE] | P | Défauts de rendu inexpliqués | Avertir avant compilation | faible | cas plantés | 7c |
| C08 provenance | perdue après le brief | P | Déductions traitées comme faits | Garder `delegue`, transmettre | faible | test | 3 |
| C09 cycle de vie | déductible des références et jobs | C | — | **Ne pas** créer d'automate | — | — | — |
| C10 sources identifiables | brief/asset, description/fiche | P | Vérités concurrentes | Règle de primauté | faible | — | 3, 4 |
| C11 prévu / produit | `jobs.*Utilisee` | C | — | Ajouter la durée mesurée | faible | — | 2 |
| C12 réexamen ciblé | péremption incomplète | P | Faux « à jour » | `fiche_base` comparée | moyen | 12 cas écrits à l'avance | 1, 4 |
| C13 variantes (validé) | images oui ; vidéo : sélection effacée ✔ | I | Une variante non choisie peut entrer au montage | Corriger | faible | test montage | 1 |
| O01-O02 autonomie à toute échelle | installateur, lots manuels | P | Ni « scène 3 » ni « termine le film » | Étape rendu optionnelle | moyen | test d'usage | 9 |
| O03 trois dimensions | absent | — | — | Ne pas modéliser | — | — | — |
| O04 objectifs, prérequis | `lib/h3ir/preparation.ts` | P | — | Étendre, pas de moteur de graphe | faible | tests purs | 9 |
| O05 ordonnancement matériel | voies parallèles ; upscale et création seuls | C | Cohabitation partielle, swaps non mesurés | Mesurer les chargements | faible | journal | 2 |
| O06, O12 déterminisme, bornes | règles pures | C | D9 | Interrompre au délai | faible | tests | 1 |
| O07 quatre niveaux | exécution isolée | P | Capacités dispersées | Un module | faible | instantanés | 6 |
| O09-O10 itération, reprise | demandes, essais | P | D2-D5, D9 | Intégration sûre | moyen | tests | 1 |
| 05 §4 conversation globale (validé C) | code mort | I | Aucune discussion du film après le clap | Point d'entrée dont la page fixe la portée | moyen | essai auteur | 10 |
| 05 §7 transparence | partielle | P | — | Garder, enrichir avec les impacts | faible | — | 4 |
| 06 §6 réflexion | coupée partout | — | Préférence de l'auteur contre mesures du dépôt | **Arbitrage A4** | — | banc | 2 |
| 06 évaluation croisée (validé C) | labo tracé | P | Lecteurs IA : défauts oui, goût non [NOTE] | Protocole adapté (doc 04) | — | — | 2 |

## 6. Ce que je conteste dans la R&D

1. **La prémisse « refonte des fondations = refonte du code ».** Les principes structurants sont majoritairement déjà là, au moins à moitié.
2. **Les modèles ne cohabitent pas** (synthèse, O05). C'est vrai en partie seulement : le code fait tourner LLM et ComfyUI ensemble, et seuls l'upscale et la création prennent la carte pour eux ✔. Dans le journal : 39 alternances image↔vidéo contre 617 enchaînements de même genre [NOTE]. Le coût d'un swap n'est mesuré nulle part.
3. **La limite de 10 s est « imposée dans le workflow »** (synthèse). Non : c'est une décision de l'application (`lib/clips/clip-checks.ts:64-67`).
4. **La conversation globale « correspond déjà à la conception »** (05 §1, §8). Pas après la conception.
5. **Les documents ignorent Open H3 IR**, qui écrit et décide la mise en scène de chaque plan. Chez Cadence, réalisation et fabrication sont aujourd'hui **dans le même appel**. Toute frontière R/F doit partir de là, et de l'ADR 0001 (gardé, 4/4 contre un LLM seul).
6. **P16** est un principe validé, pas en cause. Mais l'ADR 0001 montre qu'ajouter des consignes de mise en scène au compilateur peut nuire : c'était un paragraphe de style de réalisateur par genre, sur 4 plans indépendants et une seule seed. Ce n'était pas une vision globale. La forme est donc à prouver au banc avant de la construire.
7. **R07 en N-N** : aucun défaut observé ne vient de la confusion plan/clip. La relation N-N est disproportionnée. Le principe validé (séparer plan et clip) peut prendre une forme plus légère (02 §6).
8. **C03 « contexte riche »** sans ordre de priorité aggrave le premier défaut constaté : des sources contradictoires arbitrées en silence. Et la marge est faible (système de 6 000 à 11 000 jetons pour 44 000 partagés).
9. **C09** (cycle de vie) et **C12 « effectivement incompatible »** : le premier se déduit, le second n'est pas calculable sans inférence.
10. **P10/R04** : pas de composant « diégèse ». Les états qui existent ne sont même pas transmis à leurs consommateurs.
11. **06 §6 « commencer avec thinking activé »** (préférence de l'auteur) : le dépôt la contredit. La réflexion est coupée par défaut ✔ (`lib/llm/config.ts:75-80`), à la suite de délais dépassés. Sur 2 scènes, la version sans réflexion a été préférée de peu, en 30 s contre 217 s. À arbitrer : A4.
12. **Évaluation croisée** : les lecteurs IA n'ont prédit la préférence de l'auteur qu'1 fois sur 5 (ChatGPT) et 0 sur 5 (agent Claude) [NOTE]. Ils trouvent des défauts, ils ne jugent pas à sa place.
13. **P07 contre P10** : ne pas écrire costumes et lumière dans le scénario, tout en fournissant l'état complet, suppose que quelqu'un d'autre le porte. Aujourd'hui personne.
14. **Un précédent à respecter** : le découpage structuré imposé à l'écriture a perdu 3/3. Les contrats doivent contraindre l'enveloppe, **pas la prose créative**.

## 7. Inconnues

État réel de la prod et des sauvegardes · coût des swaps et de la cohabitation · comportement de ComfyUI après délai ou reprise · dérive éventuelle entre `schema.ts` et la base · ECLIPSE introuvable · qualité réelle des sorties (rien rejoué ici).
