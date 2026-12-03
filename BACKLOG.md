# Backlog Cadence

Un entonnoir : **Idées → Prochain → En cours**. Une idée qui arrive pendant un chantier va dans « Idées » en une ligne, sans être codée ni discutée. Le tri a lieu le dimanche ou entre deux chantiers. Le détail de ce qui est fait vit dans git (`git log`), pas ici.

Risque : **faible** / **moyen** (creuser le besoin avant de coder) / **haut** (argumentaire et preuves).

## En cours (1 au plus)
Chaque chantier a sa fiche : problème · réussi si… · on arrête si… · budget (soirées) · étape 1 testable en vrai.

- **La matière première, à commencer par le pitch** (moyen). Branche `essai-pitch-a-trous` : le pitch est la dernière étape de `/nouveau` (proposé ou écrit à la main, retouché dans le texte ou sur demande), puis sert de base à l'entretien ; skill `pitch`, modèle `qwen3.8-27b-swift1.5-mtp-thinking-m`, écrit par le worker.
  - Décidé le 2026-12-01 : les deux modes de création sont gardés, avec réflexion (40 à 75 s, suit mieux les consignes) et sans (2 à 4 s). Les retouches se font sans réflexion. Le pitch tient lieu de synopsis et dit la fin.
  - Écartés après essai : texte à trous, six lignes à valider.
  - Reste : un parcours complet en vrai (pitch, entretien, clap) ; juger les histoires (encore inégales, surtout comédie et film long).
