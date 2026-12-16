# 0003 — Un lien passe par un identifiant, jamais par un libellé

Statut : **accepté** (2026-12-16). Chantier : `.scratch/identifiants/`.

## Contexte

Sur le projet 88, Naya et Roccam n'ont pas de fiche d'identité, alors que leur entrée du brief est complète. Leurs assets ont été créés quand le brief les nommait « Naya — Braise Noire » et « Roccam — Salvageur » (codes `CHAR_naya_braise_noire`, `CHAR_roccam_salvageur`) ; le brief les nomme depuis « Naya » et « Roccam ». Le lien asset ↔ entrée du brief n'est stocké nulle part : il est recalculé en reconstruisant un code à partir du nom (`construireCode(type, nom) === asset.code`). Le renommage l'a cassé **en silence**, à cinq endroits : fiche d'identité, détails du brief donnés au concept artist, couleurs validées, corrections du brief par la discussion, libellé.

Les tables ne sont pas en cause : elles se lient déjà par identifiant (`plan_refs.asset_id`, `derive_de_id`…). Le défaut est dans les **documents JSON** dont les entrées n'ont pas d'identité :

- le brief (`personnages`, `lieux`, `elements`), relié aux assets par le nom ;
- la fiche de notes et ses décisions (`sheetKey(cible, nom)`) ;
- les changements que les agents proposent sur le brief (`chat-change.ts`, retrouvés par le nom) ;
- les affiches (personnages rapprochés par le nom).

## Décision

1. **Toute entrée de ces documents a un `id` (uuid)**, posé par le code à sa création, jamais par le modèle, et conservé à vie (renommage compris).
2. **Un lien stocke l'identifiant** : un asset garde l'`id` de son entrée du brief (`assets.brief_entree_id`). On ne retrouve plus une entité par son nom.
3. **Le `code` d'un asset (`CHAR_…`) est un code technique figé** : construit une fois, unique par projet, jamais reconstruit à partir d'un nom pour retrouver quoi que ce soit. Le libellé est libre.
4. **Seule exception : la frontière avec le LLM.** Le modèle écrit des noms ; on les résout **une fois**, à la lecture de sa sortie, et on stocke l'identifiant. Le moyen retenu est la **mention** : le modèle reçoit des repères courts (`@naya = Naya — Braise Noire`), écrit `@naya`, le code traduit vers l'identifiant. Un repère inconnu est signalé et renvoyé au modèle, jamais deviné. Pas d'uuid donné au modèle local (long, mal recopié).
5. **Dans l'interface**, taper `@` propose les entités du projet ; le texte stocke `@[Naya](asset:338)` et affiche le nom courant : un renommage suit partout.
6. **Les textes envoyés aux modèles de rendu ne portent pas de `@`** : une conversion les remplace par l'étiquette (`<Subject N>`) ou le nom.

## Conséquences

- Migration : un `id` pour chaque entrée des briefs existants ; rattachement des assets par le rapprochement actuel (code), puis par le libellé ; ce qui reste sans rattachement est listé, pas deviné.
- Trois tickets, dans l'ordre : ids du brief et des assets ; mentions dans les sorties des agents (remplace les rapprochements par nom de la fiche de notes, des changements proposés et des références) ; `@` dans l'interface.
- Les mentions touchent les consignes des agents : banc avant de les généraliser (le modèle local oubliera parfois le `@`).
