import { z } from "zod";
import { ACTION_MAX, AMBIANCE_MAX, DIRECTIVE_MAX, LINE_NAME_MAX, LINE_TEXT_MAX, PIECES_MAX, SET_MAX, START_MAX, TITLE_MAX_LENGTH } from "@/lib/form/sequence";

/** What the sequence step may send to the form's actions (actions.ts). */

const id = z.string().min(1).max(60);
const title = z.string().max(TITLE_MAX_LENGTH);
const lineName = z.string().max(LINE_NAME_MAX);
const index = z.number().int().min(0).max(20);

const editSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("scene"), scene: id, patch: z.object({ title: title.optional(), set: z.string().max(SET_MAX).optional(), ambiance: z.string().max(AMBIANCE_MAX).optional() }) }),
  z.object({
    kind: z.literal("piece"),
    piece: id,
    patch: z.object({
      title: title.optional(),
      seconds: z.number().int().optional(),
      link: z.enum(["coupe", "suite"]).optional(),
      start: z.string().max(START_MAX).optional(),
      directive: z.string().max(DIRECTIVE_MAX).optional(),
    }),
  }),
  z.object({ kind: z.literal("pieceCast"), piece: id, name: lineName, present: z.boolean() }),
  z.object({ kind: z.literal("action"), action: id, text: z.string().max(ACTION_MAX) }),
  z.object({ kind: z.literal("actionAdd"), piece: id, id }),
  z.object({ kind: z.literal("actionRemove"), action: id }),
  z.object({ kind: z.literal("lineAdd"), action: id, name: lineName }),
  z.object({ kind: z.literal("line"), action: id, index, patch: z.object({ name: lineName.optional(), text: z.string().max(LINE_TEXT_MAX).optional() }) }),
  z.object({ kind: z.literal("lineRemove"), action: id, index }),
  z.object({ kind: z.literal("sceneAdd"), id }),
  z.object({ kind: z.literal("pieceAdd"), scene: id, id }),
  z.object({ kind: z.literal("pieceRemove"), piece: id }),
  z.object({ kind: z.literal("boundary"), piece: id, move: z.enum(["give", "take"]) }),
  z.object({ kind: z.literal("split"), action: id, id }),
  z.object({ kind: z.literal("merge"), piece: id }),
  z.object({ kind: z.literal("actionMove"), action: id, scene: id }),
]);

export const sequenceOpSchemas = [z.object({ type: z.literal("sequenceEdit"), edit: editSchema }), z.object({ type: z.literal("sequenceRevert") })] as const;

const document = z.literal("sequence");

export const sequenceAskSchemas = (change: z.ZodString) =>
  [
    // `auto`: asked by arriving on an empty step.
    z.object({ kind: z.literal("sequence"), document, auto: z.boolean().optional() }),
    z.object({ kind: z.literal("sequenceRevision"), document, change }),
    z.object({ kind: z.literal("piecesRevision"), document, pieces: z.array(id).min(1).max(PIECES_MAX), change }),
  ] as const;
