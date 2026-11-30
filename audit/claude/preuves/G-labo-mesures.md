# G — Laboratoire, expériences, mesures et référence

Fork d'audit, 2026-11-29, lecture seule. Aucun appel GPU ou LLM, aucun changement de branche, aucune écriture en base.

**Étiquettes** : [CODE] lu dans le dépôt · [MESURÉ] chiffre recalculé ou fichier de vote présent sur ce PC · [NOTE] rapporté par une note mémoire, un ADR ou un bilan, non revérifié · [HYPOTHÈSE] proposition ou interprétation.

## 0. Alertes à traiter en premier

1. **Risque de fuite** [MESURÉ] : sur `main`, `labo/` est non suivi **et non ignoré** (`git check-ignore` négatif ; 169 fichiers, dont `datasets/`, `runs/`, `pages/` contenant les textes de projets). Le `.gitignore` qui les protège n'existe que sur `labo-qualite`. Le dépôt est public (`labo/README.md` de la branche, [NOTE]). Un `git add -A` sur `main` les publierait.
2. **Traces fragiles** [MESURÉ] : `essais/` est exclu par `.git/info/exclude` (0 fichier suivi), `data/` et `labo/runs/` sont ignorés ou non suivis. Les vidéos, clés d'aveugle et jeux figés **n'existent que sur ce PC**.
3. **Base indisponible** [MESURÉ] : Docker n'est pas démarré. Aucune requête faite ; elles sont prêtes en §6. L'existence actuelle des projets 233/258/259/261/264/269 en base n'est **pas vérifiée**.
4. `chantier-prises-planche` n'est sur aucune branche distante [MESURÉ] (`git branch -r --contains` vide). `scenario/control.md` n'a pas été ouvert.

## 1. Inventaire des expériences

| Expérience | Traces | Vérifiable ? | Résultat | Force |
|---|---|---|---|---|
| **Open H3 IR vs LLM seul, avec/sans style** (2026-11-24) | ADR 0001 ; `essais/open-h3-ir/` : `aveugle.json` (clé des 8 paires), 28 mp4, `fiches.log`, `rendus.log` | Clé et vidéos oui ; **votes non trouvés sur disque** | Open H3 IR 4/4 ; sans style 4/4 [NOTE] | Moyenne : 4 plans, 1 seed, 1 modèle, 1 juge |
| **Caméra / créativité T13** (2026-11-17) | `essais/mouvement/camera*.json`, vidéos | Clé oui, votes non trouvés | balanced sans style en tête [NOTE] | Faible : 1 plan, 4 rendus |
| **Découpage en champs** (2026-11-16) | `essais/decoupage/` : 25 mp4, entrées, sorties | Sorties oui ; votes [NOTE] | La prose gagne 3/3 en vidéo ; découpage plus lisible à la lecture | Moyenne-faible : 3 scènes |
| **Densité de matière** | `essais/densite/` : 18 mp4, `mesures.json`, `page/scene1.json` | Vidéos et textes oui ; notes dans la base d'un artefact | « calibré » 1er ; Claude vs calibré égalité ; texture ajoutée rejetée [NOTE] | Faible : 1 scène, 1 seed |
| **Banc plan-h3** (2026-10-20) | `essais/banc-plan-h3/` **introuvable** | **Non** | Skill complet aide Swift (+1,67), dessert Claude (−1,33) [NOTE] | Obsolète : `plan-h3` retiré (ADR 0001) |
| **Audit 21 fiches** (2026-11-24) | `essais/audit-fiches-2026-11-24/README.md` | Rapport seul (lecture faite en base) | Actions 21/21, répliques 4/4 ; défauts surtout venus d'entrées contradictoires [NOTE] | Moyenne, un seul lecteur non aveugle |
| **Colonne vertébrale** (2026-11-24/25) | `essais/colonne/` (99 fichiers, **0 mp4**) ; votes dans des artefacts | Code et entrées oui ; votes [NOTE] | Colonne gagne 3/4 textes ; vidéo scène 2 **invalide** (scènes non alignées, reconnu) ; vidéo scène 1 favorable, auteur « insatisfait des deux » | Faible |
| **Shot parfait + planche** (2026-11-25) | `essais/colonne/*storyboard*.ts` | Partiel | Planche entière en référence > cases séparées ; 6/8/20 pas ≈ 166/186/334 s [NOTE] | Faible, mais effet jugé net |
| **Boucle storyboard** (2026-11-26) | branche `chantier-prises-planche`, `bench/storyboard/` (175 fichiers, **0 image suivie**) | Bilan, scores et commits oui ; planches non | Échec : intérêt 2/5 partout ; texte Claude 6-8 moments retrouvés sur 9 contre 1-4 [NOTE, `runs/bilan.md`] | Lecteurs IA uniquement |
| **Cartographie projet 259** (2026-11-17) | `essais/cartographie-259/problemes.md`, 11 mp4 | Oui (texte avec n° de traces) | Liste de défauts de bout en bout | Bonne comme observation de cas |
| **Labo qualité, campagnes 01 à 05** (2026-11-27) | `labo-qualite` (60 fichiers suivis) + `labo/runs/` local : appels bruts, `key.json`, `votes.json`, `verdict.md` | **Oui, la mieux tracée** | Voir §2 | Bonne méthode, petit échantillon (9 scènes, 3 films, 1 auteur) |
| **Blockout 3D** | supprimé | Non | Aide le cadrage, pas la causalité ; 10-25 % des corrections concernées [NOTE] | Faible |
| **Journal worker** | `data/journal-worker.jsonl` (309 039 lignes, 27 jours) | Oui | §3 | Bonne pour les durées, pas pour les swaps |

