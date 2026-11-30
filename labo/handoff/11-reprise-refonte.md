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

### 3. Bilan de la phase 1 (point d'étape)

Un bilan court des expériences P1, P2, P4, P5, P8, P3 et P5 : ce qui est retenu et ce qui reste ouvert. Mettre `BACKLOG.md` à jour, puis l'auteur décide : continuer, réorienter, ou arrêter une approche.

**Reste ouvert, à reprendre ou à classer au bilan :**
- **Cabine 7 jouée dans l'appli** : l'étape 2 du plan initial. L'auteur devait jouer le scénario de `labo/corpus/cabine-7/` dans l'application actuelle (bras A dialogué de référence, identités réelles). Lui demander où il en est. Les identités de Cabine 7 utilisées au labo ont été écrites par Claude.
- **P6, réflexion** : les réglages retenus mission par mission sont dans les fiches. Ce n'est pas un chantier séparé.
- **P7, taille des dossiers** : pas mesurée en tant que telle. Les entrées font 3 à 4,5 kcaractères par scène pour l'écriture. À mesurer sur un long texte d'auteur si le bilan le demande.

## Après la phase 1 : les phases suivantes

Le détail est dans `audit/claude/03-feuille-de-route.md`. Ce qui suit le résume, avec les adaptations venues de la phase 1.

### Phase 2 — Contrats et stockage (point d'étape)

- **Un ADR par décision**, dans `docs/adr/` : les contrats des missions retenues, c'est-à-dire leurs entrées, leurs sorties et les règles classées avec leur source. Ils viennent de `labo/proposals/*/SKILL.md` et de `labo/src/missions/*.ts` :
  - dramaturgie, évaluation narrative ;
  - écriture à enveloppe ;
  - découpage ;
  - traducteur.

  Il faut aussi trancher :
  - la forme du plan et du clip (planification par le code, `planClips`) ;
  - les états calculés et narratifs (`world.ts`) ;
  - la granularité de la protection ;
  - les forces de dépendance ;
  - le profil moteur (clip de 4 à 10 s, sans continuation).
- **Le schéma minimal de la tranche**, déduit de ces contrats et de rien d'autre.
- **`GLOSSARY.md`** : plan, clip, prise, temps de scène, protection, référence active.
- **Le plan de travail détaillé** des phases 3 et 4.

### Phase 3 — Tranche verticale minimale (branche `noyau-v2`, point d'étape)

- **Isolement complet de `main`** :
  - une base portant un autre nom, avec une assertion au démarrage ;
  - un `MEDIA_ROOT` séparé ;
  - des préfixes ComfyUI propres ;
  - un seul worker sur le GPU à la fois ;
  - une nouvelle chaîne de migrations, avec un test de dérive dès le départ.
- **Le parcours de bout en bout sur une scène dialoguée, à partir d'un scénario fourni.** C'était prévu sur 269, qui a disparu de la base de dev : **prendre Cabine 7**. Les étapes :
  - écriture en mode adaptation ;
  - consolidation du monde ;
  - identités ;
  - découpage ;
  - planification ;
  - traduction ;
  - aperçus ;
  - sélection ;
  - montage ;
  - export.
- **Les mécanismes** : intégration commune, protection, révisions, dépendances directes, et une recette « scène → aperçus ». L'interface peut rester sommaire.
- **La tranche est réussie si :**
  - le parcours passe d'un geste, et une reprise après interruption fonctionne ;
  - une retouche manuelle survit à une relance ;
  - un changement d'identité signale les clips concernés, avec la raison ;
  - la vidéo n'est pas moins bonne que le duel final P3+P5.
- **Le code du labo est la base des missions.** Il se réécrit proprement dans le noyau, en anglais : le labo importe `lib/`, jamais l'inverse.

### Phase 4 — Élargissement, domaine par domaine

Chaque domaine vient avec ses tests et le retrait de son ancien équivalent :
1. Vision et entretien : l'entretien est gardé, et ses sorties alimentent la vision et le monde.
2. Récit : dramaturgie, plan d'information, travail par séquence.
3. Identités : variantes d'état, observation d'image, affiche.
4. Réalisation : vision et intentions de scène.
5. Fabrication : recettes, diagnostic, retouche, musique, voix off.
6. Péremption : dépendances et alertes, avec la précision mesurée.
7. Écrans : Récit, Réalisation, Fabrication, conversation globale. On coche la liste de parité du doc 02 §10.1.

### Phase 5 — Court-métrage complet (point d'étape)

- Un film entier sur le nouveau noyau, tiré d'un pitch ou du défi de 10 minutes de l'auteur. La réserve « Les Yeux de Rubis » sert ici pour la première fois.
- Comparaison avec `main` :
  - qualité, à l'aveugle sur des scènes ;
  - coût : temps GPU et temps humain ;
  - usage : interventions, parité.

### Phase 6 — Bascule

- On exporte les films finis de l'ancienne version et on sauvegarde l'ancienne base.
- On retire tout ce que liste le doc 02 §10 dans la même version, sans compatibilité.
- Mise en prod : arrêt, sauvegarde, déploiement, contrôle.

