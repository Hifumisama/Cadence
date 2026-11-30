# I — Open H3 IR : ce qu'il faut reprendre avant de le retirer

29 novembre 2026. Lecture seule : paquet `open-h3-ir` 0.4.1 installé dans `.venv-h3ir` (non exécuté), `lib/h3ir/**`, `scripts/h3ir/compiler.py`, `worker/h3ir.ts`, skills `traduction-intent` et `retouche-prompt`, ADR 0001. Ni GPU ni LLM.

**Étiquettes** : [CODE] lu · [NOTE] rapporté par un ADR ou un commentaire, non rejoué · [HYPOTHÈSE].
**Abréviation** : `P/` = `.venv-h3ir/Lib/site-packages/h3ir/`.

## 0. En une phrase

Open H3 IR est **un rédacteur LLM unique**, encadré par deux choses :
- un **catalogue d'environ 115 règles** dont la plupart décrivent le format MiniMax H3 ;
- une **boucle de correction qui ne renvoie au modèle que des erreurs certaines**.

Sa valeur tient à quatre ingrédients séparables :
1. la consigne de réalisation du rédacteur ;
2. les fiches visuelles tirées des images ;
3. les règles de format avec réparation mécanique ;
4. la règle de proportionnalité (ne rien ajouter qui n'a pas été demandé).

Seul le premier est une décision de réalisation. Les trois autres se reprennent sans dépendre du paquet.

## 1. La chaîne réellement exécutée par Cadence

| # | Étape | Nature | Preuve |
|---|---|---|---|
| 0 | `briefDepuisPlan` construit le `BriefIn` (voir le détail sous ce tableau) | code Cadence | `lib/h3ir/brief.ts:143-222` |
| 1 | `traduction-intent` traduit l'intention en anglais, une fois | LLM Cadence, température 0,1 | `worker/h3ir.ts:8-14`, `:114` |
| 2 | `compiler.py` appelle `POST /v1/briefs` en mémoire (`TestClient`) | pont | `scripts/h3ir/compiler.py:1-50` |
| 3 | `check_request`, `check_capacity`, `measure_assets` : refus avant tout appel | code | `P/compile.py:272-277` |
| 4 | **`analyse_all`** : un appel vision par image donne une fiche JSON (sujets avec `attributes` et `pose`, environnement, lumière, palette, cadrage, style, texte visible, planche de référence oui/non) ; cache par empreinte du fichier | LLM vision | `P/analyse.py:1-11`, consigne `IMAGE_INSTRUCTIONS` `:105-150`, `P/compile.py:281` |
| 5 | `infer_mode` (Cadence exige `ref2va`) | code, LLM possible | `P/compile.py:286`, `lib/h3ir/compiler.ts:172` |
| 6 | **Licence et style** : l'image de référence gouverne tout attribut que la demande ne précise pas explicitement ; un adjectif vague (« anime style ») ne suffit pas | code | `P/licence.py:1-30`, `P/style.py:1-12`, `P/compile.py:313-321` |
| 7 | **Brouillon déterministe** : un brief complet et valide sans LLM, qui sert de plancher et de repli | code | `P/draft.py:1-20`, `P/compile.py:351-368` |
| 8 | **Rédaction** (`write_first`, chemin par défaut) : **un seul appel** reçoit le guide officiel complet, la consigne `compose.v2.txt`, les fiches, les étiquettes, les rôles, les deux premières images et la portée de créativité | LLM, sans réflexion | `P/compile.py:417-452`, `P/prompts/compose.v2.txt` |
| 9 | **Réparation mécanique** : tout ce qui a une seule bonne réponse est recalculé et réécrit dans le texte | code | `P/repair.py:1-20`, fonctions `:81-540` |
| 10 | **Validation** : `validate()` | code | `P/validate.py:361` |
| 11 | **Boucle de correction** : 2 tours au plus, **erreurs seulement** (`fix_with_findings`) ; une règle qui survit est notée « message peut-être faux » (X14) | LLM + code | `P/compile.py:47` (`MAX_FIX_ROUNDS = 2`), `:475-520` |
| 12 | Encore invalide : **repli sur le brouillon** (`degraded`) | code | `P/compile.py:527-539` |
| 13 | Cadence refuse le brouillon de repli et relance avec la graine +1, 3 essais au plus | code Cadence | `lib/h3ir/compiler.ts:166-230` |
| 14 | Application : la section musique est remplacée par celle du brief | code Cadence | `lib/agents/appliers/sheet.ts:111-116`, `lib/h3ir/music.ts` |

**Le `BriefIn` (étape 0)** contient :
- l'intention : narration + ambiance de la scène ;
- les assets : chemin, rôle selon le type, note « nom — description » ;
- la durée et 0,4 MP ;
- les répliques ;
- éventuellement un nombre de prises imposé et `extreme` ;
- `effort: "standard"` et la graine.

**Réflexion.** Elle est coupée partout : `effort: "standard"` met `thinking_prose` à faux (`P/service.py:645`), et `H3IR_LLM_THINKING` n'est pas posé (`P/config.py:75`). Le chemin « additif » (plan de prises, feuille de temps, prose par prise : `P/compile.py:563-670`) **n'est pas utilisé par Cadence**.

Coût [NOTE, BACKLOG] : 92 % des fiches en un essai, 87 s en moyenne. D'après une autre note, ce serait 20 à 26 s depuis un réglage du modèle de vision.

## 2. Ce qui fait gagner Open H3 IR contre le « LLM seul » (ADR 0001, banc A)

Le bras « LLM seul » avait le même modèle, les mêmes images et le guide `ref-en.txt`, sans règles ni contrôles. Il a perdu 4 fois sur 4 [NOTE, votes non retrouvés sur disque]. Les défauts relevés et la règle qui les empêche côté Open H3 IR :

| Défaut du « LLM seul » | Règle qui l'empêche |
|---|---|
| Duplication et incohérence d'actions | R17 « la coupe n'apporte rien de nouveau » ; la consigne « chaque prise a un autre rôle » |
| Voix mal retranscrites | D4 répliques mot pour mot, D10 réplique dupliquée, D3/D8 numérotation des locuteurs, D11-D13 coupe dans une réplique |
| Bruitage incohérent | A1-A3, et la consigne « donner au son une forme dans le temps » |
| Glissade moins nette | vocabulaire de caméra fermé (P5/P8) ; consigne « attacher le mouvement à ce qu'il révèle » |

Le gain ne vient donc **pas d'une vision de réalisation**. Il vient de trois choses :
- une **consigne de métier courte** (`compose.v2.txt`, environ 70 lignes après le guide) ;
- des **contraintes vérifiées** ;
- des **fiches observées** sur les images.

[HYPOTHÈSE, la plus probable au vu du code]

## 3. Catalogue des contrôles (`validate.py`, 1 886 lignes)

Gravités relevées dans le code : 81 ERROR, 26 WARN, 4 INFO (`P/validate.py:1-10`). Seules les ERROR repartent au modèle (`P/compile.py:479-485`) : c'est la règle « le certain bloque, le jugement informe » que l'audit recommande à Cadence.

**Destinations** : **T** = traducteur moteur de Cadence (code + skill) · **R** = mission de réalisation (indépendante du moteur) · **F** = garde-fou de fidélité, dans le code de Cadence en amont ou aval · **×** = inutile pour Cadence (modes non employés).

### (a) Format MiniMax H3, propre au moteur → T

| Famille | Règles | Contenu | Dest. |
|---|---|---|---|
| Structure | S1-S5, S9 | 6 sections, ordre, pas de préambule ni de bloc de code, aucune section vide | T, code + réparation |
| Ligne d'instruction | I1-I3 | ligne exacte en tête selon le mode | T, réparation |
| Étiquettes | L1-L6, R19 | `<Picture N>`/`<Subject N>` déclarés, utilisés, fermés ; jamais un nom nu | T, code |
| Type de tâche | M1-M4, M9, M16 | préfixe `[reference generation]` dérivé du câblage | T, réparation |
| Analyse de conservation | R1-R3, R4, R9, R10, R24, R25, R28-R30 | `<Label> (appears in [Shot N]): marker - note`, marqueurs fermés, pas de locuteur, rôles « style » ou « storyboard » non cités comme contenu | T |
| Minutage | T1-T9 | `[Shot N]`, `At mm:ss.mmm`, croissant, dans la durée, premier à 0 | T, réparation (`_fix_timestamps`) |
| Grille | T7, T10 | durée alignée sur 17k+5 images à 24 i/s ; bande d'entraînement en simple information | T (déjà dans `lib/renders/image-grid.ts`) |
| Caméra | P4, P5, P5b, P8, R18 | caméra toujours dite, vocabulaire **fermé** de 20 mouvements, amplitude `small/large`, vitesse `slow/fast`, jamais en en-tête | T (le vocabulaire est celui sur lequel H3 a été entraîné) |
| Phrase de coupe | P7 (WARN) | 5 formules fermées | T |
| Style d'ouverture | P1, R16 | une ou deux phrases de style avant `[Shot 1]` | T ; le **contenu** du style vient de R |
| Répliques, forme | D1-D3, D5, D8, D9, D11, D12 | `<d>[Langue] …</d>`, `(S1)`, `<scenetrans>`, clause « sans mouvement des lèvres » pour la voix off | T |
| Sons | A3 | les répliques seulement dans la description | T |
| Hygiène | H1, H3, G1 | caractères qui changent le découpage en jetons, bande de jetons, raisonnement qui fuit | T |
| Modes non employés | M5-M15, R6-R8, R21-R27, R31, R32, A6, D14-D16, W2-W4 | montage vidéo, continuation, réutilisation audio, LoRA, ancres de première/dernière image | × (un sous-ensemble serait à reprendre si un mode servait un jour) |

### (b) Bonne réalisation et cohérence, indépendantes du moteur → R

| Règle | Contenu | Dest. |
|---|---|---|
| T12 (ERROR) | une prise dure au moins 1,2 s | R (plancher de découpage) ; T le vérifie |
| R17 (WARN) | une coupe doit apporter une information nouvelle (sujet, espace, état, point de vue, temps) | R |
| R20 (ERROR) | mouvement de caméra contradictoire avec sa description | T (cohérence du texte) |
| P4 (motif) | une caméra non dite laisse H3 dériver | R décide une intention de caméra par prise ; T l'exprime |
| R12, R13, R14 (WARN) | pose prise pour l'identité, artefact de planche de référence, attribut déduit | conception artistique (les fiches d'identité de Cadence) |
| R15 (WARN) | tenue à redire à chaque prise où le sujet apparaît | T (dérive propre au moteur), à partir des traits retenus |
| A1, A2, A7, A5, A8 | longueur du paysage sonore, pas de redite avec l'image, musique décrite par instruments et tempo, pas par des mots d'humeur | R pour l'intention sonore ; T pour la formulation |
| P2, P3 (WARN) | longueur de 300 à 500 mots | T, simple information |
| G2 (WARN) | le modèle qui se raconte lui-même | T |

