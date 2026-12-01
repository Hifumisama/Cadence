# 0008 — Le plan et le clip

Statut : **proposé** (2026-11-30, brouillon de la nuit autonome). Ne fixe aucune table.

## Contexte

Aujourd'hui une ligne `plans` porte le récit, le plan, le clip et l'état de la tâche (doc 02 §1.2). P2 a prototypé la séparation (`planClips`, `labo/src/missions/decoupage.ts`). Doc 02 §4.

## Décision proposée

- **Plan** (cinématographique) : ce que le découpage décide. Une intention de caméra, une durée voulue, une action visible, un son, des répliques. Il ne connaît pas le moteur.
- **Clip** (technique) : ce que le moteur rend. Un ou plusieurs plans, planifiés **par le code** :
  - un nouveau clip commence à une ellipse, à un changement de lieu, ou quand le plan suivant déborderait la durée maximale ;
  - un clip trop court est allongé à la durée minimale, le dernier plan prenant la différence ;
  - les images sont numérotées dans l'ordre : sujets, puis lieux ;
  - un plan plus long qu'un clip est refusé tant que le profil n'a pas de continuation.
- **Prise** : un rendu d'un clip, avec l'instantané de son instruction (prompt, références, paramètres, seed).

## Constats à prendre en compte

| Constat | Source | Proposition |
|---|---|---|
| la planification dépend beaucoup des durées : deux plans de 5,5 s font deux clips | P2 ; cette nuit, 15 plans = 15 clips | mesurer une marge ou donner la limite au découpage ; pas de règle sans mesure |
| l'ambiance est portée par la scène : une scène à trois lieux la répète dans chaque clip, et **le moteur montre le lieu nommé** | nuit du 30/11, scène 3 ; vu au duel du 01/12 | une ambiance par plan, ou par lieu |
| le plafond de 6 références n'est pas vérifié par la planification | lecture du code | l'ajouter comme coupure de clip |

## Conséquence sur `CLAUDE.md`

La règle des « deux ordres » se réécrit : l'ordre prévu est celui des plans puis des clips ; l'ordre effectif vit dans `montage_entrees`, qui pointe des **prises** (0, 1 ou plusieurs entrées par prise). **Signalé, pas tranché.**
