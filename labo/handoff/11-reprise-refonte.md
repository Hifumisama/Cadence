# Reprise de la refonte des fondations, sur une autre machine (2026-11-30)

Passation écrite par Claude à la fin de la session du 2026-11-30, pour une nouvelle session Claude Code sur une autre machine. Elle se lit **en entier avant d'agir**.

## Où on en est

```
Phase 0  Sécurité de main      ██████████ fait
Phase 1  Prototypes au labo    ███████░░░
         P1 traducteur         ██████████ retenu
         P8 narratif           █████████░ fait ; correction des « faits à révéler » proposée, non appliquée
         P2 découpage          ██████████ retenu (dérogation de l'auteur)
         P4 écriture           ██████████ enveloppe retenue, sans réflexion
         P3+P5 duel final      ░░░░░░░░░░ une seule séance vidéo, fin de phase 1
Phase 2  Contrats (ADR)        ░░░░░░░░░░
Phase 3+ Noyau v2 → bascule    ░░░░░░░░░░
```

Tout est sur la branche **`refonte`**. **Rien sur `main`**, qui reste gelé jusqu'à la bascule.

## À lire, dans cet ordre

1. `CLAUDE.md` : les règles du dépôt.
2. `audit/claude/02-architecture-cible.md` : l'architecture v2.2. Les §2.1 (états, temps de scène) et §4 (découpage et planification) suffisent pour commencer.
3. `audit/claude/03-feuille-de-route.md` : les phases. Lire la **révision du 2026-11-30** dans « Ordre » : P3 et P5 sont fusionnés, P4 se juge sur les faits, un seul duel par décision.
4. Les fiches d'expérience, dans `labo/proposals/` :
   - `experiment-p1-traducteur.md`
   - `experiment-p8-narratif.md`
   - `experiment-p2-decoupage.md`
   - `experiment-p4-ecriture.md`
5. `labo/README.md` : les commandes du labo (`npm run labo -- …`, `labo/src/cli.ts` et `cli-refonte.ts`).

## La chaîne Cadence telle qu'elle est retenue

```
dramaturgie (P8, sans réflexion)
  → écriture de scène à enveloppe (P4, sans réflexion), scène par scène, états consolidés par le code (labo/src/world.ts)
  → découpage (P2, avec réflexion) : plans, vocabulaire fermé (labo/src/missions/lexicon.ts), alertes de contradiction
  → planification des clips par le code (planClips, labo/src/missions/decoupage.ts)
  → traducteur MiniMax H3 (P1, sans réflexion), six sections
  → rendu ComfyUI (labo/src/render.ts)
```

Les skills sont dans `labo/proposals/<skill>/SKILL.md`, avec `assets/sortie.schema.json`. Chaque mission est déclarée dans `labo/src/missions/*.ts` : ses contrôles, rangés par catégorie (contrat ou matériel = bloquant, pratique = signal), ses corrections mécaniques, et la source de chaque règle.

## Décisions de l'auteur à respecter

- **Pas de duels à répétition.** L'auteur en a assez : il ne faut pas enchaîner rendu, duel, correction, re-rendu, duel. Un défaut diagnostiqué se corrige, puis se vérifie **sur le texte**. On trie d'abord sur les faits ; un seul duel par décision.
- **Pas de longues relances non demandées.** Pas de chaîne de 30 minutes pour revérifier une correction de prompt : on corrige le prompt et on le dit. Le 2026-11-30, l'auteur a arrêté une relance de ce genre.
- **Le GPU s'utilise avec l'accord de l'auteur** (« c'est libre »). Vérifier d'abord que la file ComfyUI est vide (`<COMFYUI_URL>/queue`) : la machine LLM et ComfyUI partagent la même carte.
- **L'image de référence des objets d'action** (le bateau de 264) est **abandonnée** : l'auteur sait qu'elle sera prise en compte correctement. Ne pas s'y coller.
- **La qualité se juge par l'auteur.** Claude lit et trie sur les faits, mais ne tranche pas un goût à sa place. Une dérogation à une règle écrite se soumet à l'auteur, comme pour P2.
- **Commits** : en français, au style du dépôt, sur `refonte`. Le hook lance typecheck et tests ; `npm run knip` doit rester propre.
- **Ne jamais commiter les textes de 264, 259 et 261**, ni `labo/datasets/` ni `labo/runs/`, qui sont ignorés par git. **Ne pas ouvrir `scenario/control.md`.**

