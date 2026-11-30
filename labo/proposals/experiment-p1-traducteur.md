# Expérience P1 — traducteur MiniMax H3 minimal (H1a)

Refonte des fondations, phase 1 : `audit/claude/03-feuille-de-route.md`, P1.

## Question

Un traducteur **minimal** rend-il fidèlement une réalisation **déjà décidée**, aussi bien qu'Open H3 IR ?

On n'évalue pas ici la qualité du découpage, puisque les deux bras partent des mêmes prises. C'est le rôle de P2.

## Bras

| Bras | Ce qui écrit le prompt | Entrée |
|---|---|---|
| A | Open H3 IR, la fiche telle que l'appli l'a compilée (jeu `plans-264-259`) | le plan de 264 |
| B | `h3-traducteur` (`labo/proposals/h3-traducteur/`) | la réalisation de référence (`labo/corpus/p1-reference/`) : les prises de A, en français, sans syntaxe moteur |

Cas : 4 plans de 264 (1379, 1380, 1381, 1383), sans dialogue. Les plans dialogués de Cabine 7 s'ajouteront quand le projet sera joué dans l'appli.

## Étape texte (sans vidéo, GPU de la machine LLM)

- B tourne en deux réglages : `sans` et `avec` réflexion, 3 répétitions chacun, température 0,1, comme la traduction en production.
- Mesures :
  - contrôles bloquants restants après les renvois ;
  - renvois ;
  - mesure par le validateur d'Open H3 IR, utilisé comme instrument et non comme exigence ;
  - nombre de mots ;
  - durée et jetons.
- **On garde pour la vidéo le réglage de B qui finit sans bloquant sur les 4 cas et les 3 répétitions.** Si les deux y parviennent, on garde le plus rapide.
- Si aucun n'y parvient : pour chaque défaut constaté, au plus une règle ou une correction de consigne, avec sa catégorie et sa source. Puis on relance une seule fois.

## Séances vidéo (proposition à valider par l'auteur avant de rendre)

Le worker de l'appli est arrêté pendant les séances. Rendu en aperçu 0,4 MP, comme en production. **Chaque paire de A et B partage la même seed et les mêmes images**.

| Séance | Contenu | Budget indicatif |
|---|---|---|
| S1, variabilité | 2 clips de A, chacun avec 3 seeds | 6 rendus, environ 20 min |
| S2, duel | 4 clips × 2 bras (A, B), seed du rendu existant de A | 8 rendus, environ 25 min |

S1 dit quelle part d'écart viendrait du hasard. Sans elle, un écart en S2 ne se lit pas.

**Duel à l'aveugle** : chaque clip montré côte à côte, avec une seule question, « Laquelle gardes-tu ? », et les réponses « égalité », « aucune » ou « je passe ».

**Règle de décision proposée, sur les 4 duels :**
- **B est retenu** pour la suite (P2, P3) s'il gagne ou fait égalité sur **au moins 3 clips sur 4**, et si aucun de ses clips ne montre un défaut de format visible : répliques, sujets confondus, prise manquante.
- **Sinon** : diagnostic clip par clip (format, prise, caméra, son). Chaque défaut prouvé donne au plus une règle, classée. On fait une seule nouvelle séance S2 sur les clips perdus.
- **Après deux séances perdues** : arrêt de cette approche, diagnostic et réévaluation (doc 02, arbitrage A). La refonte ne s'arrête pas.

Les budgets sont indicatifs : une rallonge motivée est possible avec l'accord de l'auteur.

## Résultats

*(à remplir après chaque étape)*
