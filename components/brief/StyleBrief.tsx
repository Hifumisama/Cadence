"use client";

import "@/components/conception/conception.css";
import "./brief.css";
import { useState, useTransition } from "react";
import { modifierReferenceStyle } from "@/app/projects/actions";
import { urlMiniature } from "@/lib/thumbnails";

/** An image to show for the style: the project's presentation image, or the showcase image of a library style (`lib/styles/showcase.ts`). */
export type VignetteStyle = { id: string; libelle: string; teste: string; /** « 2:3 », « 16:9 »… */ aspect: string; /** Chemin sous `/api/media/styles/`. */ fichier: string };

export type StyleBriefVue = {
  nom: string;
  /** Image clause (English, long): generates the reference images. Empty for a project without design. */
  promptImage: string;
  /** Video clause (English, short): opens each clip description. */
  clause: string;
  /** The project's presentation image (first if it exists), then the library previews, in the order of the common scenes. */
  vignettes: VignetteStyle[];
  projectId: number;
  /** The author's own visual reference for the whole film (`projects.style_reference`), "" when none. */
  reference: string;
};

/** The author's reference for the film (« Final Fantasy XIV »): editable, unlike the library style. It replaces the style's name at the end of
 * every image and clip prompt; images already made are not redrawn. */
function ReferenceDuFilm({ projectId, reference }: { projectId: number; reference: string }) {
  const [valeur, setValeur] = useState(reference);
  const [enregistree, setEnregistree] = useState(reference);
  const [erreur, setErreur] = useState("");
  const [enCours, demarrer] = useTransition();
  const change = valeur.trim() !== enregistree.trim();
  const enregistrer = () =>
    demarrer(async () => {
      try {
        await modifierReferenceStyle(projectId, valeur);
        setEnregistree(valeur.trim());
        setErreur("");
      } catch {
        setErreur("La référence n'a pas pu être enregistrée.");
      }
    });
  return (
    <div className="cn-champ">
      <label htmlFor="reference-film">Référence du film : l&rsquo;univers visuel que toutes les images et tous les plans reprennent</label>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          id="reference-film"
          className="field"
          style={{ flex: "1 1 220px" }}
          value={valeur}
          maxLength={120}
          placeholder="Par exemple : Final Fantasy XIV"
          onChange={(e) => setValeur(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && change && !enCours) enregistrer();
          }}
        />
        <button type="button" className="bf-btn bf-btn-or bf-press" disabled={!change || enCours} onClick={enregistrer}>
          {enCours ? "Enregistrement…" : "Enregistrer"}
        </button>
      </div>
      <p className="bf-aide">
        {erreur ||
          (enregistree
            ? `Chaque prompt finit par « In the style of ${enregistree}. » à la place du nom du style. Les images déjà faites ne changent pas : régénère-les pour l'appliquer.`
            : "Vide : les prompts reprennent le nom du style de la bibliothèque.")}
      </p>
    </div>
  );
}

/** The project's style, FIXED (read-only), presented as in the creation assistant (/nouveau, « style » scene): the image and the name,
 * then the image clause and the video clause in full. If the style has several images (previews already generated), small
 * thumbnails let you see the other scenes; without an image, or with only one, there is no selector. The `cn-*` classes are
 * those of the design (conception.css). */
export function StyleBrief({ style }: { style: StyleBriefVue }) {
  const [choisie, setChoisie] = useState(0);
  const vignette = style.vignettes[choisie] ?? style.vignettes[0] ?? null;
  const url = (v: VignetteStyle, largeur: 384 | 768) => urlMiniature(`/api/media/styles/${v.fichier}`, largeur);

  return (
    <div className="bf-carte bf-style-vue bf-reveal">
      <div className="bf-style-visuel">
        {vignette ? (
          <>
            <span className="cn-apercu" style={{ display: "block", ["--ar" as string]: vignette.aspect.replace(":", " / ") }}>
              {/* eslint-disable-next-line @next/next/no-img-element -- media storage, resized by the route */}
              <img src={url(vignette, 768)} alt={`Aperçu du style ${style.nom || "du projet"} : ${vignette.libelle}`} decoding="async" />
            </span>
            {style.vignettes.length > 1 ? (
              <div className="cn-sujets bf-style-sujets" role="group" aria-label="Autres images du style">
                {style.vignettes.map((v, i) => (
                  <button key={v.id} type="button" className="cn-puce" aria-pressed={i === choisie} title={v.teste} onClick={() => setChoisie(i)}>
                    {v.libelle}
                  </button>
                ))}
              </div>
            ) : null}
            {vignette.teste ? <p className="bf-aide">{vignette.teste}</p> : null}
          </>
        ) : (
          <span className="cn-apercu is-vide" style={{ display: "block", ["--ar" as string]: "2 / 3" }}>
            <em>pas d&rsquo;aperçu</em>
          </span>
        )}
      </div>

      <div className="bf-style-texte">
        <div className="bf-tete">
          <span className="bf-etiquette">Style</span>
          <span className="bf-fige" title="Choisi à la conception du projet : il ne se modifie pas ici.">fixé</span>
        </div>
        <h3 className="bf-style-titre">{style.nom || "Style libre"}</h3>

        {style.projectId ? <ReferenceDuFilm projectId={style.projectId} reference={style.reference} /> : null}

        <div className="cn-champ">
          <span>Clause d&rsquo;image : génère les images de référence (personnages, lieux)</span>
          {style.promptImage ? (
            <p lang="en" className="bf-clause">
              {style.promptImage}
            </p>
          ) : (
            <p className="bf-aide">Pas de clause d&rsquo;image propre à ce projet : les images reprennent la clause vidéo.</p>
          )}
        </div>
        <div className="cn-champ">
          <span>Clause vidéo : ouvre chaque description de plan (le rendu seulement)</span>
          <p lang="en" className="bf-clause">
            {style.clause || "—"}
          </p>
        </div>
      </div>
    </div>
  );
}
