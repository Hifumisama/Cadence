import { basename } from "node:path";
import { DUREE_GENERATION_MAX, DUREE_GENERATION_MIN } from "../../lib/clips/clip-checks";
import { RESOLUTIONS_VIDEO, resolutionDepuis } from "../../lib/renders/resolution-video";
import type { SubmissionInput } from "./types";

/** ComfyUI API graph. The three-step video node IDs live in mappingThreeSteps.ts. */
type NodeAPI = { class_type: string; inputs: Record<string, unknown>; _meta?: { title: string } };
export type WorkflowJson = Record<string, NodeAPI>;

/** MiniMax H3 limit applied by Cadence: 6 images + videos (the node accepts 9). */
const MAX_REFS_VISUELLES = 6;

/** Input refused BEFORE any submission: retrying would change nothing (the worker does not replay it). */
export class ErreurEntreeInvalide extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErreurEntreeInvalide";
  }
}

/** Name of the reference file on the ComfyUI side: by default the local file name. The caller can impose
 * a unique name (`nomDistant`): all of ComfyUI's input files share a single folder. */
function nomDistant(ref: { cheminLocal: string; nomDistant?: string }): string {
  return ref.nomDistant ?? basename(ref.cheminLocal);
}

/** Unique, collision-free name for a MEDIA_ROOT file (« assets/CHAR_maya.png » ->
 * « cadence_assets_CHAR_maya.png », « repliques/12/prise.wav » -> « cadence_repliques_12_prise.wav »):
 * never overwrites a user's file in ComfyUI's input folder (the drop is
 * overwritten at each upload) and tells apart two takes with the same name. */
export function nomDistantDepuisChemin(cheminRelatif: string): string {
  return `cadence_${cheminRelatif.replace(/[\\/]+/g, "_")}`;
}

const dansIntervalle = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max;

/** Bounds check on what the code injects. Throws `ErreurEntreeInvalide`. */
export function verifierEntree(input: SubmissionInput): void {
  if (!dansIntervalle(input.dureeSecondes, DUREE_GENERATION_MIN, DUREE_GENERATION_MAX)) {
    throw new ErreurEntreeInvalide(
      `Durée de génération ${String(input.dureeSecondes)} s : un plan dure ${DUREE_GENERATION_MIN} à ${DUREE_GENERATION_MAX} s.`,
    );
  }
  if (input.megapixels != null && resolutionDepuis(input.megapixels) == null) {
    throw new ErreurEntreeInvalide(`Résolution ${String(input.megapixels)} MP : ${RESOLUTIONS_VIDEO.join(", ")} seulement.`);
  }
  const visuelles = [...input.refsImage, ...input.refsVideo];
  if (visuelles.length > MAX_REFS_VISUELLES) {
    throw new ErreurEntreeInvalide(`${visuelles.length} références image/vidéo : ${MAX_REFS_VISUELLES} au plus.`);
  }
  const controlerSlots = (nom: string, slots: number[], max: number) => {
    for (const s of slots) {
      if (!Number.isInteger(s) || s < 1 || s > max) throw new ErreurEntreeInvalide(`Emplacement ${nom} ${s} hors de 1 à ${max}.`);
    }
    if (new Set(slots).size !== slots.length) throw new ErreurEntreeInvalide(`Deux références occupent le même emplacement ${nom}.`);
  };
  controlerSlots("image", input.refsImage.map((r) => r.slot), MAX_REFS_VISUELLES);
  controlerSlots("vidéo", input.refsVideo.map((r) => r.slot), 3);
}

/** Replaces the reference links around `MiniMaxH3ReferenceToVideo` with the clip's images and video frames.
 * The worker uses the same slot and file naming rules for generation and upscale. Modifies `graphe` in place. */
export function injecterReferences(graphe: WorkflowJson, input: SubmissionInput, idNoeudRef: string): void {
  const refNode = graphe[idNoeudRef];
  if (refNode) {
    // Starts again from a blank reference node: only the slots actually
    // used by THIS clip will be rewired below.
    for (const cle of Object.keys(refNode.inputs)) {
      if (cle.startsWith("ref_images.") || cle.startsWith("ref_audios.") || cle.startsWith("ref_videos.")) {
        delete refNode.inputs[cle];
      }
    }

    input.refsImage.forEach((ref) => {
      const { slot } = ref;
      const nodeId = `ref_img_${slot}`;
      // LoadImage loads the file and ImageScaleToTotalPixels normalizes it to 1 Mpx.
      const idChargement = `${nodeId}_charge`;
      graphe[idChargement] = {
        class_type: "LoadImage",
        inputs: { image: nomDistant(ref) },
        _meta: { title: `Ref image ${slot} : fichier (générée par Cadence)` },
      };
      graphe[nodeId] = {
        class_type: "ImageScaleToTotalPixels",
        inputs: { image: [idChargement, 0], upscale_method: "lanczos", megapixels: 1, resolution_steps: 1 },
        _meta: { title: `Ref image ${slot} (générée par Cadence)` },
      };
      refNode.inputs[`ref_images.ref_image_${slot - 1}`] = [nodeId, 0];
    });

    input.refsVideo.forEach((ref) => {
      const { slot } = ref;
      const nodeId = `ref_video_${slot}`;
      // GetVideoComponents feeds whole video frames to `ref_videos` (output 0), at the original rate and size.
      const idComposants = `ref_video_${slot}_images`;
      graphe[nodeId] = {
        class_type: "LoadVideo",
        inputs: { file: nomDistant(ref) },
        _meta: { title: `Ref vidéo ${slot} (générée par Cadence)` },
      };
      graphe[idComposants] = {
        class_type: "GetVideoComponents",
        inputs: { video: [nodeId, 0] },
        _meta: { title: `Ref vidéo ${slot} : images (générée par Cadence)` },
      };
      refNode.inputs[`ref_videos.ref_video_${slot - 1}`] = [idComposants, 0];
    });
  }
}