Tickets `.scratch/` : `conception-ux`, `prises-planche` (plans, pas des mesures).

## 2. Leçons à reprendre, par force de preuve

**Preuves assez solides (traces présentes)**

- **Les contrôles de production déclenchent des relances majoritairement injustifiées et modifient l'œuvre.** 70 premières réponses, 38 renvois, 29 sans aucune alerte juste ; 19/23 renvois « gestes répétés » ajoutent un geste dicté par le message ; 8/38 suppriment des plans ; les renvois pèsent 38/102 appels [MESURÉ fichiers `labo/audits/` ; le jugement des alertes est celui d'un seul lecteur, Claude]. Le code est **toujours sur `main`** : `lib/agents/stillness.ts:182` (message dictant les gestes), `lib/llm/execute.ts:62` (« ne respecte pas le schéma ») [CODE]. Conflit direct avec les principes 11 de la synthèse et R03.
- **La réflexion n'a pas gagné sur `scenario-scene`** : auteur préfère sans, de peu, 2 scènes ; 22-30 s contre 125-217 s [MESURÉ `duels/votes.json`, NOTE 10]. Contredit en partie R&D 06 §6 (« commencer avec thinking activé ») : la référence de départ doit rester **sans**, la réflexion étant la variante. n=2.
- **Durées** : 5 cibles sur 9 inatteignables avec le découpage produit (plafond 10 s), le code ajoute 27 s sans texte ; plans `suite` rendus 0,8 s plus courts que demandé (18 plans) contre +0,17 s en `coupe` (14) [MESURÉ, `labo/reports` sur `labo-qualite`]. Frontière réalisation/fabrication (R07) concernée.
- **Lecteurs IA** : citations exactes, défauts recoupés, mais accord avec les préférences de l'auteur de 1/5 (ChatGPT) et 0/5 (agent Claude) [NOTE 10]. Ils détectent des défauts, ils ne prédisent pas le goût. À intégrer à l'« évaluation croisée » validée.

**Preuves moyennes ou faibles (à revérifier avant d'en faire une règle d'architecture)**

