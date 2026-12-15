import assert from "node:assert/strict";
import { test } from "node:test";
import { messagesSansImages, type MessageLlm, type PartieContenu } from "../lib/llm/types";
import { ErreurPlanche, type Planche } from "../lib/renders/contact-sheet";
import { preparerEntree } from "./agents/preparation";

// The preparation of the assistant-realisateur input AT EXECUTION: the contact sheet is rebuilt from the descriptor
// (never images in agent_runs.entree), the real duration is measured, a failure is a clear error.

const entreeStockee = {
  plan: { titre: "Le couloir", dureeVoulueSecondes: 6 },
  promptActuel: { summary: "x" },
  references: [],
  retourVisionnage: "le fond défile",
  planche: { jobId: 3, cheminSortie: "plans/9/rendu.mp4", maxVignettes: 15 },
};
const run = (entree: unknown) => ({ skill: "assistant-realisateur", entree }) as never;

const planche: Planche = {
  dureeSecondes: 6.041,
  largeur: 384,
  vignettes: [0, 1, 2].map((i) => ({ instantSecondes: i, imageBase64: Buffer.from(`jpeg${i}`).toString("base64") })),
};

test("assistant-realisateur : planche reconstruite, durée mesurée, images hors de l'entrée stockée", async () => {
  let vu: { chemin: string; max: number } | null = null;
  const p = await preparerEntree(run(entreeStockee), {
    planche: async (chemin, max) => {
      vu = { chemin, max };
      return planche;
    },
  });
  assert.ok(vu!.chemin.replace(/\\/g, "/").endsWith("plans/9/rendu.mp4"));
  assert.equal(vu!.max, 15);
  const messages = p.entree as MessageLlm[];
  assert.equal(messages.length, 1);
  const parties = messages[0]!.content as PartieContenu[];
  assert.equal(parties.filter((x) => x.type === "image_url").length, 3);
  const texte = JSON.parse((parties[0] as { text: string }).text);
  assert.equal(texte.planche, undefined, "le descripteur ne part pas au modèle");
  assert.deepEqual(texte.rendu, { dureeVoulueSecondes: 6, dureeReelleSecondes: 6.04, ecartSecondes: 0.04, dureesCoherentes: true, nbVignettes: 3 });
  assert.equal((p.controle as { rendu: { dureeReelleSecondes: number } }).rendu.dureeReelleSecondes, 6.04);
  assert.deepEqual(p.execution, { dureeReelleSecondes: 6.04, nbVignettes: 3 });
  assert.ok(!JSON.stringify(entreeStockee).includes("base64"));
  assert.ok(!JSON.stringify(messagesSansImages(messages)).includes(planche.vignettes[0]!.imageBase64), "la trace ne garde pas les images");
});

test("assistant-realisateur : rendu disparu, ffmpeg absent, planche vide → erreur claire", async () => {
  await assert.rejects(preparerEntree(run({ ...entreeStockee, planche: { jobId: 1, cheminSortie: "plans/0/nexistepas-e2e.mp4" } })), /introuvable sur le stockage/);
  await assert.rejects(
    preparerEntree(run(entreeStockee), {
      planche: async () => {
        throw new ErreurPlanche("introuvable", "ffmpeg introuvable (« ffmpeg ») : installe-le ou renseigne FFMPEG_PATH.");
      },
    }),
    /Planche de vignettes impossible : ffmpeg introuvable.*FFMPEG_PATH/,
  );
  await assert.rejects(preparerEntree(run(entreeStockee), { planche: async () => ({ ...planche, vignettes: [] }) }), /vide/);
  await assert.rejects(preparerEntree(run({ ...entreeStockee, planche: { jobId: 1 } })), /sans chemin de rendu/);
});

test("assistant-realisateur : sans planche demandée, l'entrée part telle quelle, sans ffmpeg ni durée mesurée", async () => {
  const { planche: _p, ...sans } = entreeStockee;
  void _p;
  const stockee = { ...sans, sansPlanche: true };
  const p = await preparerEntree(run(stockee), {
    planche: async () => {
      throw new Error("ne doit pas être appelée");
    },
  });
  assert.equal(p.entree, stockee);
  assert.equal(p.controle, stockee);
  assert.equal(p.execution, undefined, "pas de durée mesurée : les garde-fous de durée réelle sont sans objet");
});

test("les autres skills : l'entrée stockée part telle quelle", async () => {
  const e = { plan: { titre: "x" } };
  const p = await preparerEntree({ skill: "concept-artist", entree: e } as never);
  assert.equal(p.entree, e);
  assert.equal(p.controle, e);
});


test("discussion-asset : l'image de l'essai regardé est réduite et part avec le texte (prompt, entrée du brief, clause de style)", async () => {
  const stockee = {
    message: "Pourquoi un dessin animé ?",
    asset: { code: "CHAR_amp", promptActuel: "A cinematic sheet of a young pirate." },
    detailsDuBrief: { section: "personnages", entree: { nom: "Amp", age: "adolescente, 15 ans" } },
    clauseStyleDuProjet: "Final Fantasy CGI film still",
    image: { fichier: "generations/337/11.png" },
  };
  let lu = "";
  const p = await preparerEntree({ skill: "discussion-asset", entree: stockee } as never, { image: async (chemin) => { lu = chemin; return Buffer.from("jpeg-amp"); } });
  assert.ok(lu.replace(/\\/g, "/").endsWith("generations/337/11.png"));
  const parties = (p.entree as MessageLlm[])[0]!.content as PartieContenu[];
  assert.equal(parties.filter((x) => x.type === "image_url").length, 1);
  const texte = JSON.parse((parties[0] as { text: string }).text);
  assert.equal(texte.image, undefined, "le descripteur ne part pas au modèle");
  assert.equal(texte.asset.promptActuel, "A cinematic sheet of a young pirate.");
  assert.equal(texte.detailsDuBrief.entree.age, "adolescente, 15 ans");
  assert.equal(texte.clauseStyleDuProjet, "Final Fantasy CGI film still");
  assert.deepEqual(p.controle, texte);
  assert.ok(!JSON.stringify(stockee).includes("base64"));
});

test("discussion-asset : sans image le texte part seul ; un chemin hors du stockage est refusé", async () => {
  const sansImage = { message: "Bonjour", asset: { code: "CHAR_amp" } };
  const p = await preparerEntree({ skill: "discussion-asset", entree: sansImage } as never, { image: async () => assert.fail("pas d'image à lire") });
  assert.deepEqual(p.entree, sansImage);
  await assert.rejects(preparerEntree({ skill: "discussion-asset", entree: { image: { fichier: "../../secret.png" } } } as never, { image: async () => Buffer.from("x") }), /chemin d'image invalide/);
});
