# Preuves A — Données et connaissances

Périmètre : sources de vérité, intégration, autorité, provenance, maturité, portée, dépendances, péremption, variantes, états diégétiques, identités et prompts. Lecture seule, `main` à `71fde4e`.

Étiquettes : **[CODE]** lu dans le code ; **[HYPOTHÈSE]** déduction à confirmer. Aucun constat **[TESTÉ]** : ce volet n'a rien exécuté (ni application, ni base, ni GPU).

## 1. Où vit chaque connaissance

| Connaissance | Emplacements | Référence de fait |
|---|---|---|
| Cadre (durée, langue, style, musique) | `conceptions.contenu` (db/schema.ts:728-734) ; `briefs.contenu` (`dureeEpisodeSecondes`, `langueDialogues`, `style`, `musique`) ; `agentConversations.fiche` (:643) ; `projects.clauseStyle`, `projects.stylePromptImage` (:75-78) | Partagée [CODE] |
| Intention et vision de l'auteur | `agentConversations.messages` (:635), relus à 6000 caractères au plus (lib/agents/context.ts:225-246) ; `fiche` ; `briefs.contenu.arc/genreTon/moments` | `briefs` après application, messages en complément [CODE] |
| Scénario | `episodes.resume` (:91), `briefs.contenu.episodes[]`, `scenes.titre/fonction/ambiance/traitement` (:102-117), `plans.titre/description` (:160-162) | `plans.description` [CODE] |
| Personnages, lieux, objets | `briefs.contenu.personnages/lieux/elements` (lib/agents/brief-schema.json:131-416) ; `assets.description` + `assets.promptGeneration` (db/schema.ts:254-258) ; `agentConversations.fiche` | Deux référentiels, aucun lien stocké [CODE] |
| Identité visuelle | `assets.fichier` (image), `assets.description`, `assets.promptGeneration`, `briefs…tenue/nuancier/aspect` | L'image + la description [CODE] |
| Voix | `briefs.contenu.personnages[].voix` (brief-schema.json:169-172). Pas d'asset voix (lib/agents/appliers/asset.ts:38) | Texte du brief [CODE] |
| Répliques | lignes `NOM : « … »` dans `plans.description` (lib/clips/intent.ts:103-112) ; balises `<d>` dans `plan_prompt_sections` (db/schema.ts:232) ; copies dans `jobs.promptUtilise/descriptionUtilisee` | `plans.description`, puis la fiche [CODE] |
| États diégétiques | `scenes.traitement.etatEntree/etatSortie` (texte libre, :116) ; `tenue.evolution` (brief-schema.json:198) ; assets « états » par `deriveDeId` (:272, lib/assets/asset-state.ts:29-32) ; `scenes.ambiance` | Aucune représentation par entité et par moment [CODE] |
| Style | `briefs.contenu.style` → copies `projects` → instantané `asset_generations.clauseStyle` (:299) ; table `styles` (:655) | Brief [CODE] |
| Fiche technique H3 | `plan_prompt_sections`, `plan_refs`, `plan_prompt_versions` | Sections [CODE] |
| Montage | `montage_entrees` (:425-445) | Conforme à la règle des deux ordres [CODE] |

## 2. Duplications et risques de divergence

