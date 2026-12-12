-- Les missions des agents portent le nom de leur rôle (2026-12-13) : les tâches, propositions et traces déjà enregistrées suivent, pour qu'une
-- tâche en file retrouve son skill et que l'historique garde ses libellés. Des valeurs de texte seulement (aucun enum touché).
UPDATE "agent_runs" SET "skill" = CASE "skill"
  WHEN 'prompt-asset' THEN 'concept-artist'
  WHEN 'scenario-scene' THEN 'scenariste-scene'
  WHEN 'scenario-episode' THEN 'scenariste-episode'
  WHEN 'retouche-prompt' THEN 'chef-operateur-retouche'
  WHEN 'iteration-plan' THEN 'assistant-realisateur'
  WHEN 'references-plan' THEN 'accessoiriste'
  WHEN 'description-planche' THEN 'scripte-planche'
  ELSE "skill" END
WHERE "skill" IN ('prompt-asset', 'scenario-scene', 'scenario-episode', 'retouche-prompt', 'iteration-plan', 'references-plan', 'description-planche');
--> statement-breakpoint
UPDATE "agent_traces" SET "skill" = CASE "skill"
  WHEN 'prompt-asset' THEN 'concept-artist'
  WHEN 'scenario-scene' THEN 'scenariste-scene'
  WHEN 'scenario-episode' THEN 'scenariste-episode'
  WHEN 'retouche-prompt' THEN 'chef-operateur-retouche'
  WHEN 'iteration-plan' THEN 'assistant-realisateur'
  WHEN 'references-plan' THEN 'accessoiriste'
  WHEN 'description-planche' THEN 'scripte-planche'
  ELSE "skill" END
WHERE "skill" IN ('prompt-asset', 'scenario-scene', 'scenario-episode', 'retouche-prompt', 'iteration-plan', 'references-plan', 'description-planche');
--> statement-breakpoint
UPDATE "propositions" SET "skill" = 'accessoiriste' WHERE "skill" = 'references-plan';
