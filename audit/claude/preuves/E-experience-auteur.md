# Preuves E — Expérience auteur et parcours

Audit en lecture seule, `main` @ `71fde4e`. Aucun navigateur, aucun GPU, aucun test d'interface.
Étiquettes : **[CODE]** lu dans le code (dont recherches de références) · **[TESTÉ]** exécuté et observé · **[HYPOTHÈSE]** déduction non vérifiée.
Ce rapport ne contient aucun **[TESTÉ]** : tout ce qui touche à l'usage réel reste à vérifier à l'écran.

## 1. En une phrase

L'atelier est solide **en aval** (asset, plan, essais, montage : itération réelle, rien n'écrase sans trace) et **en couloir à sens unique en amont** : passé le clap, il n'existe plus aucun moyen de *discuter* du film, de réécrire une scène par consigne, ni de voir les conséquences d'un changement avant de le faire.

## 2. Parcours réel

| # | Étape | Route / mécanisme | Point d'arrêt ou blocage | Preuve |
|---|---|---|---|---|
| 1 | Formulaire | `/nouveau` → `creerProjetConcu` (projet « Sans titre », conception, style, conversation, accroche) | Tout ou rien | [CODE] `app/nouveau/actions.ts:60-87` |
| 2 | Entretien | `/p/{id}/demarrage` : notes (`notes-entretien`) puis tour (`conversation-agent`) | Sortie par « Terminer l'entretien » ou fiche complète ; le clap reste fermé tant que `briefPret` est faux | [CODE] `components/design/StartupAssistant.tsx:73`, `ScreenplayScene.tsx:217,324` ; `lib/agents/service-conversation.ts:182-206` |
| 3 | Clap | `ClapScene` : récapitulatif, titre, affiche, « Lancer la préparation » | Engagement unique | [CODE] `components/design/ClapScene.tsx:150` |
| 4 | Installateur | brief → squelette → traitement → scénarios → registre → inventaire → prompts → relecture, **sans validation intermédiaire**, reprenable et arrêtable ; images de référence lancées au fil de l'eau | S'arrête après la relecture. Seul retour arrière : supprimer le projet | [CODE] `lib/agents/creation.ts:1-29` ; `lib/agents/creation-db.ts:150` ; `app/creation/actions.ts:16-40` |
| 5 | Scénario (lecture) | `/e/{eid}/scenario` : texte par scène, édition directe du texte d'un plan, ajout/suppression de plan | — | [CODE] `components/screenplay/ReadingView.tsx` ; `app/scenario/actions.ts:140-155` |
| 6 | Assets | `/p/{id}/assets[/code]` : registre, atelier (consigne → essai → adoption), import, duplication, lot | Un état part obligatoirement de l'image de son parent | [CODE] `app/assets/essai-actions.ts:53-90` |
| 7 | Fiches | Tournage : « Écrire les N fiches » (sélection) ou « Générer la fiche » ; une demande par plan qui prépare aussi références et images manquantes | La fiche ne déclenche pas de rendu | [CODE] `lib/tasks/requests-sheets.ts:20-39` ; `components/screenplay/WriteSheets.tsx:124` |
| 8 | Tournage / atelier de plan | `/e/{eid}/montage/{uuid}` : première prévisualisation, « Itérer », comparaison, « Prêt à upscaler » ; lots : prévisualisations, passage de nuit (upscale), périmés | Une itération active, les autres en file | [CODE] `components/clip/ClipIntention.tsx:170-272` ; `app/plans/actions.ts:214,286,312,515` |
| 9 | Montage | `/e/{eid}/montage` : ordre propre, rognage, duplication, choix du rendu par entrée, recalage sur le scénario | — | [CODE] `app/montage/actions.ts:29-148` |
| 10 | Export | « Exporter l'épisode » (ffmpeg, instantané au clic, plans sans rendu ignorés) | Un seul fichier, remplacé | [CODE] `app/montage/actions.ts:150` ; `db/schema.ts:447-450` |

Navigation : onglets Brief / Scénario / Assets / Tournage / Montage tous accessibles, sans verrou de phase ([CODE] `components/ui/TopbarTabs.tsx:24-32`). La « phase » affichée est dérivée des statuts, jamais saisie ([CODE] `lib/projects/phase.ts`). Il n'y a **pas** d'indication de « prochaine action » transversale, hormis des liens ponctuels (« N plans sans fiche → Écrire les fiches », [CODE] `app/p/[projectId]/brief/page.tsx`). La page projet redirige vers le brief.

