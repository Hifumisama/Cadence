# Backlog Cadence

Un entonnoir : **Idées → Prochain → En cours**. Une idée qui arrive pendant un chantier va dans « Idées » en une ligne, sans être codée ni discutée. Le tri a lieu le dimanche ou entre deux chantiers. Le détail de ce qui est fait vit dans git (`git log`), pas ici.

Risque : **faible** / **moyen** (creuser le besoin avant de coder) / **haut** (argumentaire et preuves).

## En cours (1 au plus)
Chaque chantier a sa fiche : problème · réussi si… · on arrête si… · budget (soirées) · étape 1 testable en vrai.

- **Chef opérateur** (haut, 2026-12-11) : ADR `docs/adr/0002-structure-en-amont-creation-libre.md` (accepté, option A : on garde l'amont de `main`, les rôles créatifs deviennent des missions texte → texte). Problème : le prompt vidéo passe par une traduction « fidèle » puis une boîte noire (Open H3 IR) ; personne ne fait de mise en scène. Réussi si, au banc à l'aveugle (mêmes plans, références et graines), les rendus du chef opérateur sont au moins aussi bons que ceux d'Open H3 IR à ton jugement. On arrête s'il reproduit les défauts du banc du 2026-11-24 (actions dupliquées, répliques mal retranscrites, son incohérent). Étape 1, faite : skill en option (`CADENCE_MOTEUR_FICHE=chef-operateur`) et banc sur le projet test « Le Duel des Cieux » (n° 82). **Le chef opérateur gagne 8 plans sur 8**, puis 3 à 0 au banc parlé (résultats dans l'ADR 0002). Étape 2, faite : le chef opérateur est le moteur par défaut, et Open H3 IR passe en repli (`CADENCE_MOTEUR_FICHE=h3ir`). À surveiller sur les vrais projets : d'autres styles, d'autres langues, la durée (17 à 102 s par plan). Les ateliers sur table v4 à v7 sont arrêtés (trace dans `.scratch/`).

## Prochain (3 au plus)
1. **Séquence, scénario et plans** (moyen à haut ; le plus important : tout cela règle le prompt vidéo, qui pèse bien plus que le reste). À cadrer avant de coder.
   - Revoir le lien scénario / séquence : la séquence validée couvre tout le film, fin comprise. Le traitement (découpage en scènes) a-t-il encore besoin d'un appel au modèle ?
   - Quelle forme de scénario Open H3 IR comprend le mieux. Le banc du 2026-11-16 (prose 3/3 contre un format en champs) ne tranche pas : d'après toi, il jugeait le texte comme un récit, pas comme un scénario filmable. À retester sur ce critère, surtout si le modèle vidéo garde le découpage.
   - Nombre de shots par plan : Open H3 IR plafonne à 4 (environ un par 3,4 s) tant que Cadence n'en impose pas ; jusqu'à 10 si imposé.
   - Leçons du film 264 (le plus abouti) :
      - un moment a de la substance : une action au résultat visible, puis une révélation (plans 6-7) ;
      - raccords : un court passage entre deux lieux, une action continue passe en `suite` (8→9) ;
      - pas d'effet visuel gratuit (plan 10) ;
      - le résultat d'une action importante se décide dans l'entretien et se construit sur plusieurs plans (la fresque) ;
      - le titre se raccorde à l'avant-dernier plan, jamais un plan isolé (plan 12).
      - Avec les retours T20-T23 : questions « X ou Y » en réponses rapides ; carte palette dès qu'une tenue ou un décor n'a pas ses couleurs.
2. **Fiches de référence d'assets** (moyen) : prompts des personnages et des décors. Cadrer ce qu'il faut à l'auteur (se représenter) et au modèle (informations visuelles et techniques précises).
   - Décidé : écrire le prompt de chaque asset dès la validation de sa fiche, un appel par asset, sans attendre la fin de l'entretien.
   - Nef de Sang (2026-12-08) : un modèle de planche par type, dont une vraie créature (le colosse, classé objet, a recopié sa petite ville) ; objets du personnage (même les pistolets) dessinés à part sur SA planche et déclarés `Subject` depuis la même image ; plan vu de dessus du décor envoyable en référence faible (`weak_reference`, rôle storyboard). Analyse : `.scratch/references/codex.md`.
   - Avis sur l'essai de planches (2026-12-08) : personnage = expressions beaucoup plus mesurées, proportions non écrasées, palette placée ailleurs, objets à part validés. Créature = face et dos seulement, pas de portrait, avec palette. Décor avec plan vu de dessus : validé. Palette en codes hexadécimaux : validée.
   - Style et affiches (2026-12-08, `.scratch/references/codex-style-affiche.md`) : le nom du style (Ghibli, Castlevania) disparaît des retouches et des prompts vidéo. Affiches : `GABARIT_AFFICHE` impose le même cadrage à tous les films ; titre absent sur 77 et 79 alors que le fichier `-titre` empêche l'application de l'ajouter. À faire : la promesse en une phrase, puis une famille de composition (échelle, figure-emblème, couverture de genre, ensemble, image à secret).
   - **Mission plutôt que procédure, 2026-12-09** (branche `essai-mission-planches`, kit dans `.scratch/mission-planches/`) : essai de planches libres (le modèle choisit ses études selon le sujet et l'usage dans le film), nourries par le formulaire. Décidé : planche avant scénario ; la planche validée met à jour la description canonique ; plus de gabarits par type ; texte seulement entre guillemets ; directions de style écrites à la main (ancre fixe par le code + direction traduite par le modèle). Essais du 2026-12-09 (9 planches, 2 tours, un test vidéo avec pouvoir de feu : il ne fuit pas dans les plans sans feu) jugés très bons. **Intégré sans interrupteur** (branche `essai-mission-planches`, à fusionner après un essai sur un film neuf) : `prompt-asset` conçoit la planche entière des personnages et décors, le code n'assemble plus rien (`sheet-templates.ts` supprimé), `directionArtistique` en entrée, signature seule en style d'image pour ces fiches, 16 directions écrites à la main dans `bibliotheque.json`, avertissement « référence nommée » retiré. **Fait ensuite** : à la validation d'une planche (bouton, validation en lot, téléversement), une tâche `decrit-asset` (skill `description-planche`, vision) réécrit la description canonique d'après l'image, seulement si l'image, la validation et la description n'ont pas bougé entre-temps ; l'affiche suit la même logique (le modèle écrit `scene` en prose libre, plus de zones fixes ni de `place`/`mise` ; le code garde références, « une seule figure », accroche et titre). **Rôle unique (2026-12-10)** : un test de l'utilisateur hors Cadence (prompt courte, style nommé) a donné une meilleure planche que celle de l'application : le skill `prompt-asset` empilait encore les anciennes règles sur la prompt « extrême » (longueur imposée, règle « jamais nommer le style », accessoires et effets à part). Skill repris de zéro depuis `mission.md` (rôle, entrées, libertés, cohérence ; plus de procédure), en un seul rôle de concept artist (personnage, décor, accessoire, effet, carte ; longueur libre, références nommées permises, mise à jour de prompt en ne changeant que le demandé) ; ne restent que le contrat (méthode imposée, sources `<Picture N>`, langues, remarques). Sanctuaire simulé : 63 s, ~280 mots. **Raisonnement par défaut pour `prompt-asset` (2026-12-10)** : sans raisonnement le modèle local s'en tenait au minimum (prompts de 1,5 Ko, une seule vue) ; avec, il compose la page (3,5 à 5 Ko, 60 à 90 s) ; plafond de sortie 24 000 jetons, `LLM_CORPS_PROMPT_ASSET` reprend la main. Images comparées dans `.scratch/mission-planches/sorties-neuf*`. **Affiche sans chaînes (2026-12-10)** : le modèle écrit toute l'image en prose (`scene`, références `<Picture N>` comprises) ; le code ne garde que l'accroche et le titre exacts, ajoutés à la fin (plus de famille, de sujets, de relations ni de phrase d'annonce). Simulée : 14 s, valide. **À faire** : alléger `guide-h3-image-edition.md` si l'édition bride ; **Reste** : essai sur un film neuf dans l'application (le modèle local suit-il les skills ? durée ?) ; affiche à juger à l'œil ; vidéo : le style de la planche (Persona 5) n'a pas été repris, normal pour une référence de sujet. Handoff : `.orca/drops/Cadence_Handoff_2026-12-09.md`. Ouvert, à part : Creative Partner et façon d'interagir avec l'auteur.
   - Ensuite : storyboard en cases (une image par case, planche pour l'auteur seulement), d'abord essayé sur un seul passage difficile.
   - À part, gratuit : `suite` seulement si le geste et la position continuent (14 sur 14 sur Nef de Sang).

## À valider par toi (codé, pas encore vu en vrai)
- **Préparation courte, 2026-12-09** (fusionnée) : plus de relecture ni d'inventaire ; le registre crée objets, effets et pouvoirs de l'entretien. À voir sur un film neuf : leurs images, le choix des références à « Générer la fiche », des scènes de plusieurs plans.
- **Affiche d'ensemble, 2026-12-09** : le modèle remplit des zones, le code assemble (jusqu'à trois personnages avec leurs planches, accroche, titre orné, bloc de crédits). À juger sur un film neuf : champs écrits par le modèle local, casse du titre, compositions autres qu'« ensemble » à la relance, film sans ou avec un seul personnage. Logo généré à part : abandonné pour l'instant.
- **Prompts d'image, 2026-12-08** (fusionné dans `scenario-filmable`) : planches assemblées par le code, créature à part, plan vu de dessus du décor, affiche « promesse » et titre en logo, nom et traits du style partout (vidéo comprise), `suite` seulement si le geste continue. À voir : un film neuf (le modèle local remplit-il les nouveaux champs ?), puis un plan vidéo (recopie des expressions, de la palette, du plan ?). Reste : essai du logo posé en seconde image.
- **Traitement à partir de 5 min** (au lieu de 1 min 30) : juger un film de 2 minutes écrit d'un seul tenant ; si c'est bon, supprimer le code du traitement.
  - Ensuite, à essayer avant de décider : se passer de l'inventaire (assets de l'entretien créés par le code, références choisies sans lui).
- **Moins d'attente à la préparation, 2026-12-08** (fusionné dans `scenario-filmable`) : le scénario s'ouvre après la relecture, les références se terminent derrière ; le prompt d'un personnage ou d'un décor s'écrit à la validation de sa fiche. À voir sur un entretien jusqu'au clap : l'encart « Le scénario est prêt », l'étape registre sans appel, la qualité des prompts écrits tôt. Jamais lancé contre la base ni le modèle.
- **Les moments de la séquence, 2026-12-08** (fusionné dans `scenario-filmable`, base à jour) : chaque plan garde le moment qu'il montre, chaque scène son lieu et son moment de la journée ; une scène par changement de lieu ou de moment. À voir sur un petit film neuf : les moments, la sobriété des actions, les en-têtes de scène.
  - Conséquence à juger : deux moments de la séquence ne partagent plus un plan.
  - Restes : lieu et moment de la journée ne se modifient pas à la main ; un film long (écrit par traitement) garde son nombre de scènes imposé ; migration écrite à la main (les instantanés Drizzle s'arrêtent à 0012).
- **Tournage avec scénario intégré, 2026-12-08** (branche `tournage-scenario`) : l'onglet Scénario disparaît, « Lire le scénario du film » est dans Tournage (film entier, une action par ligne, numéros et durées en marge), textes agrandis. À voir : le défilement vers une scène, la sélection d'un passage, le tiroir « Détails », la lisibilité.
- **Format scénario, 2026-12-08** (branche `scenario-filmable`) : `scenario-scene` (court) et `scenario-episode` écrivent actions et répliques dans l'ordre. Vu : duel rendu avec enchaînements, essai texte du port. À voir : un vrai projet de bout en bout, l'affichage des répliques dans le tiroir. Restes : ouvertures sans action, distances et contacts non tenus à l'image. Notes : `.scratch/skills/reprise.md`.
  - Ensuite, un étage à la fois : comparer Open H3 IR, un prompt écrit directement et le guide officiel MiniMax ; puis, si le placement reste mauvais, une image-clé (`.scratch/skills/codex-spatial.md`).
  - Démêler `scenario-episode` (moyen) : sortir insertion et correction dans un skill à part, avec sa propre sortie (le surplus est aujourd'hui jeté en silence).
- **Entretien fiable, 2026-12-04** (branche `entretien-fiable`, pas sur `main`). Parti d'un entretien observé tour par tour (fixture `lib/agents/fixtures/entretien-lion.json`). À vérifier dans un vrai entretien :
  - valider le synopsis n'ouvre pas de carte « changement de direction » et la fin déjà dite reste ; cliquer sur une carte n'en rouvre pas ;
  - les moments ne sont validés que par le bouton, un « ça me va » juste sous la carte, ou des moments écrits par toi ; la séquence garde ta fin ;
  - demander des idées n'est pas déléguer, ne ferme pas l'entretien, et la réponse porte sur la demande, avec questions groupées ou palettes ;
  - le nouveau schéma de `choix` passe la grammaire de llama.cpp (jamais essayé sur le serveur) ;
  - plus de consigne recrachée dans une réponse (cause de la coupure de la trace 485 : inconnue).
  - Limites connues : la délégation reste reconnue par expressions régulières ; « Prendre la nouvelle » remet à valider les sections dépendantes, pas leurs détails ; une fin seulement déléguée est redemandée après le synopsis.
  - À discuter ensuite (ADR) : fiches remplies au fil de l'entretien, étape de préparation en vue des assets, bouton « Revoir les étapes », rythme posé par défaut, contexte envoyé au modèle.
  - **Second lot** (après un deuxième entretien, fixture `entretien-duel.json`), à vérifier aussi : aucun champ de personnage ne s'efface ; cliquer un choix transmet sa description sans clore l'entretien ni supprimer personne ; pas de carte avant le premier synopsis validé, et rien d'autre sous une carte ; la fin n'est déléguée que si tu la cèdes ; décor et musique abordés avant la clôture (14 messages libèrent les détails, pas les essentiels) ; cartes palette ; séquence en « mais / donc », filmable, avec une fin concrète.
  - Restes connus : pas de question « lequel ? » sur des homonymes ou plusieurs décors ; délégations reconnues par listes de tournures ; points « peut attendre » de `.scratch/synopsis/review-lot2.md` ; saut de l'étape Scénario dans le ruban, non reproduit.
- **Mini fiche personnage et décor** (codé le 2026-12-05, essayé en vrai le 2026-12-06 sur un entretien complet : le modèle local sort bien des variantes valides, les séries et les retouches marchent ; corrigés : description coupée à 240 caractères, nom de variante qui remplaçait le nom du personnage, ruban sur « Clap » ; silhouettes réduites, jugées abstraites. **À revérifier** : question sur la tenue redemandée malgré la fiche validée (T14) ; décor renommé par le modèle (« Donjon Grille » devenu « Donjon-abîme »). **Évolution gardée** : aperçu image réel sur demande, pour la variante choisie seulement (GPU, en arrière-plan, remplace la silhouette). Panneau « Où on en est » (2026-12-07) vu et validé : l'ordre des sujets est le bon). À vérifier dans un entretien : le modèle local sort-il trois variantes valides (schéma jamais essayé sur llama.cpp, environ 1 200 jetons de plus par tour) ; l'écran, dont 390 px ; valider écrit la fiche et rien n'est redemandé ; « Plus tard », « D'autres variantes », « Modifier », retouche par le chat ; puis une planche de personnage et une de créature (GPU). Restes : « Autres personnages / Faire sa fiche » non porté ; une première fiche jamais affichée après deux échecs du modèle n'a pas de bouton ; écriture en base non couverte par un test ; retouches non validées perdues au rechargement. Maquette v7 : après le synopsis, une fiche à la fois, trois variantes, retouche par champ et par teinte (et par le chat, à valider), humanoïde ou créature, 3 fiches et 3 pouvoirs au plus, silhouettes dessinées par le code (repères, jamais des images ni des références ; utilisables en attente des vraies images avec la préparation en direct). Référence : https://claude.ai/artifact/5K47zmnLvob2NyyZDiX9LQ, sources dans `.scratch/synopsis/maquette/`.
- **Découpage en scènes** (2026-12-07) : un traitement qui perd des scènes ou des moments est renvoyé deux fois puis échoue au lieu de passer. Jamais essayé sur le serveur.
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
- **Étapes de la préparation à revoir** : « Structure » (aucun appel au modèle, on ne fait plus vraiment d'épisodes) ; « Inventaire » (le retirer ? chaque fiche de plan demanderait ses références, comme `references-plan` le fait déjà en cas de doute ; risque : doublons d'assets et images à faire au dernier moment). La relecture reste.
- **Appels LLM en parallèle** : `LLM_PARALLELE` existe, non réglé (à aligner sur le `--parallel` du serveur).
- **Affiche** : passer le décor principal en 2ᵉ source ; revoir le titre écrit par H3 Image.
- **Phase 6 du projet 259** : rejouer un projet complet de bout en bout après les phases 1 à 5.
- **Retours UX de la conception, 2026-11-24** : 7 tickets dans `.scratch/conception-ux/issues/`. 5 prêts à coder, petits et sans risque (largeur pleine, étape Durée allégée, bouton Retour, glissière cliquable, étape Langue allégée). Le ticket 07 (mise en scène) est clos par l'ADR `docs/adr/0001-open-h3-ir-garde-style-retire.md` : Open H3 IR gardé, style de mise en scène retiré, créativité réduite à un « temps fort » par plan. 06 (styles graphiques) reste à griller.
- Rejouer avec H3 Image les cas « ne pas éditer » hérités de Qwen (absence, changement de point de vue) : H3 reconstruit une scène autour d'une référence.
- Carte d'un monde inventé : la règle « aucun texte » venait des lettres illisibles de Krea ; H3 écrit proprement.
- **Entretien, vu sur le projet test du 2026-12-11** (journal : `.scratch/nuit/journal.md`) :
  - **Bug** : un synopsis validé par une carte de questions (« Oui, je valide ») ou en texte libre n'est pas reconnu. Seul le message exact du bouton compte (`isSynopsisValidation`). Les cartes de mini-fiches sont alors jetées en silence : le scénariste annonce « voici trois versions de Kaede », et rien ne s'affiche.
  - Les objets et effets confirmés en toutes lettres restent `deduit` dans les notes : le scénariste repose les mêmes questions (deux fois mot pour mot pour l'onde de choc).
  - Une réponse affichée commençait au milieu d'une phrase (message [24]).
  - Un objet propre à un personnage (les anneaux-lames) est dessiné deux fois, sur sa planche et comme asset à part, et les deux versions divergent.
- **Dev** : `tsx watch` relance le worker à chaque fichier modifié, ce qui tue les images et les rendus en cours. Travailler dans un worktree pendant un banc.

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
- **tela, en veille** (2026-12-06, https://github.com/sfumato-ai/tela) : moteur C++/CUDA dédié à MiniMax-H3, avec un serveur `/v1/videos`. Il annonce un rendu 1,1 à 1,8× plus rapide que ComfyUI, un démarrage à froid 2 à 3× plus rapide et des poids en 4 bits (VRAM libérée pour le LLM). Haut risque, rien de lancé : projet d'une semaine (38 versions le 2026-12-06), les plans en chaîne, l'upscaler latent, RIFE et la finition seraient à refaire, les rendus ComfyUI ne se reproduiraient plus à seed égale, licence source-available (gratuite en usage perso). Si le sujet revient : une fois le projet stabilisé, sur un pod, rendre un même plan de `VID_Generation` (même seed et même prompt) avec les deux moteurs, puis comparer le temps, la VRAM et le résultat à l'œil (GPU, demander d'abord).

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
