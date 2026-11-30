# 02 — Architecture cible

Proposition révisée après contre-audit (`preuves/Z`). Rien n'est codé. Identifiants en anglais, tables et colonnes en français (`CLAUDE.md`).

## 1. Le choix d'ensemble

| Option | Description | Pour | Contre | Verdict |
|---|---|---|---|---|
| **A. Refonte totale** : base de connaissances générique, familles en composants, orchestrateur | réécrire autour de nouveaux concepts | une architecture « propre » d'emblée | la R&D elle-même l'écarte (« pas six agents ») ; refait ce qui marche (file, propositions, montage) ; aucun gain mesuré | **écartée** |
| **A'. Refonte du noyau de données**, interface et worker conservés | séparer en tables l'unité de récit, l'intention de réalisation et le clip ; stocker répliques et états hors de la prose | `plans` porte aujourd'hui cinq familles (récit, réalisation, fabrication, état de tâche, montage) ; la prose est relue par des expressions régulières dupliquées | 626 lignes dans 75 fichiers touchent l'identifiant de plan ; chaque skill et chaque écran à revoir ; aucun défaut observé n'en vient ; temps auteur (bancs) | **pas maintenant, mais préparée** (§6, règle 8) |
| **B. Consolidation par coutures** | garder l'ossature, durcir l'intégration, rassembler le dispersé, prouver les ajouts créatifs | corrige les défauts réels d'abord ; chaque lot livrable | risque de figer des frontières discutables | **recommandée**, avec la règle 8 contre le figement |
| **C. Correctifs seuls** | lots 0 à 2 puis arrêt | sûr | laisse les principes partiels | repli honnête |

La R&D sert de boussole. Elle s'applique comme des **règles sur le code existant**, pas comme une liste de composants à créer.

## 2. Huit règles d'architecture

Vérifiables par des tests ou des relectures.

1. **Une seule référence active par connaissance.** Une représentation dérivée ne réécrit jamais sa source en silence.
2. **Un résultat n'écrase pas ce qu'il n'a pas lu.** Une production différée sait sur quoi elle a travaillé ; l'intégration compare avec l'état courant.
3. **Fabriquer n'est pas choisir.** Retenir est un geste de l'auteur (C13, accord explicite).
4. **Aucune coupe silencieuse.** Ce qui est retiré d'un contexte est déclaré ; la matière de l'auteur n'est jamais coupée.
5. **Le certain bloque, le jugement informe.**
6. **Les faits du moteur vivent à un seul endroit.** Les textes créatifs les reçoivent comme des données.
7. **Ce qui ajoute une contrainte créative passe par un banc** avant d'entrer en production.
8. **Ne pas aggraver le pivot.** Aucune nouvelle connaissance créative en colonne de `plans` : elle va dans sa propre table ou dans `scenes`. Chaque repli « absent = ancien comportement » a sa date de retrait (lot de contraction). C'est ce qui garde l'option A' ouverte.

## 3. Composants

```mermaid
flowchart TB
  UI[Atelier<br/>app, components] -->|gestes de l'auteur| K[(Connaissances<br/>tables existantes)]
  UI -->|objectif| O[Production<br/>file + demandes]
  O --> C[Contexte<br/>dossier par mission]
  K --> C
  C --> M[Missions LLM<br/>agents/skills + lib/llm]
  E[Capacités moteur] --> C
  M --> I[Intégration<br/>propositions + appliers + gardes]
  O --> X[Exécution<br/>worker, ComfyUI, ffmpeg]
  X --> I
  I --> K
  K --> S[Péremption<br/>raisons et impacts]
  S --> UI
```

