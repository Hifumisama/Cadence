import assert from "node:assert/strict";
import { test } from "node:test";
import { ErreurEntreeInvalide, injecterReferences, nomDistantDepuisChemin, verifierEntree, type WorkflowJson } from "./mapping";
import type { SubmissionInput } from "./types";

const entree: SubmissionInput = {
  promptAssemble: "summary: test",
  seed: "123",
  dureeSecondes: 8,
  fps: 24,
  refsImage: [],
  refsVideo: [],
  activerUpscale: false,
};

const img = (slot: number) => ({ slot, cheminLocal: `C:/x/IMG_${slot}.png`, nomDistant: `cadence_assets_IMG_${slot}.png` });
const vid = (slot: number) => ({ slot, cheminLocal: `C:/x/KEY_${slot}.mp4` });

const idNoeudRef = "conditionnement";

function grapheAvecReferences(input: SubmissionInput): WorkflowJson {
  const graphe: WorkflowJson = {
    [idNoeudRef]: {
      class_type: "MiniMaxH3ReferenceToVideo",
      inputs: {
        length: 192,
        "ref_images.ref_image_0": ["image_exemple", 0],
        "ref_audios.ref_audio_0": ["audio_exemple", 0],
        "ref_videos.ref_video_0": ["video_exemple", 0],
      },
    },
  };
  injecterReferences(graphe, input, idNoeudRef);
  return graphe;
}

test("les références de l'export sont remplacées par celles du plan", () => {
  const { [idNoeudRef]: noeudRef, ref_img_2_charge } = grapheAvecReferences({ ...entree, refsImage: [img(2)] });
  assert.deepEqual(noeudRef!.inputs, { length: 192, "ref_images.ref_image_1": ["ref_img_2", 0] });
  assert.equal(ref_img_2_charge!.inputs.image, "cadence_assets_IMG_2.png", "nom distant imposé");
});

test("six images : ref_image_0 à ref_image_5 câblés sur 6 couples LoadImage + ImageScaleToTotalPixels (noyau)", () => {
  const g = grapheAvecReferences({ ...entree, refsImage: [1, 2, 3, 4, 5, 6].map(img) });
  for (let i = 0; i < 6; i++) {
    assert.deepEqual(g[idNoeudRef]!.inputs[`ref_images.ref_image_${i}`], [`ref_img_${i + 1}`, 0]);
    assert.equal(g[`ref_img_${i + 1}`]!.class_type, "ImageScaleToTotalPixels");
    assert.deepEqual(g[`ref_img_${i + 1}`]!.inputs.image, [`ref_img_${i + 1}_charge`, 0]);
    assert.equal(g[`ref_img_${i + 1}`]!.inputs.megapixels, 1);
    assert.equal(g[`ref_img_${i + 1}_charge`]!.class_type, "LoadImage");
    assert.deepEqual(Object.keys(g[`ref_img_${i + 1}_charge`]!.inputs), ["image"]);
  }
});

test("vidéo de référence : LoadVideo puis GetVideoComponents (noyau), les images alimentent ref_videos", () => {
  const g = grapheAvecReferences({ ...entree, refsVideo: [vid(1)] });
  assert.deepEqual(g[idNoeudRef]!.inputs["ref_videos.ref_video_0"], ["ref_video_1_images", 0]);
  assert.equal(g.ref_video_1!.class_type, "LoadVideo");
  assert.deepEqual(g.ref_video_1!.inputs, { file: "KEY_1.mp4" });
  assert.equal(g.ref_video_1_images!.class_type, "GetVideoComponents");
  assert.deepEqual(g.ref_video_1_images!.inputs.video, ["ref_video_1", 0]);
});

test("durée hors 4-10 s : erreur franche avant toute soumission", () => {
  for (const s of [0, 3, 3.99, 10.01, 16, -1, Number.NaN, Number.POSITIVE_INFINITY]) {
    assert.throws(() => verifierEntree({ ...entree, dureeSecondes: s }), ErreurEntreeInvalide, String(s));
  }
});

test("une résolution hors liste est refusée avant toute soumission", () => {
  for (const mp of [0.1, 0.25, 0.5, 1, 0, -0.2, Number.NaN]) {
    assert.throws(() => verifierEntree({ ...entree, megapixels: mp }), ErreurEntreeInvalide, String(mp));
  }
});

test("limites : 7 références visuelles, emplacements hors plage ou en double", () => {
  const cas: SubmissionInput[] = [
    { ...entree, refsImage: [1, 2, 3, 4, 5, 6, 7].map(img) },
    { ...entree, refsImage: [1, 2, 3, 4, 5].map(img), refsVideo: [vid(1), vid(2)] },
    { ...entree, refsImage: [img(7)] },
    { ...entree, refsImage: [img(0)] },
    { ...entree, refsVideo: [vid(4)] },
    { ...entree, refsImage: [img(1), img(1)] },
    { ...entree, refsVideo: [vid(1), vid(1)] },
  ];
  for (const c of cas) assert.throws(() => verifierEntree(c), ErreurEntreeInvalide);
  assert.doesNotThrow(() => verifierEntree({ ...entree, refsImage: [1, 2, 3, 4].map(img), refsVideo: [vid(1), vid(2)] }));
});

test("noms distants : préfixe cadence_, séparateurs aplatis, deux prises de même nom distinctes", () => {
  assert.equal(nomDistantDepuisChemin("assets/CHAR_maya.png"), "cadence_assets_CHAR_maya.png");
  assert.notEqual(nomDistantDepuisChemin("repliques/12/prise.wav"), nomDistantDepuisChemin("repliques/13/prise.wav"));
});