## 3. Conversation globale : elle n'existe pas après la conception

- `/demarrage` redirige vers `/creation` dès qu'une préparation a été lancée ([CODE] `app/p/[projectId]/demarrage/page.tsx:27`). Les seuls liens vers `/demarrage` concernent un projet encore en conception ([CODE] `components/projects/ProjectCard.tsx:41`, `ProgressScene.tsx:238`).
- La barre du haut n'a que la pastille LLM et la file de tâches : **aucun bouton Agent** ([CODE] `components/ui/Topbar.tsx`).
- `lib/agents/page-agent.ts:3` décrit « un bouton Agent dans le bandeau » qui déduit la portée de la page ; `demandeDepuisChemin` n'est importé **que par son test**. Code mort que `knip` ne voit pas.
- Côté serveur, les portées projet / épisode / plan / asset existent toujours (`resoudreCible`, `genererProposition`, `verifierPortee` : `lib/agents/service-conversation.ts:32-63`, `service-dispatch.ts:44-97`, `scope.ts`). Les composants n'importent de `app/agents/actions.ts` que `ouvrirConversation` (portée plan, depuis l'atelier), `modifierChampBrief`, `envoyerMessage`, `relancerAccroche`, `repondreAuChoix`, `trancherChangement` ([CODE] recherche d'imports). Aucun écran ne relit ni n'applique une proposition.
- `genererBrief` refuse un brief déjà validé (`service-conversation.ts:217`).

**Conséquence** : la R&D 05 §4 écrit que la combinaison conversation globale + interactions contextuelles « correspond déjà à la conception de Cadence ». **C'est faux pour l'état actuel du code** : la conversation globale est limitée à l'entretien d'entrée. La plomberie serveur de portée subsiste, l'interface a été retirée. C'est la contradiction la plus nette entre le dossier et le code.

## 4. Interactions contextuelles par cible

| Cible | Consigne à l'agent | Édition manuelle | Variantes / comparaison | Manque |
|---|---|---|---|---|
| Film | Aucune après le clap | Titre, sections de brief (affichage registre pour perso/lieux), notes, affiche | Non | Discuter, réorienter, « terminer le film » |
| Scène | « Nouvelle scène » (écrite par l'agent) | Titre, fonction, ambiance, ordre, suppression | Non | **Réécrire la scène par consigne** : l'écran dit d'en créer une à côté et de supprimer l'ancienne ([CODE] `EditSceneButton.tsx:84`) |
| Plan (récit) | « Ajouter un plan » | Texte (vue Lecture), titre, durée, liaison, temps fort, place | Non (historique du texte seulement via `jobs.description_utilisee`) | Proposer deux versions d'un texte |
| Plan (fiche/clip) | **« Itérer »** (consigne → décisions → recompilation → rendu), avec ou sans planche | Sections du prompt, références, seed, durée, fps | **Oui** : journal d'essais, comparaison côte à côte, « Nouvelle variante », « Repartir de cet essai », versions de prompt | — |
| Personnage / lieu / objet | **Atelier d'asset** (consigne → essai, images jointes, base au choix) | Nom affiché, description, import d'image | **Oui** : journal d'essais, adoption, réadoption ; « Dupliquer » | Identité vocale absente ; la description modifiée ne se propage nulle part |
| Montage | Aucune | Complet | Rendu retenu par entrée | Consigne de rythme/montage |
| Ressource affiche | Atelier dédié + clap | — | Oui | — |

« Itérer » est le meilleur exemple existant des principes R09/R10 : l'auteur écrit en français, l'agent choisit le plus petit levier (temps fort, références, durée, intention), ne réécrit pas le prompt lui-même, signale ses doutes et peut proposer d'abandonner ([CODE] `agents/skills/iteration-plan/SKILL.md`). Limite : il modifie l'**intention du plan** (donc le scénario) sans arbitrage préalable ; la règle « garder chaque phrase » est la seule protection, l'autorité narrative n'est pas distinguée de l'autorité de fabrication.

Le bouton « Analyser » cité en commentaire (`ClipIntention.tsx:220`) n'existe dans aucun composant : le diagnostic sans consigne n'est pas proposé.

## 5. Scénario fourni par l'auteur

- **Aucune fonction d'import** (ni fichier, ni champ dédié). La seule voie est de coller le texte dans l'entretien, limité à 20 000 caractères par message ([CODE] `service-conversation.ts:21`).
- Les rédacteurs du scénario reçoivent les `parolesDeLAuteur` **coupées à 3 000 caractères par message et environ 6 000 au total, les derniers messages gagnant** ([CODE] `lib/agents/context.ts:225-237`). La coupe est silencieuse. Un scénario collé de 10 000 caractères perd donc l'essentiel de son texte exact ; seul le brief résumé survit.
- Le scénario est ensuite **réécrit** par `traitement-episode` / `scenario-*`, avec des règles de fidélité (« every beat… », « Consigne de l'auteur »).
- `conversation-agent` sait recevoir un long texte (`SKILL.md:97`), mais demande aussi à un « gros bloc » de passer par plusieurs échanges (`:111`).

**Statut P06 / 05 §3 « scénario fourni → préserver » : incompatible** au-delà d'environ une page. [HYPOTHÈSE] La perte réelle dépend aussi de ce que les notes retiennent ; à mesurer avec un scénario long.

## 6. Ce que l'auteur voit quand il modifie une référence

| Modification | Avant | Après | Preuve |
|---|---|---|---|
| Image d'asset adoptée | Rien (aucune confirmation d'impact) | « N plans déjà rendus sont périmés » ; citations marquées « périmé » | `AssetWorkshop.tsx:223` ; `assets/[code]/page.tsx` ; `lib/clips/stale-clips.ts:65-74` |
| Image importée / retirée | Rien ; **l'ancien fichier est écrasé ou supprimé**, une image importée est alors perdue | Périmé via `fichierAt` | `app/assets/actions.ts:91-108` ; `essai-actions.ts:187-195` |
| Description ou prompt d'asset | Rien | **Rien** : ni l'image ni les plans ne sont signalés | `app/assets/actions.ts:157-189` |
| Texte d'un plan | Rien | « texte modifié » : fiche à régénérer ou rendu à refaire ; conflit montré avant d'écraser un texte manuel | `lib/clips/stale-intention.ts` ; `app/plans/actions.ts:515-547,572-612` |
| Prompt / durée / raccord précédent | Rien | Périmé + action proposée (« Relancer », « Raccrocher », « Itérer à partir de cet essai ») | `montage/[uuid]/page.tsx` (~238-270) |
| Ambiance ou fonction de scène | Phrase « ses plans restent tels quels » | **Rien**, alors que l'ambiance entre dans le brief de compilation | `lib/h3ir/brief.ts:200-202` contre `stale-clips.ts` (compare prompt, durée, description, références) |
| Section de brief (arc, personnage, notes) | Rien | **Rien** : aucune dépendance suivie | `service-conversation.ts:231-262` |
| Langue, durée cible, genre | Figés, avec explication | — | `lib/agents/brief.ts:14-20` ; `service-conversation.ts:233-235` |

La péremption est **calculée, ciblée, par valeur, sans cascade ni régénération automatique** : c'est exactement C12, mais seulement à partir de la fiche et des images. Rien en amont (brief → scénario → registre).

Exception à « pas de cascade » : adopter l'image d'un parent lance les états en attente jamais générés, et adopter le héros relance l'affiche ([CODE] `lib/assets/generation-adoption.ts`). Ce sont des créations manquantes, pas des remplacements ; acceptable.

## 7. Variantes (C13)

- **Présentes** : essais d'asset (une génération est un candidat, adoption explicite), essais de plan (journal, comparaison, rendu retenu), rendu par entrée de montage, versions de prompt.
- **Limites** : le **lot** et l'installateur adoptent automatiquement (première image, pas de remplacement d'une image existante) ; import et retrait d'image détruisent ; aucune variante pour le récit (scène, scénario, synopsis), le style ou le brief ; « Dupliquer » crée un autre asset sans lien, que l'auteur doit ensuite rebrancher plan par plan.
- La règle « pas de versionnage d'assets » de `CLAUDE.md` est compatible avec C13 tant que l'atelier garde les essais. À signaler toutefois : une politique de conservation des variantes n'est écrite nulle part.

## 8. Niveaux de transparence (05 §7)

- Créatif : entretien, vue Lecture, registre, montage — vocabulaire de cinéma, en bon état.
- Production : file de tâches globale (avancement, annulation, réordonnancement des itérations, échecs), page de création avec reprise, alertes par plan.
- Technique : prompt H3 sur une carte dépliable, références `<Picture N>`, seed, fps, résolution, choix du modèle LLM dans le bandeau.
- [HYPOTHÈSE] Le progressif est inégal : l'atelier de plan mêle création et technique sur la même page, et la pastille LLM est toujours visible. À juger à l'écran par l'auteur, je ne propose rien sans cela.

## 9. Granularité d'automatisation (O01, O02)

| Objectif demandé | Possible en un geste ? |
|---|---|
| Préparer le film (récit + registre + images) | Oui (installateur) |
| Écrire les fiches d'une sélection de plans | Oui |
| Générer les images manquantes | Oui |
| Prévisualiser une sélection de plans | Oui (seulement les plans ayant une fiche) |
| Upscaler tout ce qui est prévisualisé | Oui (« passage de nuit ») |
| Relancer les périmés | Oui |
| Corriger un plan de la consigne au rendu | Oui (« Itérer ») |
| « Réalise la scène 3 » (fiches + images + rendus) | **Non** : 2 à 3 gestes successifs, à attendre entre chacun |
| « Termine le film » | **Non** |
| Reprendre après interruption | Oui pour installateur, demandes et files ([CODE] commentaires et actions ; reprise du worker hors périmètre) |

Aucune notion d'autonomie déléguée n'est enregistrée : le seul réglage est le choix implicite du bouton.

## 10. Ce que l'auteur ne peut pas faire aujourd'hui

1. Reparler à Cadence du film après le clap.
2. Fournir un scénario long sans perte.
3. Demander une réécriture de scène, d'arc ou de film par consigne.
4. Comparer deux propositions narratives.
5. Connaître les conséquences d'un changement **avant** de le faire.
6. Voir qu'un changement de brief, de scène ou de description d'asset rend quelque chose douteux.
7. Demander « réalise cette scène » ou « finis le film ».
8. Changer langue, durée cible, style ou genre (figés par décision).
9. Travailler une identité vocale (retirée avec l'entité répliques).
10. Annuler la préparation automatique autrement qu'en supprimant le projet.

## 11. Chantier 05 §9, critère par critère

| Critère | Statut | Preuve courte |
|---|---|---|
| Sans idée → pistes sans interrogatoire | **Compatible** | Accroches (`hook.ts`, `accroche-scenariste`), réponses rapides, « Terminer l'entretien » ; règles anti-questionnaire dans `conversation-agent`. Fluidité réelle : non vérifiée |
| Scénario fourni sans perte | **Incompatible** | §5 |
| Engager malgré des détails indéterminés | **Compatible** | « Terminer » quel que soit le manque ; le scénariste complète (à valider en vrai, cf. BACKLOG) |
| Actions contextuelles sans réexpliquer ni choisir un skill | **Compatible** en aval, **absent** au film et à la scène | §4 |
| Modification intégrée aux connaissances communes et impacts intelligibles | **Partiel** | Une seule base partagée ; péremption en aval seulement ; impacts montrés après | 
| Variante comparable sans détruire l'active | **Partiel** | Oui pour images et clips ; non pour le récit ; import/retrait destructifs |
| Production déléguée à plusieurs échelles, reprenable | **Partiel** | §9 |
| Technique accessible sans être imposée | **Partiel / non vérifié** | §8 |
| Contrôles et questions sans coût d'inférence disproportionné | **Non vérifié** | Chaque message d'entretien = 2 appels (notes puis tour) ([CODE] `service-conversation.ts:192-206`) ; pas de mesure lue ici |

## 12. Matrice de conformité (principes demandés)

| Réf. | Statut | Conséquence | Action proposée | Risque | Validation |
|---|---|---|---|---|---|
| P04 formulaire court | **Compatible** (cadre = durée, langue, style, musique, `GLOSSARY.md`) | — | Conserver. Nettoyer les restes `genres`/`genreTon` dans le code | Faible | Aucune |
| P05 entretien = maturation | **Partiel** : riche à l'entrée, clos ensuite | La vision ne peut plus mûrir par dialogue (contredit P03) | Rouvrir une conversation de film en **lecture + proposition**, après les connaissances et dépendances | Moyen-haut | Faire dire à l'auteur 3 situations réelles où il a voulu reparler du film |
| P06 suffisance | **Compatible** sur le principe | Seuil décidé par le code (`briefPret`), contournable | Conserver | Faible | Tests T16-T23 en attente |
| 05 scénario fourni | **Incompatible** | Perte silencieuse | Conserver le texte d'auteur comme source identifiable, le transmettre entier ou refuser explicitement | Moyen | Scénario long de référence : compter les beats survivants |
| O01 hybride puis automatisation | **Partiel** | Hybride natif ; pas d'objectif « finir » | Étendre les « demandes » existantes à un périmètre scène/film (composition, pas nouvel orchestrateur) | Moyen | Banc : une scène de bout en bout |
| O02 autonomie à granularité variable | **Partiel** | Plan et asset oui, scène et film non | idem | Moyen | idem |
| C13 projet actif + variantes | **Partiel** | Bon en production, absent en récit | Variante de **scène** seulement, à la demande ; rendre import/retrait non destructifs | Moyen (récit), faible (fichiers) | Usage réel |
| 05 §6 impacts | **Partiel** | Après coup, en aval seulement | Annoncer le nombre de plans rendus concernés **avant** adoption/import ; ajouter ambiance de scène à la comparaison | Faible | Tests unitaires |

## 13. Conserver / adapter / scinder / remplacer / retirer

**Conserver absolument**
- Formulaire court et cadre modifiable seulement par geste explicite ; carte « changement de direction » (avant / après / choix).
- Accroches, cartes de questions et de séquence, « Terminer l'entretien ».
- Installateur reprenable, sans validation intermédiaire ; demandes (`demandes`) qui continuent hors de la page ; file de tâches unique.
- « Itérer » et son journal d'essais, comparaison, « Repartir de cet essai », protection du texte écrit à la main.
- Atelier d'asset : candidat → adoption.
- Deux ordres scénario / montage ; montage non destructif.
- Péremption calculée par valeur, signalée, jamais relancée seule.
- Onglets libres, sans verrou de phase.

**Adapter**
- Péremption : l'étendre (ambiance, description d'asset en « à réexaminer ») et la montrer avant l'action.
- Lots : les exposer par scène.
- Brief : préciser ce qui est encore une source (perso/lieux vivent dans le registre ; l'arc et le scénario ne sont pas liés).
- Import/retrait d'image : garder l'ancienne comme essai.

**Scinder**
- Atelier de plan : couche « mise en scène » visible, couche « fabrication » repliée (à juger à l'écran avant de coder).

**Remplacer**
- Troncature silencieuse des paroles de l'auteur.

**Retirer ou rebrancher (à décider)**
- `lib/agents/page-agent.ts` et les branches « courte » projet/épisode non exposées : soit elles servent de base à la conversation de film, soit elles partent. Ne pas les laisser en suspens.
- Commentaire « Analyser » et métadonnée `description: … Les Yeux de Rubis` (`app/layout.tsx`).

## 14. Contestations de la R&D

1. **05 §4 affirme un acquis inexistant** (conversation globale). Le plan doit la traiter comme une fonctionnalité **à construire**, classée risque moyen à haut au sens de `CLAUDE.md`, pas comme de l'existant à préserver.
2. **Conversation globale « qui oriente vers les responsabilités compétentes »** : c'est un routeur d'intentions confié à un modèle local. Une version portée par la page (le mécanisme `page-agent` : la page donne la portée, le code choisit le skill) couvre une grande partie du besoin sans routage par LLM. À essayer en premier.
3. **Impacts « certains ou potentiels » à toute modification** (05 §6) : au-delà de ce que le code peut prouver (références déclarées, comparaison de valeurs), on inventerait. « Changer les yeux n'affecte que les gros plans » n'est pas calculable sans analyse d'image : annoncer « cité par N plans », rien de plus.
4. **Variantes de scène/scénario** : aucune trace d'un besoin constaté dans le dépôt. Les essais de plan et d'asset couvrent le coût GPU réel ; une variante narrative double le volume à relire, alors que juger des textes coûte cher à l'auteur. Exiger le besoin avant de coder.
5. **« Terminer le film »** : avec des rendus de plusieurs minutes et des fiches jamais relues, l'enchaînement aveugle risque de brûler du GPU sur une erreur amont. Commencer par « la scène », avec arrêt après prévisualisations.
6. **Parcours recommandé + prochaine action** : utile, mais la phase est déjà dérivée des statuts ; une seule ligne « prochaine action » sur le brief suffit, pas un moteur d'objectifs.

## 15. Non vérifié

Rendu réel des écrans, fluidité, temps d'attente, lisibilité des messages d'échec, comportement de la page en fin de tour (un défaut de rafraîchissement est noté au BACKLOG), accessibilité mobile. Les limites connues citées au BACKLOG (« À valider par toi ») restent ouvertes.
