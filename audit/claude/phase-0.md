# Phase 0 — Sécurité de `main` : compte rendu

30 novembre 2026 · branche `phase-0-securite` (depuis `main`), **non commitée, non poussée**.

## Vérifications

- typecheck OK.
- `npm test` : 870 tests, 860 réussis, 10 ignorés (faute de Postgres local), 0 échec.
- knip : code de sortie 0, donc la CI repasse au vert.

## Fait

| Filet | Changement |
|---|---|
| Référence | tag local `reference-avant-refonte` sur `71fde4e` (non poussé) |
| `labo/` | ajouté à `.git/info/exclude` (local) : un `git add -A` ne l'embarque plus, sans gêner la branche `labo-qualite` |
| CI verte | 23 exports et 2 types inutilisés retirés ; 2 actions serveur jamais appelées supprimées (`ecrireFichesProjet`, `modifierIntentPlan`) |
| Publication conditionnée | `images-app.yml` appelle la CI (`workflow_call`) : **aucune image publiée si types, tests ou knip échouent** ; groupe de concurrence corrigé pour que les deux CI ne s'annulent pas |
| Skills publiés | un commit qui ne change que des `agents/**` déclenche désormais la publication (les autres `.md` restent ignorés) |
| Images reproductibles | `npm ci` au lieu de `npm install` dans les deux Dockerfile (lockfile vérifié, binaires Alpine présents) |
| Migrations | `db/migrations.test.ts` : index continus, un fichier par entrée, **dates strictement croissantes** ; dérive entre base migrée et `schema.ts`, colonne par colonne. `db/*.test.ts` ajouté à `npm test` |
| Prod épinglable | `docker-compose.prod.yml` : étiquette `${CADENCE_TAG:-latest}` ; documentée dans `.env.prod.example` |
| Sauvegarde | `scripts/sauvegarde.sh` (base + médias du même instant + comptages ; arrête et relance le worker en prod) ; `scripts/restauration.sh` (destructif, exige `CONFIRMER=oui`, affiche les comptages) |
| `CLAUDE.md` | `db:generate` cassé, règle de datation, sauvegarde, publication conditionnée, état de l'anglicisation |
| **D1** | l'upscale de la prévisualisation **retenue** devient le rendu retenu (`retenuApresRenduFinal`, worker) : l'export ne prend plus l'aperçu. Rien ne bouge si tu as retenu un autre essai entre-temps, ou si le final a dû régénérer |
| **C13** | lancer une variante ne retire plus le rendu retenu : montage, export et raccord gardent ton choix tant que tu n'en retiens pas un autre (le plan repasse quand même « en itération ») |
| **D4** | l'adoption automatique d'un lot n'écrase plus une image posée depuis la demande (`adoptionAutoPermise`, relu au moment d'adopter). Limite : un prompt retouché à la main ne laisse pas de date |

Les fonctions D1 et D4 sont pures et testées. Leur branchement dans le worker n'a pas de test : le worker n'en a pas aujourd'hui (préexistant).

## Mise à jour du 30/11 (Docker démarré)

- **Avec Postgres** : 870 tests sur 870 réussis. **Aucune dérive** entre la base migrée et `schema.ts`. Les 9 tests de propositions passent.
- **Décisions de l'auteur** :
  - pas de sauvegarde de la prod : sa base ne contient que des tests ;
  - `essais/` n'a pas de valeur propre ;
  - **le nouveau noyau repartira d'une base neuve** (arbitrage D : rien à importer ni à exporter).

  Les scripts de sauvegarde et de restauration restent disponibles pour plus tard. Ils n'ont pas été exécutés.
- **Reste** : commit et fusion de la branche. L'épinglage de la prod devient facultatif : il n'y a rien à protéger dans sa base.

## Ce qui demandait ton intervention (version initiale)

1. **Démarrer Docker Desktop.** Je pourrai alors :
   - faire tourner le test de dérive et les 9 tests de propositions ;
   - **essayer une restauration** sur la base de dev :
     `scripts/sauvegarde.sh docker-compose.dev.yml ./data ../sauvegardes-cadence`, puis `CONFIRMER=oui scripts/restauration.sh …` ;
   - comparer les comptages.

   Rien de tout cela n'a encore tourné.
2. **Prod (mini PC)**, avant de fusionner quoi que ce soit dans `main` :
   - faire une sauvegarde avec le script ;
   - mettre `CADENCE_TAG=sha-<version actuelle>` dans le `.env`, puis `docker compose -f docker-compose.prod.yml up -d`.

   La prod est alors épinglée : la fusion de cette branche ne la redémarrera plus d'elle-même.
3. **Fusion** : un push sur `main` déclenche la CI. Si le test de dérive révèle un écart entre la base migrée et `schema.ts` (possible : jamais vérifié depuis 0013), la CI échoue **et aucune image n'est publiée**. Ce n'est pas un risque, c'est le garde-fou qui joue ; on corrigera l'écart.
4. **`essais/`** (366 Mo, seulement sur ce PC) : à copier là où tu ranges tes sauvegardes. Dis-moi où, ou fais-le.

## Plans déjà touchés par D1 (lecture seule)

Plans dont le rendu retenu est encore l'aperçu alors qu'un final issu de cet aperçu existe :

```sql
select p.project_id, p.id as plan_id, p.titre, p.rendu_retenu_id as apercu_retenu, f.id as final_id, f.numero_rendu
from plans p
join jobs a on a.id = p.rendu_retenu_id and a.activer_upscale = false
join jobs f on f.plan_id = p.id and f.job_source_id = a.id and f.activer_upscale = true and f.statut = 'termine'
order by p.project_id, p.ordre;
```

Entrées de montage épinglées à la main sur un aperçu (le correctif ne les touche pas : ce choix t'appartient) :

```sql
select e.episode_id, e.id as entree_id, e.plan_id, e.rendu_retenu_id
from montage_entrees e join jobs j on j.id = e.rendu_retenu_id
where j.activer_upscale = false;
```

Réparation, **seulement sur ton accord** et après sauvegarde :

```sql
update plans p set rendu_retenu_id = f.id
from jobs a, jobs f
where a.id = p.rendu_retenu_id and a.activer_upscale = false
  and f.plan_id = p.id and f.job_source_id = a.id and f.activer_upscale = true and f.statut = 'termine';
```

Les exports déjà faits de ces épisodes sont à relancer.

## Reste de la phase 0

Restauration essayée, test de dérive en local, épinglage de la prod, copie d'`essais/`, puis commit et fusion de la branche.