## Ce qui manque sur la nouvelle machine

- **`labo/runs/` n'est pas copié.** Les essais passés ne se relisent que par leurs fiches, qui contiennent les chiffres et les citations utiles. Un outil qui lit un ancien essai échouera : il faut relancer, sur accord.
- **`labo/datasets/` est copié.** Il contient les jeux figés : `plans-264-259`, `duration-259-261-264`, `p8-*`, `p2-*`.
- **L'essai de dramaturgie P8** (`labo/runs/2026-11-30-11-24-54-dramaturgie-p8-dramaturgie`), dont `p4-chaine` tire les films du corpus, **n'existe pas là-bas.** Pour refaire une chaîne P4 sur le corpus, relancer d'abord la dramaturgie, sans réflexion, sur `p8-dramaturgie`.
- **Le duel final a besoin des médias de 264** :
  - `data/assets/264/` (22 Mo) ;
  - `data/plans/1379` à `1390` (38 Mo, les rendus de `main`).

  Ils sont référencés par `plans-264-259` à partir de `MEDIA_ROOT`. Sans eux, demander à l'auteur de les copier, ou de restaurer une sauvegarde (`scripts/restauration.sh`).
- **`.env`** : `COMFYUI_URL`, l'adresse du LLM et `MEDIA_ROOT` doivent être joignables depuis la nouvelle machine. Ne jamais afficher ni copier les valeurs.

## Prochaines étapes, dans l'ordre

### 1. Correction des « faits à révéler » (P8), proposée à l'auteur et acceptée sur le principe

Le défaut est prouvé dans les deux réglages : les faits sont banals (« la petite fille a une gourde », « l'île est colorée »). La correction est **une règle de consigne** dans `labo/proposals/dramaturgie/SKILL.md` :

> Un fait à révéler est une information que **quelqu'un cache** (un personnage ou la mise en scène) et dont la découverte **change la lecture de ce qui précède**. Test : si le spectateur la connaissait dès la première scène, la scène de révélation perdrait-elle son effet ? Si non, ce n'est pas un fait à révéler. Une liste vide est une bonne réponse.

**Vérification** (sur accord GPU) : `npm run labo -- mission p8-dramaturgie --arms sans --reps 2 --only pitch-dragon,brief-264 --temperature 0.7 --launch`, soit 4 appels, environ 1 min. On attend :
- plus aucun fait de décor ;
- 264 avec une liste vide ou presque.

Consigner le résultat dans `experiment-p8-narratif.md`.

### 2. Le duel final P3+P5, la seule séance vidéo restante de la phase 1

- **Question** : la chaîne Cadence complète vaut-elle `main` (Open H3 IR) ? Le verdict conditionne le retrait d'Open H3 IR.
- **Bras A** : les rendus existants de `main` pour 264, sans GPU.
- **Bras B** : la chaîne complète sur 264 :
  - dramaturgie (ou le brief existant) ;
  - écriture P4 ;
  - découpage P2, avec une **vision de réalisation courte** : c'est la part P5 ;
  - traducteur P1 ;
  - rendus.
- **Format** : un duel à l'aveugle, chaque scène jouée d'un bout à l'autre, une seule question.
- **À écrire avant tout lancement**, et à faire valider par l'auteur : la forme de la vision de réalisation, la règle de décision et le budget GPU.
- **Outils** :
  - `p2-rendus` et `render` pour rendre ;
  - `p2-duels` pour mettre bout à bout et servir la page, sur le port 4751.

  Ils sont écrits pour 264 et ses scènes s1/s2 : il faudra les généraliser au minimum.
- **À surveiller dans ce duel** (P4) : chaque événement visible, le ton demandé par l'auteur, et le découpage qui signale les contradictions au lieu de les réparer.

### 3. Puis la phase 2 : un ADR par contrat retenu, sur le bilan de la phase 1 et avec la décision de l'auteur.

## Pièges connus

- **Un serveur de duel arrêté peut laisser un `node` qui occupe le port 4751.** Le tuer avant de relancer ; sinon la page et la clé ne correspondent plus.
- **`npm run labo -- <commande>`** : appeler `labo/src/cli-refonte.ts` directement ne fait rien.
- **Chemins** : utiliser `C:/…` et non `/c/…` dans les arguments des commandes du labo.
- **Arrêt pour mémoire basse** : Claude Code peut arrêter une tâche de fond quand la mémoire manque. Ne pas la relancer sans que l'auteur le demande.