1. **Brief et assets sont deux vérités sur la même entité.** La description d'un asset est construite depuis le brief à sa création (lib/agents/registry.ts:51-100, 140-154), puis vit seule. Le rattachement retour se fait **par égalité de nom** : `construireCode(type, nom) === asset.code` (lib/agents/registry.ts:101-123), alors que le code est immuable (db/schema.ts:246-252). Renommer un personnage dans le brief coupe le lien sans signal. Modifier `tenue` dans le brief ne touche ni ne signale `assets.description`. [CODE]
2. **La voix off dépend de ce même rapprochement par nom** entre `briefs.personnages[].nom` et les codes d'assets (lib/agents/conversion.ts:495-499, lib/h3ir/brief-clip.ts:131-135). Un écart de nom transforme silencieusement une pensée en réplique dite à l'écran. [CODE] pour le mécanisme, [HYPOTHÈSE] pour l'effet visible.
3. **`projects.clauseStyle/notes/stylePromptImage`** : copies dénormalisées, un seul écrivain (`synchroniserClauseStyle`, lib/agents/brief-db.ts:13-21). Discipline respectée : aucune autre écriture trouvée. Risque faible. [CODE]
4. **Résumé d'épisode** : `episodes.resume` (modifiable, app/projects/actions.ts:79) et `briefs.contenu.episodes[].resume`, envoyés **tous deux** au scénariste (lib/agents/context.ts, entrées `episode` et `briefEpisode`, vers :354-357 ; appariement par titre ou rang, :297-301). Ils peuvent se contredire. [CODE]
5. **Fiche d'entretien** (`agentConversations.fiche`) : recopiée dans le brouillon tant que le brief n'est pas validé, puis figée (« A validated brief is never touched », lib/agents/sheet-db.ts:24-38). Après validation les deux divergent librement. [CODE]
6. **Titre** : `projects.nom` et `briefs.titre`. La correction manuelle synchronise (lib/agents/service-conversation.ts:258-260), le renommage du projet (app/projects/actions.ts:71-75) ne remonte pas au brief. [CODE]
7. **Durée de montage** : `plans.dureeMontageSecondes` recopiée de la durée de génération à chaque écriture (lib/agents/appliers/clip.ts:188-192 ; app/plans/actions.ts:157, 431). Colonne sans information propre, et confusion plan/clip. [CODE]

## 3. Ce que devient un brief après application

- Statuts `partiel` → `brouillon` → `valide`. L'application « * » **remplace tout le contenu** (lib/agents/appliers/brief.ts:59-77), `version + 1` sans aucun historique : le compteur ne permet pas de revenir. [CODE]
- Il reste **lu en direct** par : les entrées des skills (lib/agents/context.ts:38-73), la voix off et la langue (lib/h3ir/brief-clip.ts:131, lib/h3ir/dialogue-language.ts:8-11), la musique au moment d'écrire la fiche (lib/agents/appliers/sheet.ts:111-115), l'affiche. [CODE]
- Il n'est **pas** un document dérivé régénéré : modifier une section après le scénario ne marque rien (ni scènes, ni plans, ni assets, ni fiches). [CODE]
- Édition manuelle : validée par sous-schéma, section passée à `fourni`, langue et durée figées si conception (lib/agents/service-conversation.ts:231-262 ; lib/agents/brief.ts:14-20). [CODE]

## 4. Qui peut écraser quoi

### 4.1 Deux voies d'écriture

- **Voie à propositions** (bien construite) : `avant/apres`, verrou de portée vérifié à la construction et à l'application (lib/agents/scope.ts:33-72, proposal-db.ts:64-72, 214-217), refus, avertissements, application en une transaction (proposal-db.ts:206-228). [CODE]
- **Écritures directes** sans proposition ni trace : app/plans/actions.ts (:31-55, :152-161, :398, :426-437, :501), app/scenario/actions.ts (:75, :154), app/creation/actions.ts:59-62, app/assets/actions.ts (:45-187), app/assets/essai-actions.ts:193, app/affiches/actions.ts, app/montage/actions.ts, modifierChampBrief, adopterCandidat, creerJobRelance. Normal pour des gestes de l'auteur, mais l'« intégration commune » (C04) n'existe que pour les sorties d'agents. [CODE]

### 4.2 Les propositions ne vérifient pas que la base n'a pas changé (constat majeur)

`avant`, `ecrase` et le cochage par défaut sont calculés **à l'enregistrement** de la proposition (proposal-db.ts:42-99). À l'application, `appliquerProposition` relit les lignes stockées, contrôle cible, portée et `verifier` (proposal-db.ts:190-221), mais **aucun applicateur ne compare `avant` à l'état courant** : clip (appliers/clip.ts:142-168), asset (appliers/asset.ts:104-113), brief (appliers/brief.ts:48-54), scène et épisode (appliers/structure.ts:55-62, 126-136). Un champ modifié à la main entre la génération et l'application est écrasé, et `ecrase` peut être nul (calculé avant la retouche) : aucune confirmation demandée. Seul l'applicateur de fiche revérifie une cohérence structurelle (appliers/sheet.ts:93-98), pas le contenu remplacé. [CODE]