| Composant | Existant | Évolution | Ne devient pas |
|---|---|---|---|
| Connaissances | `db/schema.ts` | colonnes additives, hors `plans` sauf `fiche_base` | un magasin générique |
| Contexte | `lib/agents/context.ts` | découpé par mission **sur place**, priorités, coupes déclarées | un appel LLM de sélection |
| Missions LLM | 13 skills | moins de doublons, autorité bornée | un agent par famille |
| Intégration | `propositions`, `appliers/` | relecture avant écriture ; étendue aux fiches et adoptions | un service monolithique |
| Péremption | `lib/clips/stale-*` | raisons, couverture élargie | un graphe de dépendances |
| Moteurs | `lib/h3ir`, `worker/comfyui`, constantes éparses | un module de capacités | une interface universelle |
| Production | worker, `demandes`, installateur | étape rendu, lot par scène | un orchestrateur par objectifs |
| Atelier | Brief, Scénario, Tournage, Assets, Montage | impacts, actions par scène, conversation | une console technique |

Pas de nouveau dossier de premier niveau avant la réorganisation de `lib/` déjà prévue : une seule convention à la fois.

## 4. Sources de vérité et autorité

| Connaissance | Référence active | Qui décide | Dérivés |
|---|---|---|---|
| Cadre | `conceptions.contenu` | auteur, geste explicite | `briefs`, `projects.clause_style` |
| Vision, contraintes, délégations | `briefs.contenu` + `statuts` (avec `delegue`) | auteur ; Cadence dans le délégué | dossiers de contexte |
| Matière fournie par l'auteur | ses messages, **intacts** | auteur | jamais résumée sans qu'il le voie |
| Récit | `scenes`, `plans.description` (prose) | narration, puis auteur | répliques `<d>`, références |
| Rôle narratif, voix | entrée du brief | auteur, narration | |
| **Apparence** (dès que l'asset existe) | `assets` : image adoptée, puis `description` | conception artistique, auteur | `promptGeneration` |
| États à un moment | `scenes.traitement.etatEntree/Sortie` | traitement, auteur | transmis au contexte |
| Intention de réalisation | consigne, temps fort, liaison, `scenes.ambiance` | réalisation, auteur | fiche |
| Instruction de fabrication | `plan_prompt_sections`, `plan_refs` | fabrication ; retouche possible | prompt soumis |
| Produit | `jobs`, `asset_generations` | constat | |
| Sélection | rendu retenu, `assets.fichier` | **auteur** | montage |
| Montage | `montage_entrees` | auteur | export |

**Priorité quand des sources se contredisent** : cadre → paroles et retouches de l'auteur → références adoptées → délégué → déduit → généré. Une contradiction détectée est **montrée**, pas arbitrée en silence.

**Lien entité ↔ asset**, réalisable malgré la réécriture des sections du brief (`lib/agents/appliers/brief.ts:20-45`) :
- chaque entrée de personnage, lieu ou élément reçoit un identifiant **posé par le code** ;
- l'applier du brief **reporte** l'identifiant de l'ancienne entrée de même nom avant de remplacer la section ; le LLM n'en voit jamais ;
- `assets.entree_brief` (nullable) pointe vers cet identifiant ;
- renommer à la main garde le lien ; un renommage par un agent produit une entrée orpheline **signalée** dans la revue ;
- le rapprochement par nom reste le repli jusqu'au lot de contraction.

## 5. Contrats

### 5.1 Missions LLM

Toute mission reçoit un dossier, rend un JSON et **n'écrit rien** ; le code en fait une proposition.

| Mission (appel) | Peut décider | Doit signaler | Évolution |
|---|---|---|---|
| Entretien : conversation + notes | rien hors délégation | contradiction, changement de direction | garder les deux appels ; distinguer « on peut créer » de « à préciser » |
| Traitement | découpe dramatique, états, ambiance | moment impossible à placer | à essayer sous 90 s, au banc |
| **Scénario** (un skill à modes) | événements, gestes, répliques, prose | invention structurante | fusion scène + épisode, au banc |
| Relecture | corrections ciblées proposées | défaut cité | à la demande ou sur signal certain |
| Inventaire | entités, états visuels | référence manquante | plans entiers |
| Conception d'asset | traits visuels, **rendus en français** puis prompt | contradiction avec la description | guides par type |
| Fiche : traduction + Open H3 IR | traduction technique | contradiction des entrées | contexte enrichi après banc |
| Itération | levier technique minimal | **changement d'événement ou de réplique** → confirmation | contexte complété |
| Retouche, références (repli) | minimal | refus explicite | garder |

Réflexion : **arbitrage auteur** (00, A4).

### 5.2 Intégration sûre, sans nouveau mécanisme générique

| Cas | Garde | Migration |
|---|---|---|
| Proposition d'agent (D5) | chaque applier relit la valeur courante et la compare à `avant` ; si elle diffère, le changement est montré, pas appliqué | aucune |
| Adoption automatique (D4) | pas d'adoption si `assets.fichier_at` est postérieur à la création de la génération | aucune |
| Fiche et itération (D2, D3) | le **brief Open H3 IR** est un objet pur (`briefDepuisPlan`, `lib/h3ir/brief.ts:143`). On l'enregistre sans la seed dans `plans.fiche_base`. À l'application : si le brief reconstruit diffère, la demande s'arrête avec la raison et un bouton « relancer » | une colonne nullable |
| Rendus | `stale-clips.ts` existant, plus les identifiants d'assets réellement soumis | aucune, ou un champ sur `jobs` |

La même `fiche_base` sert la **péremption avec raisons** : on compare les clés du brief enregistré et du brief reconstruit (« la description de CHAR_lea a changé », « l'ambiance de la scène a changé »). Pas de liste de types d'entrée à tenir à la main, pas de hachage de fichiers (`fichierAt` existe), pas de double signalement fiche + rendu : la fiche est périmée, le rendu l'est par sa fiche.

**Impacts annoncés avant modification** : requêtes sur `plan_refs`, `fiche_base` et les rendus (« cette image est citée par 4 fiches et 2 rendus retenus »). Jamais d'estimation par LLM. Deux niveaux : à jour / à réexaminer.

`fiche_base` null (projets existants) = comportement actuel. Retrait du repli : lot de contraction.

### 5.3 Dossier de contexte

```ts
type Origin = "frame" | "author" | "reference" | "delegated" | "deduced" | "generated";
type Section = { key: string; origin: Origin; text: string; droppable: boolean };
type Dossier = { mission: string; sections: Section[]; dropped: { key: string; chars: number }[] };
```

- Un constructeur pur par mission, testé par instantané.
- `frame` et `author` ne sont jamais retirés.
- **Dépassement de budget** : pas de coupe ; Cadence le dit et propose un résumé que l'auteur valide (règle par défaut, contestable).
- `dropped` est montré dans « contexte utilisé » et tracé.

### 5.4 Contrôles

```ts
type Finding = { severity: "blocking" | "signal"; code: string; message: string; where?: string };
```

- `blocking` (schéma, référence inconnue, durée hors moteur, trop d'images) : un renvoi, message exact.
- `signal` (immobilité, répétition, vocabulaire de caméra) : attaché à la proposition, montré, **sans renvoi** (sous réserve de l'arbitrage A5).
- Première réponse et constats conservés dans la trace.

### 5.5 Capacités des moteurs

```ts
export const videoEngine = {
  id: "minimax-h3",
  clipSeconds: { min: 4, max: 10 }, // application decision (VRAM, gesture precision at 0.4 MP)
  generationFps: 24,
  megapixels: 0.4,
  maxImageRefs: 6,
  maxVideoRefs: 2,
  audioRefs: false,
  continuity: ["latent", "image"],
} as const;
```

Un objet de constantes : il n'y a qu'un moteur. Les règles nées de défauts réels du moteur (pas d'immobilité, fin en geste avant un `suite`) sont **déplacées dans une annexe de production**, pas supprimées.

### 5.6 Trace d'exécution

`agent_traces.reglages` (corps effectif, température, `max_tokens`, raison d'arrêt, commit) ; temps de chargement des modèles au journal du worker ; durée réelle du fichier rendu (`ffprobe`).

## 6. Plan cinématographique et clip (R07, accord explicite)

Le principe est validé par l'auteur. La question est **sa forme**.

| Notion R&D | Forme minimale (recommandée maintenant) |
|---|---|
| Plan cinématographique court | un `[Shot N]` de la fiche, plusieurs par clip |
| Plan continu long | une chaîne de plans `suite`, montrée comme **un seul** plan dans la vue Lecture |
| Clip de génération | une ligne `plans` |
| Prévu / effectif | `plans` / `montage_entrees` + rendu retenu |

Ce qui manque à la forme minimale : diriger une chaîne comme un seul objet (une consigne qui vaut pour tous ses clips). La **forme complète** est une table « plan de réalisation » au-dessus de `plans` (1..n), c'est-à-dire l'option A'. Coût : 4 à 6 fois la forme minimale (estimation de lecture). Arbitrage A2.

## 7. Production et ordonnancement

- **Garder** file, voies, verrou, demandes, installateur. La chaîne des prérequis est courte et connue : références → prompts → images → fiche → aperçu → upscale.
- **Ajouter** une étape `rendu` optionnelle à `fiche-plan`, un lot « scène » (une demande par plan), arrêt après les aperçus par défaut.
- **Corriger** l'interruption au délai, et la reprise qui consulte ComfyUI avant de resoumettre.
- « Termine le film » : même mécanique, après usage réel du lot scène (O01, O02).
- Les swaps ne guident pas la conception tant qu'ils ne sont pas mesurés. Upscale et création gardent la carte seuls ; le reste cohabite.

## 8. Expérience auteur

**Préservé** : formulaire, entretien, installateur, atelier libre, itération par consigne, candidats d'images, montage.

| Ajout | Principe | Lot |
|---|---|---|
| Coupes visibles, matière jamais coupée | C03, 05 §3 | 3 |
| Péremption avec raison, impacts avant modification | 05 §6, C12, P20 | 4 |
| Signalements au lieu de relances muettes | R01, R03 | 5 |
| « Prépare cette scène » jusqu'aux aperçus, réécrire une scène par consigne | O02, O09 | 9 |
| **Conversation globale** (accord explicite C) | 05 §4 | 10 |

Pour la conversation, l'étape 1 est un point d'entrée dont **la page fixe la portée** (film, scène, plan, asset). Les portées existent déjà côté serveur. Il n'y a pas de routage par LLM. Elle passe par les mêmes propositions : aucune mémoire parallèle.

## 9. Ce qui est refusé, et ce qui le ferait changer

| Refusé | Raison | Déclencheur |
|---|---|---|
| Base de connaissances générique | double les vérités | second type de projet |
| Agents par famille, agent de diégèse | appels et swaps en plus, sans défaut qui l'exige | banc favorable |
| Orchestrateur par objectifs | chaîne courte et connue | graphes réellement variables |
| Automate de cycle de vie (C09) | déductible des références et des rendus | besoin d'affichage non calculable |
| Stockage structuré **imposé à l'écriture** | le découpage en champs a perdu 3/3 | — ; une forme **dérivée** de la prose reste possible (A') |
| Analyse automatique des rendus | P19 | — |

**Pas refusés mais conditionnés à un banc** : vision globale de réalisation (P16), maîtrise de l'information au spectateur (P08). Ce sont des principes validés ; seule leur forme est à prouver.

## 10. Limites assumées

- La péremption dit « une entrée a changé », pas « le rendu est devenu faux ».
- La cohérence de mise en scène entre plans reste faible tant qu'un banc n'a pas montré quoi transmettre au compilateur.
- La voix des personnages ne pilote pas la vidéo avec le moteur actuel.
- L'architecture réduit des pertes et rend les essais comparables ; elle ne garantit pas la qualité.
