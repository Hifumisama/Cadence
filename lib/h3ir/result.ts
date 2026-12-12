import type { EntreeRetouche } from "./retouch";

/** The clip sheet task's input (worker/h3ir.ts reads it; the director of photography writes the prompt, lib/h3ir/chef-operateur.ts). */

/** The « virtual » skill of a clip's sheet (`agent_runs.skill`, `propositions.skill`; historical name, kept for the stored rows): no folder under
 * agents/skills, the worker runs the retouch and/or the director of photography. */
export const SKILL_H3IR = "plan-h3ir";

/** The task's input (`agent_runs.entree`). `description` / `dureeSecondes` / `references` / `reglagesPlan`: to write instead of what is in the database
 * (decisions of « Itérer », lib/h3ir/brief-clip.ts `SurchargeBrief`); they are only written to the clip with the new sheet. */
export type EntreeH3ir = {
  planUuid: string;
  shots?: number | null;
  creativity?: string | null;
  description?: string | null;
  dureeSecondes?: number | null;
  references?: { ajouter: string[]; retirer: string[] } | null;
  reglagesPlan?: { creativite?: string | null } | null;
  /** « Partir de cet essai »: retouch the prompt of this attempt (skill `chef-operateur-retouche`); if the skill answers « refonte », the director of photography
   * writes the clip from the decisions above. */
  retouche?: EntreeRetouche | null;
};