### 4.3 Écrasements délibérés

`confirmeEcrasement: true` posé par le code : « Itérer » (lib/clips/iteration-application.ts:52) et la fiche compilée (lib/tasks/requests-sheets.ts:201, 321). L'ancien prompt survit dans `plan_prompt_versions` ou dans l'essai. La **description** du plan peut aussi être remplacée (appliers/sheet.ts:163-166) ; elle n'est retrouvable que si un essai l'a portée (logique `descriptionSeraitPerdue`, lib/clips/intent.ts:92-96, qui n'est appelée que depuis les actions de page, pas depuis cette voie). [CODE]

### 4.4 Protections existantes à conserver

`conserverConsigneAuteur` (intent.ts:80-84), `raisonDescriptionIncomplete` (intent.ts:121-138), conflit explicite avant de remplacer un texte retouché à la main (app/plans/actions.ts:531-542, 601-607), « un scénario ne retire jamais un temps fort » (appliers/clip.ts:186-187), musique et style relevant du code (brief.ts:132-147), modifications de validés décochées par défaut (lib/agents/checking.ts:24-30). [CODE]

## 5. Provenance réellement exploitée

- L'entretien produit la provenance la plus solide du dépôt : `fourni` / `delegue` / `deduit`, prouvée par **citation vérifiée** dans un message utilisateur (lib/agents/sheet.ts:111-118, 301-408), plus `incertain` pour les détails vagues (:189-192). [CODE]
- Elle **s'appauvrit à la sortie** : le brief ne garde que `fourni`/`deduit`, la délégation est perdue (sheet.ts:640-647). [CODE]
- Elle **n'est pas transmise** aux skills : `extraitsBrief` n'envoie pas `briefs.statuts` (lib/agents/context.ts:44-73). Seuls les statuts de sous-objets (`tenue.statut`, `aspect.statut`, `elements[].statut`) voyagent dans le contenu (sheet.ts:491-512, registry.ts:125-130). [CODE]
- Usages restants : affichage, `ecrase` quand une section `fourni` d'un brief validé est remplacée (appliers/brief.ts:38-41), priorité du partiel sur le brouillon (brief.ts:174-187). [CODE]
- Hors brief : **aucune provenance** sur scènes, plans, assets, références. `plan_prompt_versions.source` et `briefs.source` sont des origines techniques. [CODE]
- `plan_refs.retention` : « no longer written » (db/schema.ts:229) mais `ajouterRef` l'écrit encore (app/plans/actions.ts:358-365) et le contexte d'itération la lit (context.ts:704). Commentaire périmé. [CODE]

## 6. Péremption et dépendances

### 6.1 Ce qui marque périmé

| Changement | Signal | Preuve |
|---|---|---|
| Fichier d'un asset référencé (adoption, import, retrait) | plan périmé | stale-clips.ts:56-67 (`fichierAt`) |
| Prompt (sections) ou durée | périmé | stale-clips.ts:82-91, lib/renders/renders.ts:51-60 |
| Texte du plan | « à régénérer » / « à refaire » | stale-intention.ts:45-57 |
| Rendu de référence du plan précédent (`suite`) | « raccord » | stale-clips.ts:93-99 |
| Seed | seulement pour refuser un upscale | stale-clips.ts:123-129 |

### 6.2 Ce qui ne marque **rien** [CODE, par absence dans les comparaisons ci-dessus]

- `assets.description` (entre pourtant dans la compilation Open H3 IR, lib/h3ir/brief.ts:186-196) ;
- `assets.promptGeneration` (attendu : seule l'image compte) ;
- `scenes.ambiance` (entre dans l'intention compilée, brief.ts:200-202) et `scenes.fonction`, `traitement` ;
- brief : toute section, y compris `musique`, `voix`, `langueDialogues`, personnages, lieux ;
- style ou clause du projet (ni plans, ni **assets** déjà dessinés) ;
- `plans.creativite` (temps fort), assumé par ADR (prise en compte à la prochaine fiche) mais non signalé ;
- `plans.liaison` (suite ↔ coupe) sur un rendu existant : passer de `coupe` à `suite` n'alerte pas, le test exige `raccordJobId != null` (stale-clips.ts:94) ;
- image d'un asset **parent** : les assets dérivés (« états ») ne sont pas signalés ; `getPlansPerimes` ne suit que les références directes ;
- montage : un export existant n'est pas signalé dépassé [HYPOTHÈSE, non vérifié dans montage-task].

Le mécanisme est **calculé à la lecture**, sans graphe ni cascade, et ne régénère rien seul : c'est déjà l'esprit de C12. Sa limite est la couverture (on compare la fiche et les fichiers, pas les entrées de la fiche).

### 6.3 Changement pendant une tâche (O10)

- **Vidéo : bien traité.** `startedAt` posé avant lecture (worker/index.ts:172-179), instantané de `promptUtilise`, `dureeUtilisee`, `seedUtilisee`, `descriptionUtilisee` (:235-249), comparaison ensuite. Un upscale revérifie que la fiche n'a pas changé depuis l'aperçu (:201-208). [CODE]
- **Fiche compilée : faux « à jour ».** Pour une compilation normale, `apres.description` est absente et `ficheDescription` reçoit le texte **courant à l'application**, pas le texte compilé (lib/agents/appliers/sheet.ts:163-168). Si l'auteur modifie le texte pendant la compilation (87 s en moyenne selon BACKLOG.md), la fiche est déclarée issue d'un texte qu'elle n'a jamais lu. Le rendu suivant enregistre aussi le nouveau texte : plus aucun signal. [CODE], non reproduit.
- **Images en lot : écrasement possible.** `adoptionAuto` (worker/images.ts:196-200) appelle `adopterCandidat` qui remplace `assets.fichier` **et** `assets.promptGeneration` sans vérifier qu'ils sont inchangés depuis la demande (lib/assets/generation-adoption.ts:15-40). Un fichier importé ou un prompt retouché pendant l'attente est perdu. [CODE], non reproduit.
- **Propositions LLM** : voir 4.2.

## 7. Sélection, variantes, maturité

### 7.1 Ce qui existe déjà

- **Images** : `asset_generations` = vraies variantes locales, sources instantanées, adoption explicite, marque `adopteAt` (db/schema.ts:286-329, 331-349). Conforme à C13. [CODE]
- **Vidéos** : `jobs` = essais numérotés avec consigne, filiation (`depuisNumeroRendu`), instantanés, « Repartir de là » (app/plans/actions.ts:572-612). [CODE]
- **Prompt** : `plan_prompt_versions`. [CODE]
- **Montage** : choix d'un rendu par entrée, duplication sans copie de fichier. [CODE]
- Rien pour brief, scénario, scène, description d'asset (hors `avant` des propositions). [CODE]

### 7.2 Écarts

1. **Lancer une variante oublie la sélection.** `creerJobRelance` remet `renduRetenuId` et `pretUpscaleAt` à null (lib/renders/job-retry.ts:71-77). Le rendu par défaut du montage devient alors le plus récent (lib/montage/queries-montage.ts:71) : une nouvelle variante **remplace d'elle-même** l'ancienne référence dès qu'elle réussit. Contraire à C13 et O09 (« retenir est une décision distincte »). L'ancien fichier reste disponible. [CODE] Peut être voulu (décision du 2026-10-12) : à arbitrer.
2. **Le montage peut garder l'aperçu après l'upscale.** La passe de nuit relance en final avec `garderPret` (app/plans/actions.ts:224), donc `renduRetenuId` reste celui de l'**aperçu** ; le worker ne le réaffecte jamais ; le défaut du montage préfère ce rendu retenu (queries-montage.ts:71, montage.ts:81-83). L'export prendrait l'aperçu au lieu du final, sauf choix manuel. [HYPOTHÈSE de défaut, chaîne lue dans le code ; à vérifier en vrai en priorité].
3. **Import manuel d'un asset** : écrase le fichier de même nom, sans essai conservé (app/assets/actions.ts:91-106). L'image adoptée reste retrouvable via `generations/`, pas un import. [CODE] Cohérent avec F01, contraire à « variante comparable ».
4. **Maturité** : quatre mécanismes différents et suffisants localement (`assets.valide` + fichier ; `plans.statut` + `pretUpscaleAt` + `renduRetenuId` ; `briefs.statut` ; `propositions.statut`). L'« engagement » de C09 est déjà **déductible** : références (`plan_refs`) + jobs terminés (`nbPlansRendusCitant`, stale-clips.ts:110-118). [CODE]
5. `plans.statut` mêle état de fabrication et maturité de la ressource (projection du dernier job, db/schema.ts:351-353) : une variante en échec affiche le plan « échoué » alors qu'une version retenue reste utilisable (O10). [CODE]

## 8. Suppressions et intégrité

- Projet : cascade complète + traces + fichiers (lib/projects/project-deletion.ts:95-109). [CODE]
- Plan : cascade base (sections, refs, jobs, entrées de montage), **fichiers de rendu laissés sur disque** (app/plans/actions.ts:479 ; appliers/clip.ts:26, 172-178). Le geste manuel bloque si références sans `force` ; la voie proposition ne bloque pas sur les références (appliers/clip.ts:142-147) : règles différentes. [CODE]
- Asset : bloqué si cité (app/assets/actions.ts:110-123) ; lignes `asset_generations` en cascade, fichiers `generations/<id>/` non supprimés. [CODE]
- `assets.deriveDeId` sans clé étrangère (db/schema.ts:272) ; `plan_refs` sans unicité (plan, type, slot) (:220-230) ; `plan_prompt_sections` sans unicité (plan, section), le lecteur concatène les doublons (appliers/sheet.ts:51-52). [CODE]
- Écritures multiples hors transaction : `figerEtLancer` (app/plans/actions.ts:152-169), `enregistrerPrompt` (:494-503), `supprimerEssai` (:640-644), adoption (generation-adoption.ts:33-43). Risque faible en mono-utilisateur, réel avec un worker concurrent. [CODE]

## 9. Matrice de conformité

| Réf. | Preuve | Statut | Conséquence | Action proposée | Risque | Validation |
|---|---|---|---|---|---|---|
| P03 vision sans figer | §3, §6.2 | partiel | Changer d'avis est possible, les conséquences ne sont pas montrées | Étendre la péremption aux entrées de fiche | moyen | tests purs par type de changement |
| P08 information spectateur | aucun champ ; seulement en prose (`plans.description`) | non vérifié | Dépend du skill | Ne pas créer de structure ; vérifier sur corpus « récit à révélation » | faible | banc |
| P09 fiches d'entités | brief + assets, liés par nom (§2.1) | partiel | Divergence silencieuse | Lien explicite stocké asset ↔ entrée de brief | moyen (migration de données) | rapprochement à sec sur les projets existants, rapport des orphelins |
| P10 / R05 états | `etatEntree/Sortie` libres, états = assets dérivés | partiel | La réalisation ne reçoit pas l'état d'une entité au moment voulu | Expérimenter avant de stocker : état dérivé par scène, joint au contexte | haut si structuré d'emblée | banc avec/sans, lié au refus du découpage du 2026-11-16 |
| P11 pas de simulation | rien de tel | compatible | — | Conserver | — | — |
| P12 identité / récit | une image adoptée n'écrit rien au brief | compatible | — | Conserver | — | — |
| C01 collaboration indirecte | context.ts assemble, services distribuent | compatible | — | Conserver | — | — |
| C02 contrats | schémas de sortie par skill, `contexte utilisé` | partiel | Pas de canal commun « besoin / hypothèse » | Hors de ce volet | — | — |
| C03 contexte riche | extraits, plafonds 400/450/6000 caractères (context.ts:225, 252, 767) | partiel | Coupes silencieuses possibles | Mesurer avant de changer | faible | trace des coupes |
| C04 production / intégration | propositions + applicateurs | compatible (voie agents) | Meilleur actif à préserver | Ajouter la garde `avant` | faible | test : modif concurrente refusée |
| C05 autorité | portée, décochage, verrous du cadre | partiel | §4.2 | Idem + garde sur adoption auto | faible | tests |
| C07 validations | structurelle (contrôles), auteur (cochage, valide, prêt) | compatible | — | Conserver | — | — |
| C08 dimensions | provenance brief seule, perdue en route | partiel | Déductions traitées comme faits | Transmettre `statuts` au contexte, garder `delegue` | faible | banc d'une scène, avec/sans |
| C09 cycle de vie | §7.2.4 | compatible par déduction | — | **Ne pas** implémenter d'automate | — | — |
| C10 références / dérivés | §2 | partiel | Vérités concurrentes | Règle écrite de primauté (asset > brief après création) | faible | — |
| C11 prévu / produit | `jobs.*Utilisee`, montage | compatible | — | Conserver | — | — |
| C12 réexamen ciblé | péremption calculée, jamais de cascade | partiel | Couverture incomplète | Empreinte des entrées à la compilation | faible à moyen | tests + comptage de faux positifs |
| C13 variantes | §7 | partiel | Auto-remplacement de la sélection vidéo | Arbitrage auteur ; séparer « essai en cours » et « retenu » | moyen | scénario manuel + test montage |
| R04 création distribuée | inventaire, assets manquants, `elements` | compatible | Consolidation par nom fragile | Voir P09 | — | — |
| O10 reprise / intégration tardive | §6.3 | partiel | Deux pertes silencieuses probables | Instantané d'entrée sur fiche et image | faible | tests de concurrence |
| 05 §6 conséquences montrées | `nbPlansRendusCitant` sur la page asset seulement | partiel | Rien pour brief, style, scène | « N plans citent / rendus » avant changement | faible | revue auteur |

## 10. Conserver / adapter / scinder / remplacer / retirer

**Conserver** : la chaîne proposition → aperçu → application transactionnelle avec portée ; la vérification par citation de l'entretien ; les instantanés de `jobs` et `asset_generations` ; la péremption calculée ; les deux ordres ; `plan_prompt_versions` ; les gardes de texte auteur.

**Adapter** : applicateurs (comparer `avant` à l'état courant) ; fiche compilée (mémoriser le texte et les références réellement compilés) ; adoption automatique (n'adopter que si l'asset n'a pas bougé) ; péremption (description d'asset, ambiance, liaison, musique, voix) ; provenance transmise au contexte.

**Scinder** : `plans.statut` (état de tâche) et état de la version retenue ; à terme, `plans` porte à la fois intention de réalisation et réglages de clip (`seed`, `fps`, `megapixels`, durée de génération) : à traiter avec le volet plan/clip, pas ici.

**Remplacer** : le rapprochement par nom brief ↔ asset ↔ voix par un lien stocké.

**Retirer (dette)** : `scenes.genre` (db/schema.ts:110-112), `jobs.megapixels` recopié d'une constante (à vérifier), `dureeMontageSecondes` (recopie), `plan_refs.retention`, applicateur `projet` mort (appliers/structure.ts:13-31), `numerosSource`.

## 11. Contestations de la R&D

1. **Pas de base de connaissances générique.** C08/C09 invitent à un modèle « connaissance » avec sept dimensions. Les besoins constatés se règlent par quelques colonnes et comparaisons ciblées ; un magasin générique doublerait les vérités qu'on veut réduire.
2. **C09 inutile tel quel** : « engagée » se déduit des références et des jobs ; « proposée / retenue / remplacée » existe déjà par type d'objet.
3. **C10 « une seule référence » reste muet sur le cas réel** : après création des assets, le brief doit-il rester modifiable comme source, ou devenir l'archive de l'intention ? C'est le vrai arbitrage, à poser à l'auteur. Recommandation : l'asset fait foi pour l'apparence, le brief pour le récit et la voix.
4. **États diégétiques (P10/R05)** : besoin plausible, non démontré dans le code ni par une mesure. Un stockage structuré du scénario a déjà perdu à l'aveugle (découpage, 2026-11-16) : toute dérivation doit rester à côté de la prose, et passer par un banc.
5. **« Une variante n'écrase jamais la référence active » (C13)** contredit une décision d'ergonomie existante (un nouvel essai remet le plan en itération). À arbitrer, pas à corriger d'office.
6. **C12 « effectivement incompatible »** n'est pas calculable sans inférence ; deux niveaux (à jour / à réexaminer) suffisent.
7. **Provenance complète partout (C08)** : coût élevé pour un mono-utilisateur. La limiter à ce qui change un comportement : `fourni` / `delegue` / `deduit` sur les entités et l'histoire.