- **Un format structuré imposé à l'écriture l'appauvrit** (découpage en champs : 3/3 contre ; skill repensé battu ; schéma de sortie qui réinjecte d'anciennes règles) [NOTE]. Avertissement direct pour les contrats C02 : contraindre l'enveloppe, pas la prose créative.
- **Open H3 IR bat un LLM seul** (4/4) [NOTE, ADR 0001] mais une variante Claude écrivant la fiche à la main a fait égalité [NOTE]. L'adaptateur actuel est à conserver, sans conclure qu'il est irremplaçable.
- **La matière vient avant le modèle vidéo** : intentions par prise et liens de cause à effet écrits ⇒ rendu nettement meilleur ; trop dense ⇒ défauts de continuité ; ajout de texture ⇒ poses [NOTE].
- **Les entrées contradictoires** (ambiance / image de référence / description) sont la principale cause d'écarts des fiches [NOTE]. « Contexte riche » (C03) sans règle de priorité entre sources aggraverait le problème [HYPOTHÈSE].
- **Provenance déjà défaillante en pratique** : entretien du 259, inventions marquées `fourni`, invisibles pour l'utilisateur (E4, E5) [NOTE avec n° de trace 1758]. Appui concret pour C08.

## 3. Mesures disponibles

**Journal worker** [MESURÉ, recalculé ; 2026-10-16 → 11-26, 27 jours, machine de dev, plusieurs versions de code et modèles mélangés]

| Genre | n | p25 | médiane | p75 | p90 | cumul |
|---|---|---|---|---|---|---|
| LLM (tous skills confondus) | 1214 | 8 s | 17 s | 47 s | 89 s | 14,4 h |
| Image | 332 | 32 s | 39 s | 58 s | 85 s | 4,8 h |
| Vidéo | 381 | 131 s | 181 s | 211 s | 266 s | 20,5 h |
| Vidéo « non fait » | 17 | | 3 s | | | 0,1 h |

Changements de genre entre tâches consécutives : llm→image 116, image→llm 104, llm→vidéo 102, vidéo→llm 113, image↔vidéo 21.

**Le coût d'un swap n'est pas mesuré** : `liberation_duree` (61 cas, médiane 43 ms, max 3,2 s) chronomètre la demande de déchargement, pas le rechargement, qui est noyé dans la durée de la tâche suivante. L'argument « les swaps coûtent cher » (R&D 04) est plausible mais **non chiffré**. Instrumentation à ajouter avant d'optimiser l'ordonnancement : temps de chargement par modèle côté llama-swap et ComfyUI.

Autres : `data/mesures-calcul.jsonl` n'a que 7 rendus RunPod (L40S, non représentatifs de la carte locale ; chargement de l'encodeur ≈ 21 s sur l'un d'eux). Pic VRAM du labo **faux** (ne voit pas le modèle) [NOTE]. Machine LLM + ComfyUI distante, même 5070 Ti partagée [NOTE]. Open H3 IR : 92 % des fiches en un essai, 87 s en moyenne sur 81 [NOTE, BACKLOG] ; 60-90 s → 20-26 s après réglage mmproj [NOTE] (le chiffre du BACKLOG est donc probablement périmé).

**Instrumentation existante** [CODE] : table `agent_traces` (skill, modèle, statut, durée, jetons, renvois, réflexion), `jobs` et `asset_generations` (horodatages, consigne, numéro de rendu), `JOURNAL_WORKER=1`. **Manques** : première réponse et alertes non conservées après un renvoi réussi ; aucun temps de chargement ; aucun lien « décision de l'auteur → résultat retenu » autre que `plans.rendu_retenu_id` et `asset_generations.adopte_at`.

## 4. État du corpus proposé (R&D 06 §4)

