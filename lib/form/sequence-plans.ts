import type { SortieScenarioEpisode } from "../agents/conversion";
import { separerDescription } from "../h3ir/brief";
import { findSet, isVoiceOverSpeaker, nameKey, pieceCharacters, placedPieces, uniqueTitle, VOICE_OVER_NAME, type SequenceLine, type SequencePiece, type SequenceScene, type SequenceValue, type SetCard } from "./sequence";

/** The validated sequence as the screenplay the clap writes (lot 6): `depuisScenarioEpisode` takes it as it is. Each piece becomes a
 * plan, its description in the plan format (lib/clips/intent.ts): the start without a label (after a cut only), the actions, the lines
 * `NOM : « … »`, then the author's directive « Consigne de l'auteur : … ». No « temps fort ». Pure. */

const oneLine = (text: string): string => text.replace(/\s+/g, " ").trim();

const sentence = (text: string): string => {
  const t = oneLine(text);
  return !t || /[.!?…]["»”)]?$/.test(t) ? t : `${t}.`;
};

/** A narrative the compiler would read as a line of dialogue (« Il lit l'affiche : « Fermé ». ») keeps its words, not the colon. */
const asNarrative = (paragraph: string): string => (separerDescription(paragraph).repliques.length ? paragraph.replace(/\s*:\s*«/, ", «") : paragraph);

function line({ name, text }: SequenceLine, characters: readonly string[]): string {
  const speaker = isVoiceOverSpeaker(name) ? VOICE_OVER_NAME : (characters.find((c) => nameKey(c) === nameKey(name)) ?? oneLine(name).replace(/[:«»]/g, "").trim());
  const said = oneLine(text).replace(/^[«"“]\s*|\s*[»"”]$/g, "");
  return said && speaker ? `${speaker} : « ${said} »` : "";
}

/** The directive's words as typed; surrounding chevrons would turn its line into a line of dialogue. */
function directive(text: string): string {
  const said = oneLine(text).replace(/^«\s*|\s*»(?=\.?$)/g, "");
  return said ? `Consigne de l'auteur : ${said}` : "";
}

export function pieceDescription(scene: SequenceScene, piece: SequencePiece, opensScene: boolean, characters: readonly string[]): string {
  const cut = opensScene || piece.link === "coupe";
  // A scene opens a place: without a start paragraph, the place is at least named.
  const start = cut ? sentence(piece.start) || (opensScene ? sentence(scene.set) : "") : "";
  const actions = piece.actions.map((a) => sentence(a.text)).filter(Boolean).join(" ");
  const lines = piece.actions.flatMap((a) => a.lines.map((l) => line(l, characters))).filter(Boolean);
  return [asNarrative(start), asNarrative(actions), lines.join("\n"), directive(piece.directive)].filter(Boolean).join("\n\n");
}

/** What the clap needs about a plan besides its text: where it is set and who is seen in it (its references). */
export type PlanSubjects = {
  pieceId: string;
  title: string;
  sceneTitle: string;
  /** The scene's place, as the sequence says it. */
  set: string;
  /** The set card it names, or null: the set is missing. */
  setName: string | null;
  characters: string[];
};

export function sequenceToScreenplay(
  value: SequenceValue,
  context: { title: string; summary: string; characters: readonly string[]; sets: readonly SetCard[] },
): { screenplay: SortieScenarioEpisode; plans: PlanSubjects[] } {
  // Scenes and plans are matched by title when written: each title is unique.
  const sceneTitles: string[] = [];
  const planTitles: string[] = [];
  const plans: PlanSubjects[] = [];
  const scenes = value.scenes
    .filter((s) => s.pieces.length)
    .map((scene, i) => {
      const sceneTitle = uniqueTitle(oneLine(scene.title) || `Scène ${i + 1}`, sceneTitles);
      sceneTitles.push(sceneTitle);
      const set = oneLine(scene.set);
      return {
        titre: sceneTitle,
        fonction: "",
        ambiance: oneLine(scene.ambiance),
        plans: scene.pieces.map((piece, k) => {
          const number = placedPieces(value).find((p) => p.piece === piece)!.number;
          const title = uniqueTitle(oneLine(piece.title) || `Morceau ${number}`, planTitles);
          planTitles.push(title);
          plans.push({
            pieceId: piece.id,
            title,
            sceneTitle,
            set,
            setName: findSet(set, context.sets)?.name ?? null,
            characters: pieceCharacters(piece, context.characters).filter((c) => c.present).map((c) => c.name),
          });
          return {
            titre: title,
            description: pieceDescription(scene, piece, k === 0, context.characters),
            liaison: k === 0 ? "coupe" : piece.link,
            dureeSecondes: piece.seconds,
          };
        }),
      };
    });
  return { screenplay: { episode: { titre: context.title, resume: context.summary }, scenes, inventions: [], notes: "" }, plans };
}