### (c) Fidélité à l'intention → F

| Règle | Contenu | Dest. |
|---|---|---|
| D4, D10, D13 (ERROR) | réplique de l'auteur **mot pour mot**, dite une seule fois, coupée seulement sur une coupe | F, dans le code de T (déjà approché par Cadence : `verifierRetouche`, `conserverConsigneAuteur`) |
| Q1, Q2 (ERROR) | rien d'interdit ; pas de parole, de musique ou de texte à l'écran **ajoutés** sans autorisation | F. Avec une réalisation en amont, la règle devient stricte : **le traducteur n'ajoute rien** qui n'est pas dans son entrée |
| Q3 (ERROR) | un temps fort doit vraiment pousser la caméra au maximum | R (le temps fort devient une décision de réalisation), contrôle dans T |
| A4 (ERROR) | musique `N/A` si aucune n'est demandée | F (Cadence la remplace déjà par le code) |
| H2, T11, R11 | texte à l'écran entre guillemets ; nombre de prises imposé respecté ; portée citée | F |
| Licence et style (S6, S7) | la référence gouverne ce que la demande ne dit pas explicitement ; une contradiction est **signalée**, jamais résolue en silence | F + conception artistique : c'est la règle de primauté des sources de l'audit (02 §4) |

## 4. Les décisions de réalisation qu'il prend aujourd'hui