| Cas | Matière trouvée | État |
|---|---|---|
| Conte sans dialogue (fille et dragon) | Exemple conceptuel seulement | **N'existe pas** : à créer |
| Duel chorégraphié « ECLIPSE » | Aucune trace (dépôt, historique, mémoire ; le mot n'apparaît que dans un texte de scénario des Yeux de Rubis) | **Non trouvé** : à demander à l'auteur |
| Les Yeux de Rubis | dossier local hors dépôt (`Projets/Les Yeux de Rubis`) : bible, 3 parties de scénario, S01, fiche de plan, registre d'assets, ~17 images, 5 voix, 19 mp4 ; 550 Mo [MESURÉ, listing seul] | **Disponible hors dépôt**, configurations de rendu d'origine probablement non reproductibles [HYPOTHÈSE] |
| Drame dialogué / révélation | Projet 269 « Irina » (`essais/colonne/entree-irina.json`, `colonne-irina.json`) | Entrées sur disque ; base à vérifier |
| Action / combat | Projets 233/258 « Tifa Fight » ; 259 (danse, transformation) | Disponible ; Tifa est un personnage d'une licence existante : usage interne seulement, à éviter comme référence publiée [HYPOTHÈSE] |
| Meilleur film actuel | Projet 264 « L'île des couleurs » (plans 1-5 sans retouche [NOTE BACKLOG]) ; scènes dans le jeu figé `duration-259-261-264` | **Ancre de non-régression** |
| Pitch minimal | À écrire (une phrase) | Gratuit |

## 5. Référence et protocole proposés [HYPOTHÈSE, à valider]

### 5.1 Geler la référence avant toute modification

1. Commit `71fde4e` étiqueté (tag) ; noter modèle, quantification, réglages llama-swap, versions des workflows ComfyUI et d'Open H3 IR.
2. `pg_dump` de la base de dev et copie de `data/` utile : sert aussi de retour arrière pour les migrations. Rappel : un push sur `main` redémarre la prod (Watchtower, BACKLOG).
3. Fusionner ou au moins protéger `labo/` (`.gitignore` sur `main`) ; sauvegarder `essais/` hors dépôt.
4. Exporter les chiffres du §6 et les stocker avec la date.

### 5.2 Corpus réaliste (4 + 1)

- **A. 264** (sans dialogue, non-régression) · **B. Irina/269** (dialogue + révélation) · **C. un combat ou une transformation** (259) · **D. un pitch d'une phrase** (entretien, initiative).
- **E. Réserve, jamais utilisée pendant la mise au point** : une partie non travaillée des Yeux de Rubis (scénario fourni, fidélité, multi-lieux).
- Le conte au dragon remplace D si l'auteur le souhaite. Pas de sept films : **un film complet** seulement au passage final.
- Jeux d'entrée figés exportés une fois (mécanisme `labo/src/export.ts` existant).

### 5.3 Métriques

| Niveau | Mesure automatique | Jugement |
|---|---|---|
| Contrats / intégration | tests unitaires ; aucune référence perdue ou écrasée ; reproductibilité du prompt assemblé à entrée égale ; **instantanés comparés avant/après** (fiches, entrées de rendu) | aucun |
| Agents | appels par objectif, jetons, durée, renvois, invalides, troncatures | défauts cités (lecteur IA), vérifiés par code |
| Connaissances | éléments inventés marqués « fournis » ; contradictions détectées sur un jeu de contradictions plantées ; ressources signalées « à réexaminer » contre attendu | lecture ciblée |
| Rendu | durée réelle vs demandée ; rendus et itérations par plan retenu | duel vidéo |
| Parcours | temps jusqu'au premier plan retenu ; temps GPU cumulé par film ; nombre de gestes et d'attentes | une question à l'auteur |
| Ordonnancement | changements de modèle par film ; temps de chargement (à instrumenter) | aucun |

Pas de score global.

**Pour toute étape de migration « à comportement constant »** : le critère est l'égalité des entrées envoyées aux moteurs (prompt, références, seed, paramètres) avant/après. C'est gratuit, objectif, sans GPU ni lecture. C'est la principale protection à mettre en place.

### 5.4 Évaluation croisée praticable

1. **Les faits d'abord** : code, puis lecteurs IA (défauts avec citation exacte) ; l'auteur n'est sollicité que s'il reste un doute qui change la décision.
2. **Aucun duel de textes** demandé à l'auteur (refusé comme trop pénible) ; il juge des **vidéos**, à l'aveugle, gauche/droite tirés au sort.
3. Une séance = **une décision**, une question (« laquelle gardes-tu et pourquoi »), boutons « égalité / aucune / je passe », commentaire libre.
4. Votes et clés **enregistrés sur disque** (comme `labo/runs/*/duels/`), pas seulement dans un artefact ou la conversation.
5. ChatGPT et Claude reçoivent un fichier anonyme et, pour la vidéo, des images extraites ; ils le déclarent : ils n'ont pas « vu » le mouvement. Leur accord ne vaut pas preuve.
6. Modèle local évaluateur : facultatif, jamais juge de sa propre production.

### 5.5 Budgets et arrêt

Ordres de grandeur dérivés des médianes du §3 (pas des mesures de coût de banc) :

- Duel vidéo minimal (4 plans × 2 variantes) : 8 × ~3 min ≈ **25 min de GPU**, hors images et fiches ; avec 3 seeds ≈ 75 min.
- Comparaison texte de 9 scènes × 3 répétitions : médiane `scenario-scene` à lire en base (labo : 17-36 s sans réflexion).
- Chaque essai écrit avant lancement : question, variable unique, règle de décision, plafond (appels, minutes GPU), et **accord de l'auteur** pour le GPU.
- Arrêt : règle atteinte ; plafond épuisé ; ou deux tours sans écart détectable → garder l'existant. Pas de seuil chiffré de qualité tant que la variabilité à entrée égale (3 seeds, aucune température fixée côté LLM) n'a pas été mesurée : **c'est la première mesure à faire**.
- Critère de non-régression pour la migration : aucune perte de données ni de rendu ; entrées moteurs identiques là où le comportement ne doit pas changer.

## 6. Requêtes prêtes (lecture seule, base démarrée par l'auteur)

À lancer dans une transaction `BEGIN READ ONLY; … COMMIT;`.

```sql
-- Agents : volume, durée, jetons, renvois, échecs
select skill, modele, count(*) n,
  count(*) filter (where statut='invalide') invalides,
  count(*) filter (where statut='echoue') echecs,
  count(*) filter (where statut='interrompu') interrompus,
  count(*) filter (where renvois>0) avec_renvoi,
  percentile_cont(0.5) within group (order by duree_ms) duree_med_ms,
  percentile_cont(0.9) within group (order by duree_ms) duree_p90_ms,
  percentile_cont(0.5) within group (order by tokens_entree) entree_med,
  percentile_cont(0.5) within group (order by tokens_sortie) sortie_med
from agent_traces group by 1,2 order by 1,2;

-- Rendus vidéo par résolution
select megapixels, activer_upscale, statut::text, count(*) n,
  percentile_cont(0.5) within group (order by extract(epoch from finished_at-started_at)) s_med,
  count(*) filter (where erreur='Annulée') annules
from jobs group by 1,2,3 order by 1,2,3;

-- Itérations par plan, et plans avec un rendu retenu
select p.project_id, count(distinct p.id) plans, count(j.id) rendus,
  count(distinct p.id) filter (where p.rendu_retenu_id is not null) plans_retenus,
  count(j.id) filter (where j.consigne is not null) rendus_sur_consigne
from plans p left join jobs j on j.plan_id=p.id group by 1 order by 1;

-- Images : essais par asset, adoptions
select a.project_id, count(distinct a.id) assets, count(g.id) generations,
  count(*) filter (where g.adopte_at is not null) adoptees,
  count(*) filter (where g.statut='echoue') echecs
from assets a left join asset_generations g on g.asset_id=a.id group by 1 order by 1;

-- Préparation d'un film : temps LLM cumulé par projet
select project_id, count(*) appels, sum(duree_ms)/60000.0 minutes, sum(renvois) renvois
from agent_traces where project_id is not null group by 1 order by 1;

-- Existence du corpus
select p.id, p.nom, count(distinct pl.id) plans, count(distinct j.id) rendus
from projects p left join plans pl on pl.project_id=p.id left join jobs j on j.plan_id=pl.id
group by 1,2 order by 1;
```

## 7. Limites de ce fork

Votes stockés dans des artefacts claude.ai non relus. Aucune vidéo visionnée. Base non interrogée. Résultats [NOTE] non rejoués. Le dossier des Yeux de Rubis n'a été que listé.
