import { z } from "zod";
import { MUSIC_TEXT_MAX } from "@/lib/form/music";
import { INTENTIONS_MUSIQUE } from "@/lib/projects/design";

const music = z.literal("music");

export const musicOpSchemas = [
  z.object({ type: z.literal("musicChoice"), intention: z.enum(INTENTIONS_MUSIQUE) }),
  z.object({ type: z.literal("musicEdit"), patch: z.object({ fr: z.string().max(MUSIC_TEXT_MAX).optional(), en: z.string().max(MUSIC_TEXT_MAX).optional() }) }),
  z.object({ type: z.literal("musicRevert") }),
] as const;

export const musicReviewAskSchemas = (change: z.ZodString) => [
  z.object({ kind: z.literal("music"), document: music, auto: z.boolean().optional() }),
  z.object({ kind: z.literal("musicRevision"), document: music, change }),
  z.object({ kind: z.literal("review"), document: z.literal("review") }),
] as const;