- **Formulaire test : de l'idée à la production sans entretien** (moyen, branche `formulaire-test`, plan dans `.scratch/formulaire-test/`). Lot 1 codé le 2026-12-03 : `/nouveau` mène au formulaire (pitch avec format, genre, ton et titre ; puis style), brouillon serveur (table `formulaires`, migration 0090) dès la validation du pitch, reprise depuis la carte du projet. L'entretien reste intact sur `/nouveau/entretien`. Pas encore vu en vrai ; les étapes suivantes sont annoncées. Lot 2 codé le 2026-12-03 : étape Personnages (bloc de cartes commun : écriture automatique, retouche à la main ou sur demande d'une carte ou de toute la distribution, ajout, retrait, héros, retour en arrière ; skill `form-cast` ; âge facultatif, taille, armes et pouvoirs au brief ; une seule recherche nom ↔ asset, libellé puis code), sans asset ni image (lot 3) ; constats 3, 6 et 9 de la revue du lot 1 traités. À tester par l'auteur (rapport `report-lot-02.md`). Correctifs des autres constats et lot 3 codés ensuite : registre vivant et images dessinées pendant le formulaire (tous les prompts, puis toutes les images ; bascule texte ↔ ComfyUI sur la carte graphique) ; jamais joués avec le modèle ni ComfyUI (rapport `report-lot-03.md`). Lot 5 codé le 2026-12-03 : étape Séquence (scénario d'actions visibles coupé en morceaux de 4 à 10 s, retouche à la main de tout, limites de morceaux déplaçables, consigne par morceau, « qu'est-ce qu'on change ? » sur des morceaux cochés ou sur tout ; skill `form-sequence`, contrôles par le code, conversion vers les descriptions de plans pour le clap) ; aucun appel au modèle encore (rapport `report-lot-05.md`). Lot 5 fusionné, puis les deux défauts de code du premier essai réel du texte (`test-gpu-01.md`) corrigés : « Ajouts de l'IA » perdus à la retouche, champs d'une carte contradictoires ; qualité des pitchs jugée suffisante pour l'instant (2026-12-03). Lot 4 codé ensuite : étape Décors (4 cartes au plus : nom, apparence, lumière, repères ; skill `form-sets` ; `reperes` ajouté aux lieux du brief, le premier fait le gros plan de la planche), assets et images par la chaîne du lot 3, placée avant la séquence, qui attend désormais des décors validés ; aucun appel au modèle ni à ComfyUI (rapport `report-lot-04.md`). Lot 6 (clap minimal) codé le 2026-12-03 : étape « Relecture et clap » (étapes validées ou manquantes, titre, affiche, images, repères), brief écrit depuis les documents validés, clap sans appel au modèle (scènes et plans écrits depuis la séquence, références des personnages présents et du décor, formulaire fermé, arrivée au tournage) ; les images en route continuent après le clap ; jamais vu dans un navigateur (rapport `report-lot-06.md`). Le lot 8 ajoute l’étape Objets et effets après la séquence. Le repérage sur la séquence validée propose jusqu’à six cartes avec leurs morceaux et signale les cartes inutilisées. Une image de figurants variés si des morceaux en montrent. Le clap remplit les éléments du brief et les références des plans, avec une influence faible pour les effets (rapport `report-lot-08.md`). Le lot 9 ajoute la direction musicale bilingue, son intention de mix et la relecture volontaire de la séquence avant le clap (rapport `report-lot-09.md`).
  - Le lot 10 affiche les éléments à revoir après une modification du formulaire. L’auteur peut garder chaque élément ou demander sa réécriture ciblée, avec retour à la version précédente. La liste est visible au clap et le clap reste disponible. La recouture reste reportée.
  - Les correctifs du deuxième essai GPU couvrent la reprise des rendus identifiés, les portraits fondés sur la seule carte et les élisions de « que » et « de » après un renommage. La bascule vers le texte attend deux confirmations de la file ComfyUI. Les résultats visuels et la libération mesurée de la VRAM restent à vérifier sur la carte. La page du formulaire, qui répondait 500, est réparée. Rien du lot 10 n’a encore été joué avec le modèle ni vu en usage. Voir `.scratch/formulaire-test/report-lot-10.md`.
  - Correctifs de la revue finale (2026-12-03) : un service GPU absent ne bloque plus le worker, marques des objets et effets corrigées, alerte au-delà de six références, déplacement d’une action entre scènes. Rien de vu en usage. Voir `.scratch/formulaire-test/report-correctifs-finaux.md`.
  - Passage réel 3 jusqu’aux fiches de clip (`test-gpu-03.md`), puis correctifs (2026-12-03) : noms des personnages liés à leurs images dans le brief Open H3 IR (« Margot au banc » mélangée), nombre de morceaux attendu envoyé à l’écriture de la séquence, effets gardés en référence faible, anciennes images plus « À refaire ». Rien rejoué avec le modèle ; **recompiler la fiche 60 avant un rendu**. À décider : effets envoyés en `style` (ils perdent leur matière), détachement manuel écrasé par « Rechercher dans la séquence ». Voir `.scratch/formulaire-test/report-correctifs-essai-3.md`.

## Prochain (3 au plus)
1. **Leçons du film 264 pour le scénariste et le scénario** (moyen). Le film le plus abouti ; plans 1 à 5 sans retouche. À traduire en règles :
   - un moment a de la substance : une action au résultat visible, puis une révélation (plans 6-7) ;
   - raccords : un court passage entre deux lieux, une action continue passe en `suite` (8→9) ;
   - pas d'effet visuel gratuit (plan 10) ;
   - le résultat d'une action importante se décide dans l'entretien et se construit sur plusieurs plans (la fresque) ;
   - le titre se raccorde à l'avant-dernier plan, jamais un plan isolé (plan 12).
   - Avec les retours T20-T23 : questions « X ou Y » en réponses rapides ; carte palette dès qu'une tenue ou un décor n'a pas ses couleurs.
2. **Affiche** (faible) : passer le décor principal en 2ᵉ source. Le titre mal écrit (« Pieé ») venait de Qwen : revoir avec H3 Image, qui écrit le texte proprement, avant de le poser par l'app.
3. **Phase 6 du projet 259** : rejouer un projet complet de bout en bout après les phases 1 à 5.

## À valider par toi (codé, pas encore vu en vrai)
- **Retours de test de l'entretien, 2026-11-23** (branche `retours-entretien-2026-11-23`, 5 commits). Termes dans `GLOSSARY.md`. À vérifier dans un vrai entretien :
  - « Terminer l'entretien » quand l'essentiel manque : le scénariste complète-t-il vraiment tout, moments compris ?
  - la carte synopsis arrive en premier (3 à 5 phrases sans la fin) ; ensuite, ton → héros → basculement → moments → fin : plus de fin demandée d'emblée ;
  - ton des relances : plus de « il manque », « il faut » ni de question reposée ;
  - la carte « changement de direction » ne sort que sur une vraie contradiction, avec deux boutons ;
  - polices (échelle `--cn-echelle: 1.12` dans `conception.css`, à régler d'un chiffre) et carte de questions qui défile en elle-même, saisie toujours visible.
  - Limite connue : un premier message très complet peut encore remplir la fiche sans carte synopsis (l'ordre guide le scénariste, il ne bloque pas la clôture).
- **Refonte de la conception** : tests T16 à T23. Jamais vu en vrai : la carte de questions (le scénariste a posé des questions ouvertes à ces tours). Une fois, la page ne s'est pas rafraîchie seule en fin de tour.
- **Machine à états de revue** (31b0cee) : un projet créé par l'installateur et un « Itérer » sur un clip. Ensuite, supprimer la colonne `coche` (faible).

## Bouche-trous (moins de 30 min, pour les attentes de rendu)
- **Linter** : le script `lint` (`next lint`) a été retiré, il ne pouvait pas marcher (aucun ESLint, aucune config). Ajouter ESLint est une dépendance à valider (voir « Bibliothèque ou code maison » dans CLAUDE.md).
- Regénérer les assets repassés « sans image » (projets 208 et 210, en local).
- Affichage des dialogues en “ ” dans les vignettes et le tiroir (affichage seulement ; changer le stockage = haut risque).

## Idées (boîte de réception, non triées)
- **Retours UX de la conception, 2026-11-24** : 7 tickets dans `.scratch/conception-ux/issues/`. 5 prêts à coder, petits et sans risque (largeur pleine, étape Durée allégée, bouton Retour, glissière cliquable, étape Langue allégée). Le ticket 07 (mise en scène) est clos par l'ADR `docs/adr/0001-open-h3-ir-garde-style-retire.md` : Open H3 IR gardé, style de mise en scène retiré, créativité réduite à un « temps fort » par plan. 06 (styles graphiques) reste à griller.
- Rejouer avec H3 Image les cas « ne pas éditer » hérités de Qwen (absence, changement de point de vue) : H3 reconstruit une scène autour d'une référence.
- Carte d'un monde inventé : la règle « aucun texte » venait des lettres illisibles de Krea ; H3 écrit proprement.

## À décider avec toi
- **Limite de 3 personnages qui parlent par plan** (`scenario-episode`, `scenario-scene`) : garder, relever ou retirer, maintenant que les voix n'existent plus. Ni le paquet ni le guide H3 n'imposent de limite.
- **Relecture du scénario** : chantier à part entière (3 propositions appliquées sur 9). À cadrer avant toute décision.

## Plus tard
- **Qualité** (haut, preuves et jugement de l'utilisateur) : densité d'information par durée de plan ; template de prompt pour les références de décor (plusieurs vues) ; prompts d'assets (guides H3 Image) ; quantité de dialogue par clip (GPU).
- **Réflexion approfondie à la création** (moyen, GPU) : tester d'abord `enable_thinking: true` sur UNE scène, puis option par création et `max_tokens` relevé.
- **Éditeur de répliques** (locuteur, texte, ordre, voix off). Une réplique Open H3 IR = `{text, language, speaker_hint, voiceover}`, sans repère de temps.
- **Temps estimé du squelette** de la création (demande les mesures du journal worker).
- **Bugs à reproduire** : états non rechargés (montage), dialogues mal pris en compte, navigation pendant une création inachevée.
- **Fidélité par référence** (`plan_refs.retention`) choisie dans les cases de références : décrire une variante au lieu de créer un asset. Moyen (jugement visuel).
- **Rework des skills** : retirer `references-plan`, fusionner `accroche-scenariste` dans `conversation-agent`, `scenario-scene` avec `scenario-episode` (banc d'abord), alléger les SKILL.md (162 Ko).
- **Recréation des docs** : 6 pages courtes. À trancher avant : « une seule tâche GPU à la fois » contredite dans le code ; VID_REF2VA ou chaîne en trois étapes ; « plan » ou « clip ».
- **Tests e2e**.

## Feuille de route : chantiers futurs (ne pas lancer sans demande)
Chacun se cadre avec l'utilisateur avant de coder (risque classé à ce moment-là).
- **Musique avec YuE2** : partition ABC, skill `yue2-music`, montage figé puis musique calée sur les durées ; carte musique de l'entretien (maquette C5). Poids CC BY-NC : pas d'usage commercial.
- **Films longs découpés en séquences** d'environ 1 min (jauge de matière et « Propose-moi la suite » par séquence).
- **« Et si… »** (maquette C6) : enrichissements à cocher proposés par le scénariste.
- **Vignette d'ambiance** (maquette C8) : une image brouillon d'un lieu pendant l'entretien (GPU, touche au storyboard).
- **Storyboard (animatic)** : une image par plan ou par prise, vue Lecture.
- **Densité de découpage par plan** donnée par le scénario (T15 : le nombre de prises suit l'intensité).
- **Latents et chaîne de plans** (machine distante).
- **Banc de skills** : scènes types, un banc par skill, audit de pertinence.
- **Bouton « vérifier le GPU »** dans l'interface.

## Repères (ce qu'on a mesuré, à ne pas refaire)
- **Prod** : un push sur `main` redémarre la prod via Watchtower ; l'arrêter avant de pousser quand une migration de données se fait à la main.
- **Open H3 IR** : 1 traduction + 1 à 3 essais de compilation ; 92 % des fiches en un essai, 87 s en moyenne (81 compilations).
- **Rythme** (13/11, 25 projets) : le rythme demandé ne change pas la durée des plans ; d'où son retrait de l'assistant.
- **Temps de préparation** : aucune formule (3 à 16 min pour 1 min de film) ; le clap donne les quartiles des 12 dernières.
- **Bancs du 17/11** : « extreme » donne la caméra cache-misère (« Équilibrée » recommandée) ; une musique sur des plans liés reste continue grâce au latent ; le nombre de prises se règle selon l'intensité.
- **Images en MiniMax H3 Image** (validé le 2026-11-23) : génération, retouche avec et sans images jointes, affiche 2:3 et vidéo avec l'encodeur `int8_convrot`, tous corrects. Dessin à 16 MP (en dessous l'image n'est pas propre), ~1 min par image.
- **Guillemets « »** : fonctionnels (4 regex et les skills `scenario-*`), H3 ne les reçoit jamais.

## Gardé après examen
- **Repli LLM `references-plan`** (2026-11-13) : 1 appel utile, coût faible. À réévaluer si l'usage reste à zéro.

## Refusé, avec la raison
- **Vue SQL `v_taches`** : la complexité de `listerTaches` est dans les mappeurs par type, les lots et la fenêtre de création, pas dans les 6 requêtes.
- **Séparer le dépôt en deux** : gain faible, coût de synchronisation élevé.
- **Tailwind, bibliothèques structurantes** (file de tâches, machine à états, zod sur les sorties LLM) : aucune ne remplace proprement l'existant.
- **Découpage technique du scénario** (banc du 2026-11-16, abandonné) : la prose actuelle gagne 3/3 en vidéo à l'aveugle ; le format en champs appauvrit l'écriture. Pistes non testées si le sujet revient : une vue dérivée de la prose (la lire, pas la contraindre), la liste de shots extraite de la fiche Open H3 IR pour relire avant de rendre. Essais dans `essais/decoupage/`.
