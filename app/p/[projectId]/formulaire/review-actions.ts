"use server";

import { z } from "zod";
import { preparerAfficheClap } from "@/app/affiches/clap-actions";
import { db } from "@/db";
import { clapForm, openReview, renameFilm } from "@/lib/form/clap-db";
import { TITLE_MAX } from "@/lib/form/draft";
import type { FormSnapshot } from "@/lib/form/draft-db";
import { idSchema, verifier } from "@/lib/validation/args";

/** Actions of the « Relecture et clap » step. Same answers as the other actions of the form (actions.ts). */

type Failure = { ok: false; erreur: string };
type Saved = { ok: true; snapshot: FormSnapshot } | Failure;

const failure = (e: unknown): Failure => ({ ok: false, erreur: e instanceof Error ? e.message : "L’enregistrement a échoué." });

export async function openReviewStep(projectId: number): Promise<Saved> {
  const v = verifier(idSchema, projectId);
  if (!v.ok) return v;
  try {
    return { ok: true, snapshot: await openReview(db, v.data) };
  } catch (e) {
    return failure(e);
  }
}

/** No revalidation: the screen on display has the new title already. */
export async function renameFilmTitle(projectId: number, title: string): Promise<Saved> {
  const v = verifier(z.object({ projectId: idSchema, title: z.string().max(TITLE_MAX) }), { projectId, title });
  if (!v.ok) return v;
  try {
    return { ok: true, snapshot: await renameFilm(db, v.data.projectId, v.data.title) };
  } catch (e) {
    return failure(e);
  }
}

/** The clap. No revalidation: it would send the form's page to the brief before the screen reaches the shooting page, which it loads
 * whole. */
export async function strikeClap(projectId: number): Promise<{ ok: true; href: string } | Failure> {
  const v = verifier(idSchema, projectId);
  if (!v.ok) return v;
  try {
    const { episodeId } = await clapForm(db, v.data);
    // The poster, if what feeds it has changed since the review: never a reason to fail a clap already struck.
    await preparerAfficheClap(v.data).catch((e) => console.error(`[formulaire] Affiche du projet ${v.data} au clap :`, e));
    return { ok: true, href: `/p/${v.data}/e/${episodeId}/tournage` };
  } catch (e) {
    return failure(e);
  }
}
