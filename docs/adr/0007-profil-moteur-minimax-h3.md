# 0007 — Profil du moteur MiniMax H3

Statut : **proposé** (2026-11-30, brouillon de la nuit autonome).

## Contexte

Doc 02 §0 et §4 : les capacités du moteur sont des données ; les missions créatives n'en voient que des faits de faisabilité. Valeurs reprises du code actuel et des prototypes.

## Décision proposée : le profil de la tranche

| Capacité | Valeur | Source | Qui la lit |
|---|---|---|---|
| durée d'un clip | 4 à 10 s | `lib/clips/clip-checks.ts` (décision du 2026-10-27) | découpage, planification |
| grille d'images | 24 i/s, 17k+5 images | `lib/renders/image-grid.ts` | planification, traducteur |
| résolution d'aperçu | 0,4 MP | `lib/renders/video-steps.ts` | exécution |
| références visuelles | 6 au plus | `lib/clips/clip-continuity.ts` | planification |
| **continuation** | **non déclarée** | profil de la tranche (doc 02 §4) | planification |
| plan lisible | 1,2 s au moins (signal) | P2 | découpage |
| seed | fixée dans l'instruction ; même instruction, même seed, mêmes références, **même version du pipeline** = même résultat | voir ci-dessous | exécution |

## Deux constats de la nuit du 30/11

1. **Le déterminisme est lié à la version du pipeline.** Entre le 18/11 et le 30/11, le même prompt et la même seed ont cessé de donner la même vidéo (1379, PSNR 20 dB). Cause probable, non isolée : le changement d'encodeur de texte (`3ab8691`). À l'inverse, à pipeline constant, deux séances à quelques heures d'écart donnent une vidéo identique au pixel près. Proposition : la prise enregistre la version du profil (modèles et graphe), et la règle de `CLAUDE.md` sur le déterminisme le dit.
2. **La continuation par latent existe dans `main`** (« suite », `VID_Generation_suite.json`) et 4 des 12 plans de 264 l'utilisent. Le profil de la tranche ne la déclare pas : un plan de plus de 10 s remonte à la réalisation. C'est une **régression assumée** par rapport à `main`, à confirmer en la sachant : le chantier latents reste gelé.

## À trancher

- Confirmer la tranche sans continuation, au vu du constat 2.
- La planification ne vérifie pas le plafond de 6 références : à ajouter (certain, sans coût).