**À chaque point d'étape** : un bilan court, `BACKLOG.md` à jour, et la décision de l'auteur. Ne jamais lancer la phase suivante sans elle.

## Mode autonome (nuit sans l'auteur)

L'auteur a autorisé, le 2026-11-30, une session qui avance **seule, toute une nuit**, avec le GPU entièrement disponible. Il veut **un rapport complet** au réveil. Quand l'avancée n'est plus possible sans lui, la décision **lui est gardée** : on la prépare, on ne la prend pas.

**Ce qui est permis sans demander :**
- Le GPU et le LLM, autant que nécessaire. Vérifier quand même la file ComfyUI avant chaque séance, et ne rien lancer si elle n'est pas vide : l'auteur pourrait s'en servir.
- Les commits et le push sur `refonte` après chaque étape terminée, pour que le travail survive à un arrêt de la session.
- Les choix réversibles. Ils se rangent dans un bloc « Décidé par défaut » du rapport, une ligne par choix, que l'auteur peut contester d'un mot. Exemples : la forme de la vision de réalisation, la règle de décision du duel écrite **avant** les rendus, le choix entre deux répétitions annoncé.

**Ce qui est interdit :**
- Toucher à `main`, fusionner, toucher à la prod ou à la base de dev (aucune migration).
- Supprimer des fichiers de l'auteur ou des médias.
- Commencer le code de la phase 3 (`noyau-v2`).
- Juger un goût à la place de l'auteur : un duel se **prépare**, il ne se tranche pas.
- Relancer une tâche arrêtée pour mémoire basse plus d'une fois. Si elle s'arrête de nouveau, la noter dans le rapport et passer à la suite.

**Ordre de travail de la nuit** : chaque étape est vérifiée et commitée avant la suivante.
1. **Faits à révéler** (étape 1) : correction, vérification (4 appels), fiche P8.
2. **Duel final P3+P5** (étape 2), préparé jusqu'au bout :
   - écrire la vision de réalisation, la règle de décision et le budget dans une fiche `labo/proposals/experiment-p3p5-final.md` ;
   - faire passer la chaîne Cadence complète sur les scènes de 264 ;
   - rendre les clips du bras B (bras A : les rendus existants de `main`) ;
   - mettre les scènes bout à bout ;
   - **laisser la page de duel prête à servir** (la commande pour la lancer est dans le rapport) ; ne pas laisser un serveur tourner toute la nuit.

   Si les médias de 264 manquent (voir plus haut), le rendu est impossible : préparer tout le texte, puis passer à la suite.
3. **Bilan de la phase 1, en brouillon** : `labo/proposals/bilan-phase-1.md`. Il dit ce qui est retenu, avec les preuves, ce qui est ouvert et ce que l'auteur doit trancher. Le duel final y figure « en attente du vote ».
4. **ADR de la phase 2, en brouillon**, statut **« proposé »** : un par contrat de mission retenu, plus le profil moteur et la forme plan/clip. Ils restent des propositions : la phase 2 ne commence vraiment qu'avec la décision de l'auteur au point d'étape. Ne pas écrire le schéma de données.
5. **S'il reste du temps** : des corrections déjà prouvées par un défaut et vérifiables sur le texte, chacune notée dans sa fiche. **Pas de nouvelle expérience sans question écrite.**

**Quand une étape est bloquée** (une décision de l'auteur, une ressource absente, deux échecs de suite) : écrire la décision à garder dans le rapport, avec les options, sa recommandation et ce qu'elle débloque, puis **passer à l'étape suivante qui n'en dépend pas**. Ne jamais rester bloqué à attendre.

**Le rapport** : `labo/handoff/12-rapport-nuit.md`, commité et poussé. Il est **tenu à jour après chaque étape**, pour qu'un arrêt en pleine nuit laisse quand même un rapport lisible. Il contient, dans cet ordre :
1. **Le résumé en cinq lignes** et le graphique des phases mis à jour.
2. **Les décisions gardées pour l'auteur**, chacune avec ses options et la recommandation de Claude. C'est ce que l'auteur lit en premier.
3. **Ce qui l'attend** : le duel à faire, avec la commande pour servir la page, et ce qu'il doit regarder.
4. **Le détail par étape** : ce qui a été fait, les chiffres, les commits, les essais (dossiers de `labo/runs/`), ce qui a échoué et pourquoi.
5. **Le bloc « Décidé par défaut »**.
6. **Le temps GPU et LLM consommé.**

## Pièges connus

- **Un serveur de duel arrêté peut laisser un `node` qui occupe le port 4751.** Le tuer avant de relancer ; sinon la page et la clé ne correspondent plus.
- **`npm run labo -- <commande>`** : appeler `labo/src/cli-refonte.ts` directement ne fait rien.
- **Chemins** : utiliser `C:/…` et non `/c/…` dans les arguments des commandes du labo.
- **Arrêt pour mémoire basse** : Claude Code peut arrêter une tâche de fond quand la mémoire manque. Ne pas la relancer sans que l'auteur le demande.