Décidées par l'appel de rédaction, plan par plan :
- le **nombre de prises** et les **instants de coupe**, sauf nombre imposé ;
- le **rôle** de chaque prise et sa **valeur de plan** ;
- le **mouvement de caméra** (type, amplitude, vitesse) ;
- la **gestuelle** (« ce qui bouge, pas ce qu'il ressent ») ;
- la **lumière et l'environnement** décrits ;
- le **paysage sonore** et la musique (remplacée ensuite par Cadence) ;
- la **phrase de style**, contrainte par le style observé sur les images.

[CODE] `P/prompts/compose.v2.txt`, partie après `=== END SPECIFICATION ===`.

**Entrées réelles** :
- l'intention traduite (narration + ambiance de la scène) ;
- la note de chaque asset ;
- les fiches vision ;
- **deux images au plus vues directement** (`P/compile.py:421-422`) ;
- les répliques ;
- la durée, le temps fort, la graine.

**Absents** : film, scène voisine, plan précédent, liaison `suite`, clause de style du projet [CODE, `lib/h3ir/brief.ts:186-212`]. C'est la cause probable des raccords non tenus et des styles qui dérivent d'une fiche à l'autre (preuves F).

## 5. Ce qu'un adaptateur MiniMax H3 de Cadence doit produire

Le format, d'après `P/prompts/ref-en.txt` et `compose.v2.txt` :

1. **Six sections en anglais, dans l'ordre** : `subject_definitions`, `summary`, `retention_analysis`, `detailed_description`, `overall_soundscape`, `non_diegetic_music`.
2. **`subject_definitions`** : une ligne par sujet, `<Subject N> is the … in <Picture M>, …`, avec les traits d'identité seulement (la pose est exclue).
3. **`summary`** : il commence par `[reference generation]`, sans introduire d'étiquette nouvelle.
4. **`retention_analysis`** : une ligne par étiquette, `<Label> (appears in [Shot N]): fully_preserved|partially_preserved|attribute_transfer|weak_reference - note.`
5. **`detailed_description`** :
   - une ligne de style d'abord ;
   - puis `[Shot 1]` ;
   - chaque coupe suivante commence par `At mm:ss.mmm,` et une des 5 phrases de coupe ;
   - caméra tissée dans la phrase, dans le vocabulaire fermé ;
   - répliques en `<d>[French] …</d>` avec `(S1)` ;
   - `<scenetrans>` aux deux bouts d'une réplique coupée ;
   - guillemets droits seulement pour un texte visible à l'écran ;
   - 300 à 500 mots en général.
6. **`overall_soundscape`** : le son physique continu, sans répliques.
7. **`non_diegetic_music`** : instruments, tempo, évolution dans le temps, ou exactement `N/A`.
8. **Contraintes mécaniques** :
   - durée sur la grille 17k+5 ;
   - prise d'au moins 1,2 s ;
   - au plus 6 images (limite Cadence) ;
   - aucun caractère Unicode piégeux ;
   - aucune balise de raisonnement.
9. **Côté Cadence, déjà en place** : `plan_prompt_sections` (stockage), `assemblerPrompt`, le câblage des `<Picture N>` sur les emplacements du graphe ComfyUI, `retouche-prompt` (retouche minimale d'un prompt qui marche), `verifierRetouche`.

## 6. Ce qu'il faudrait pour l'égaler, et le risque principal

**Partage proposé** :

- **Mission de réalisation** (LLM Cadence, indépendante du moteur). À l'échelle de la scène, elle voit le film, les plans voisins et les états. Elle produit, par clip :
  - les prises, leur rôle, leur durée et le motif de chaque coupe ;
  - la valeur de plan et l'intention de caméra en vocabulaire de cinéma (« se rapproche lentement, révèle le visage ») ;
  - la gestuelle observable ;
  - l'intention sonore.

  Elle reprend la **consigne de métier** de `compose.v2.txt` (une prise par mouvement continu, chaque coupe a un rôle propre, caméra liée à ce qu'elle révèle, gestuelle par le corps, son qui a une forme dans le temps) et les règles R17 et T12 (plancher de 1,2 s).
- **Traducteur MiniMax H3** (skill court + code). Il écrit **en prose**, pas par gabarit, et ne décide rien. Le paquet l'a mesuré : un gabarit qui insère la phrase de caméra a perdu contre une écriture libre (`P/repair.py:1-20`).
  - Il reçoit la réalisation, les identités (fiches de Cadence), les références, les répliques, la musique décidée et la ligne de style.
  - Le **code** porte les règles (a) et (c) utiles au seul mode `ref2va`, soit environ 45 règles. Il porte aussi les réparations mécaniques (étiquettes, minutage, marqueurs, locuteurs, Unicode, sections) et la boucle « erreurs seulement, 2 tours ».
  - En cas d'échec : un échec explicite, pas de brouillon de repli.
- **Fiches visuelles** : une observation de l'image adoptée, avec la séparation identité / pose, calculée une fois par image (`fichier_at`) et rattachée à l'asset. Cela rend l'identité observée **indépendante du moteur**, ce qui va dans le sens de R06.
- **Règle de primauté** : la référence adoptée gouverne ce que l'intention ne dit pas explicitement ; une contradiction est signalée (licence.py → règle 02 §4 de l'audit).

**Ce qu'on peut reprendre légalement** : le paquet est sous **Apache-2.0** (`open_h3_ir-0.4.1.dist-info`, LICENSE, NOTICE, © 2026 Ruashots). Porter ses règles et ses consignes est permis, en conservant la mention d'attribution. Deux points d'attention :
- `ref-en.txt` reproduit le guide publié par MiniMax ; sa licence propre n'est pas indiquée dans le paquet [HYPOTHÈSE : garder une copie de référence dans le dépôt de Cadence, comme le faisait `docs/references/h3-guide-fullref.md`, cité par `lib/clips/prompt.ts:4`] ;
- le NOTICE rappelle que MiniMax H3 relève de sa propre licence communautaire (restriction territoriale, attribution dans l'interface en usage commercial), indépendamment du compilateur.

**Option transitoire** : garder `validate.py` du paquet comme **outil de mesure** du format, et seulement pour le banc, hors production. Il ne prend aucune décision et dirait objectivement si le traducteur de Cadence produit un format conforme.

**Risque principal de régression** : perdre la **conformité fine du format** (répliques mot pour mot, vocabulaire de caméra fermé, minutage, étiquettes) que 81 règles et une boucle de correction garantissent aujourd'hui. Ce sont exactement les défauts qui ont fait perdre le « LLM seul » 4 fois sur 4.

**Second risque** : la **latence**, avec un appel de réalisation en plus par scène et un appel de vision par image nouvelle.

**Troisième risque** : la réalisation en amont pourrait **décrire au lieu de diriger**. La consigne de métier doit passer telle quelle dans la mission de réalisation.

## 7. Banc minimal proposé

**Question** : « réalisation Cadence + traducteur Cadence » égale-t-il ou dépasse-t-il Open H3 IR, et si non, est-ce la réalisation ou la traduction qui perd ?

**Corpus** : 2 scènes de 3 clips **liés** (dont au moins un `suite` et une réplique), tirés du film 264 et d'Irina (269), soit 6 clips. Même graine vidéo par clip pour tous les bras.

| Bras | Réalisation | Traduction | Rôle |
|---|---|---|---|
| A | aucune (plan par plan) | Open H3 IR (`main`) | référence |
| B | mission Cadence (scène) | traducteur Cadence | candidat |
| C (diagnostic, facultatif) | mission Cadence | Open H3 IR (la réalisation passe en intention) | isole l'effet de la réalisation de celui de la traduction |

**Mesures** :
1. **Automatiques**, sans GPU :
   - règles ERROR du format (la `validate()` du paquet comme instrument) ;
   - répliques mot pour mot ;
   - tours de correction ;
   - durée de fiche ;
   - jetons.
2. **Auteur** :
   - vidéos à l'aveugle, chaque **scène jouée en séquence**, A contre B (puis C) ;
   - une seule question : « laquelle garderais-tu ? », avec égalité, aucune, ou je passe ;
   - votes écrits sur disque.

**Budget estimé** : 6 clips × 2 bras = 12 rendus, soit environ 36 min de GPU à la médiane de 3 min. Le bras C ajoute 6 rendus, soit environ 18 min.

**Règle de décision, écrite avant de lancer** :

| Résultat | Suite |
|---|---|
| B ≥ A sur au moins 1 scène sur 2, sans erreur de format | retrait d'Open H3 IR confirmé |
| B < A et C ≥ A | la réalisation est bonne, le traducteur est à reprendre (porter davantage de règles et de consignes) |
| B < A et C < A | la réalisation en amont dessert le rendu ; revoir sa forme avant tout retrait |
| Deux tours sans écart | B est retenu, puisque le retrait est l'orientation voulue et qu'il n'y a pas de perte mesurée |

## 8. Limites

- Paquet lu, pas exécuté.
- Les gravités sont extraites par motif : quelques règles à gravité variable peuvent être mal classées.
- Le nombre de règles utiles au seul mode `ref2va` (environ 45) est une estimation de lecture.
- Les votes du banc A de l'ADR 0001 n'ont pas été retrouvés sur disque (preuves G).
