"use client";

import { useRouter } from "next/navigation";
import { useId, useMemo, useState, useTransition } from "react";
import { enregistrerFicheAsset } from "@/app/assets/identity-actions";
import {
  LIBELLE_ROLE_COULEUR,
  NATURES,
  SEXES,
  champsModifies,
  effetsDesChamps,
  normaliserFiche,
  rolesDeNature,
  type CouleurFiche,
  type FicheIdentite as Fiche,
  type NatureFiche,
} from "@/lib/assets/identity-sheet";

const MAX_COULEURS = 5;
const MAX_PIECES = 8;

const NON_PRECISE = <span className="fi-vide">Non précisé</span>;
const parLigne = (liste: string[]): string => liste.join("\n");
const depuisLignes = (t: string): string[] => t.split("\n").map((l) => l.trim()).filter(Boolean);

/** The colour of a chart a text talks about (« Bracelets orange vif aux avant-bras » → orange vif): the longest name the text contains. */
function couleurCitee(texte: string, palette: readonly CouleurFiche[]): string | null {
  const bas = texte.toLowerCase();
  const trouvee = [...palette].filter((c) => c.nom && bas.includes(c.nom.toLowerCase())).sort((a, b) => b.nom.length - a.nom.length)[0];
  return trouvee?.hex ?? null;
}

function Pastille({ hex }: { hex: string | null }) {
  return hex ? <span className="fi-pastille" style={{ background: hex }} aria-hidden="true" /> : <span className="fi-pastille sans" aria-hidden="true" />;
}

function Donnee({ libelle, children }: { libelle: string; children: React.ReactNode }) {
  return (
    <>
      <dt>{libelle}</dt>
      <dd>{children}</dd>
    </>
  );
}

type Onglet = "vetements" | "matieres" | "accessoires";
const ONGLETS: { id: Onglet; libelle: string }[] = [
  { id: "vetements", libelle: "Vêtements" },
  { id: "matieres", libelle: "Matières" },
  { id: "accessoires", libelle: "Accessoires" },
];

function Lecture({ fiche }: { fiche: Fiche }) {
  const [onglet, setOnglet] = useState<Onglet>("vetements");
  const hexDe = (nom: string): string | null => fiche.palette.find((c) => c.nom === nom)?.hex ?? null;
  const natureLibelle = NATURES.find((n) => n.valeur === fiche.nature)?.libelle ?? fiche.nature;
  return (
    <div className="fi-grille">
      <article className="fi-carte">
        <h3 className="fi-titre-petit">Identité</h3>
        <dl className="fi-donnees">
          <Donnee libelle="Sexe">{fiche.sexe || NON_PRECISE}</Donnee>
          <Donnee libelle="Nature">{natureLibelle}</Donnee>
          <Donnee libelle="Âge">{fiche.age || NON_PRECISE}</Donnee>
          <Donnee libelle="Rôle">{fiche.role || NON_PRECISE}</Donnee>
        </dl>
        <p className="fi-signe">{fiche.reconnaissable ? `« ${fiche.reconnaissable} »` : NON_PRECISE}</p>
      </article>

      <article className="fi-carte">
        <h3 className="fi-titre-petit">Silhouette et visage</h3>
        <dl className="fi-donnees">
          <Donnee libelle="Silhouette">{fiche.silhouette || NON_PRECISE}</Donnee>
          <Donnee libelle="Visage">{fiche.visage || NON_PRECISE}</Donnee>
          <Donnee libelle="Cheveux">{fiche.cheveux || NON_PRECISE}</Donnee>
          <Donnee libelle="Peau">{fiche.peau || NON_PRECISE}</Donnee>
        </dl>
      </article>

      <article className="fi-carte">
        <div role="tablist" aria-label="Tenue" className="fi-onglets">
          {ONGLETS.map((o) => (
            <button key={o.id} type="button" role="tab" id={`fi-onglet-${o.id}`} aria-selected={onglet === o.id} aria-controls="fi-panneau-tenue" className={onglet === o.id ? "actif" : ""} onClick={() => setOnglet(o.id)}>
              {o.libelle}
            </button>
          ))}
        </div>
        <div role="tabpanel" id="fi-panneau-tenue" aria-labelledby={`fi-onglet-${onglet}`}>
          {onglet === "vetements" ? (
            fiche.vetements.length ? (
              <ul className="fi-liste">
                {fiche.vetements.map((p) => (
                  <li key={p.piece}>
                    <Pastille hex={hexDe(p.couleur)} />
                    {p.piece}
                  </li>
                ))}
              </ul>
            ) : (
              NON_PRECISE
            )
          ) : onglet === "matieres" ? (
            fiche.matieres.length ? (
              <ul className="fi-liste">
                {fiche.matieres.map((m) => (
                  <li key={m}>{m}</li>
                ))}
              </ul>
            ) : (
              NON_PRECISE
            )
          ) : fiche.accessoires.length ? (
            <ul className="fi-liste">
              {fiche.accessoires.map((a) => {
                const hex = couleurCitee(a, fiche.palette);
                return (
                  <li key={a}>
                    {hex ? <Pastille hex={hex} /> : null}
                    {a}
                  </li>
                );
              })}
            </ul>
          ) : (
            NON_PRECISE
          )}
        </div>
      </article>

      <article className="fi-carte">
        <h3 className="fi-titre-petit">Gestuelle</h3>
        <p className="fi-texte">{fiche.gestuelle || NON_PRECISE}</p>
      </article>

      <article className="fi-carte">
        <h3 className="fi-titre-petit">Voix</h3>
        <p className="fi-texte">{fiche.voix || NON_PRECISE}</p>
      </article>

      <article className="fi-carte">
        <h3 className="fi-titre-petit">Palette</h3>
        {fiche.palette.length ? (
          <ul className="fi-palette">
            {fiche.palette.map((c) => (
              <li key={c.nom}>
                <span className="fi-echantillon" style={{ background: c.hex }} title={`${c.nom} · ${c.hex}`} />
                <span className="fi-role">{LIBELLE_ROLE_COULEUR[c.role] ?? c.role}</span>
                <span className="fi-nom-couleur">{c.nom}</span>
              </li>
            ))}
          </ul>
        ) : (
          NON_PRECISE
        )}
      </article>
    </div>
  );
}

function Champ({ id, libelle, aide, children }: { id: string; libelle: string; aide?: string; children: React.ReactNode }) {
  return (
    <div className="fi-champ">
      <label htmlFor={id}>
        {libelle}
        {aide ? <span className="fi-aide-champ"> ({aide})</span> : null}
      </label>
      {children}
    </div>
  );
}

function Edition({ base, brouillon, setBrouillon, aImage, assetId, fermer }: { base: Fiche; brouillon: Fiche; setBrouillon: (f: Fiche) => void; aImage: boolean; assetId: number; fermer: () => void }) {
  const router = useRouter();
  const uid = useId();
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, startTransition] = useTransition();
  const champs = useMemo(() => champsModifies(base, brouillon), [base, brouillon]);
  const effets = effetsDesChamps(champs, aImage);
  const id = (nom: string) => `${uid}-${nom}`;
  const maj = <K extends keyof Fiche>(cle: K, valeur: Fiche[K]) => setBrouillon({ ...brouillon, [cle]: valeur });

  const roles = rolesDeNature(brouillon.nature);
  const rolesLibres = roles.filter((r) => !brouillon.palette.some((c) => c.role === r));
  const majCouleur = (i: number, partie: Partial<CouleurFiche>) => {
    const ancienne = brouillon.palette[i]!;
    const palette = brouillon.palette.map((c, j) => (j === i ? { ...c, ...partie } : c));
    // A garment that named this colour follows its renaming.
    const vetements = partie.nom === undefined ? brouillon.vetements : brouillon.vetements.map((p) => (p.couleur === ancienne.nom ? { ...p, couleur: partie.nom! } : p));
    setBrouillon({ ...brouillon, palette, vetements });
  };
  const retirerCouleur = (i: number) => {
    const retiree = brouillon.palette[i]!;
    setBrouillon({
      ...brouillon,
      palette: brouillon.palette.filter((_, j) => j !== i),
      vetements: brouillon.vetements.map((p) => (p.couleur === retiree.nom ? { ...p, couleur: "" } : p)),
    });
  };
  const ajouterCouleur = () => {
    const role = rolesLibres[0];
    if (!role) return;
    maj("palette", [...brouillon.palette, { nom: `Couleur ${brouillon.palette.length + 1}`, hex: "#808080", role }]);
  };
  const majPiece = (i: number, partie: Partial<Fiche["vetements"][number]>) => maj("vetements", brouillon.vetements.map((p, j) => (j === i ? { ...p, ...partie } : p)));

  const enregistrer = () =>
    startTransition(async () => {
      setErreur(null);
      const r = await enregistrerFicheAsset(assetId, normaliserFiche(base), normaliserFiche(brouillon));
      if (r.ok) {
        fermer();
        router.refresh();
      } else setErreur(r.erreur);
    });

  const couleursDispo = brouillon.palette.map((c) => c.nom);
  const inconnues = brouillon.vetements.map((p) => p.couleur).filter((c) => c && !couleursDispo.includes(c));
  const sexes = SEXES.includes(brouillon.sexe as (typeof SEXES)[number]) || !brouillon.sexe ? SEXES : [...SEXES, brouillon.sexe];

  return (
    <form className="fi-form" onSubmit={(e) => { e.preventDefault(); if (champs.length) enregistrer(); }}>
      <div className="fi-grille">
        <fieldset className="fi-carte">
          <legend className="fi-titre-petit">Identité</legend>
          <div className="fi-deux">
            <Champ id={id("sexe")} libelle="Sexe">
              <select id={id("sexe")} className="field" value={brouillon.sexe} onChange={(e) => maj("sexe", e.target.value)}>
                <option value="">—</option>
                {sexes.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </Champ>
            <Champ id={id("nature")} libelle="Nature">
              <select id={id("nature")} className="field" value={brouillon.nature} onChange={(e) => maj("nature", e.target.value as NatureFiche)}>
                {NATURES.map((n) => (
                  <option key={n.valeur} value={n.valeur}>{n.libelle}</option>
                ))}
              </select>
            </Champ>
          </div>
          <Champ id={id("age")} libelle="Âge">
            <textarea id={id("age")} className="field" rows={1} value={brouillon.age} onChange={(e) => maj("age", e.target.value)} />
          </Champ>
          <Champ id={id("role")} libelle="Rôle">
            <textarea id={id("role")} className="field" rows={1} value={brouillon.role} onChange={(e) => maj("role", e.target.value)} />
          </Champ>
          <Champ id={id("signe")} libelle="Ce qui le rend reconnaissable">
            <textarea id={id("signe")} className="field" rows={2} value={brouillon.reconnaissable} onChange={(e) => maj("reconnaissable", e.target.value)} />
          </Champ>
          <div className="fi-champ">
            <span className="fi-etiquette">Palette</span>
            <ul className="fi-palette-edition">
              {brouillon.palette.map((c, i) => (
                <li key={`${c.role}-${i}`}>
                  <input type="color" value={c.hex} aria-label={`Couleur ${c.nom || "sans nom"}, ${LIBELLE_ROLE_COULEUR[c.role] ?? c.role}`} onChange={(e) => majCouleur(i, { hex: e.target.value })} />
                  <input type="text" className="field" value={c.nom} maxLength={40} aria-label={`Nom de la couleur, ${LIBELLE_ROLE_COULEUR[c.role] ?? c.role}`} onChange={(e) => majCouleur(i, { nom: e.target.value })} />
                  <span className="fi-role">{LIBELLE_ROLE_COULEUR[c.role] ?? c.role}</span>
                  <button type="button" className="btn btn-fant btn-sm" aria-label={`Retirer la couleur ${c.nom}`} onClick={() => retirerCouleur(i)}>Retirer</button>
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-fant btn-sm fi-ajout" disabled={brouillon.palette.length >= MAX_COULEURS || rolesLibres.length === 0} onClick={ajouterCouleur}>
              Ajouter une couleur
            </button>
          </div>
        </fieldset>

        <fieldset className="fi-carte">
          <legend className="fi-titre-petit">Silhouette et visage</legend>
          <Champ id={id("silhouette")} libelle="Silhouette">
            <textarea id={id("silhouette")} className="field" rows={2} value={brouillon.silhouette} onChange={(e) => maj("silhouette", e.target.value)} />
          </Champ>
          <Champ id={id("visage")} libelle="Visage" aide="des traits, pas une attitude">
            <textarea id={id("visage")} className="field" rows={2} value={brouillon.visage} onChange={(e) => maj("visage", e.target.value)} />
          </Champ>
          <Champ id={id("cheveux")} libelle="Cheveux">
            <textarea id={id("cheveux")} className="field" rows={2} value={brouillon.cheveux} onChange={(e) => maj("cheveux", e.target.value)} />
          </Champ>
          <Champ id={id("peau")} libelle="Peau">
            <textarea id={id("peau")} className="field" rows={1} value={brouillon.peau} onChange={(e) => maj("peau", e.target.value)} />
          </Champ>
        </fieldset>

        <fieldset className="fi-carte">
          <legend className="fi-titre-petit">Tenue</legend>
          <div className="fi-champ">
            <span className="fi-etiquette">Vêtements</span>
            <ul className="fi-pieces">
              {brouillon.vetements.map((p, i) => (
                <li key={i}>
                  <input type="text" className="field" value={p.piece} maxLength={300} aria-label={`Vêtement ${i + 1}`} onChange={(e) => majPiece(i, { piece: e.target.value })} />
                  <select className="field" value={p.couleur} aria-label={`Couleur du vêtement ${i + 1}`} onChange={(e) => majPiece(i, { couleur: e.target.value })}>
                    <option value="">Sans couleur</option>
                    {couleursDispo.filter(Boolean).map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                    {inconnues.includes(p.couleur) ? <option value={p.couleur}>{p.couleur}</option> : null}
                  </select>
                  <button type="button" className="btn btn-fant btn-sm" aria-label={`Retirer le vêtement ${i + 1}`} onClick={() => maj("vetements", brouillon.vetements.filter((_, j) => j !== i))}>Retirer</button>
                </li>
              ))}
            </ul>
            <button type="button" className="btn btn-fant btn-sm fi-ajout" disabled={brouillon.vetements.length >= MAX_PIECES} onClick={() => maj("vetements", [...brouillon.vetements, { piece: "", couleur: "" }])}>
              Ajouter une pièce
            </button>
          </div>
          <Champ id={id("matieres")} libelle="Matières" aide="une par ligne">
            <textarea id={id("matieres")} className="field" rows={3} value={parLigne(brouillon.matieres)} onChange={(e) => maj("matieres", depuisLignes(e.target.value))} />
          </Champ>
          <Champ id={id("accessoires")} libelle="Accessoires" aide="un par ligne">
            <textarea id={id("accessoires")} className="field" rows={3} value={parLigne(brouillon.accessoires)} onChange={(e) => maj("accessoires", depuisLignes(e.target.value))} />
          </Champ>
        </fieldset>

        <fieldset className="fi-carte">
          <legend className="fi-titre-petit">Jeu</legend>
          <Champ id={id("gestuelle")} libelle="Gestuelle">
            <textarea id={id("gestuelle")} className="field" rows={4} value={brouillon.gestuelle} onChange={(e) => maj("gestuelle", e.target.value)} />
          </Champ>
          <Champ id={id("voix")} libelle="Voix">
            <textarea id={id("voix")} className="field" rows={3} value={brouillon.voix} onChange={(e) => maj("voix", e.target.value)} />
          </Champ>
        </fieldset>
      </div>

      <div className="fi-bandeau" role="status">
        <div className="fi-bandeau-texte">
          <strong>{effets.titre}</strong>
          <span className="fi-bandeau-aide">
            Plus simple à dire qu&rsquo;à écrire ? <a href="#atelier-asset">Demande à l&rsquo;artiste</a> : la discussion de l&rsquo;atelier propose ses corrections de fiche, champ par champ.
          </span>
          {effets.visible ? <span>{effets.visible}</span> : null}
          {effets.jeu ? <span>{effets.jeu}</span> : null}
          {erreur ? (
            <span className="bf-erreur" role="alert">
              {erreur}
            </span>
          ) : null}
        </div>
        <button type="submit" className="btn btn-trait" disabled={envoi || champs.length === 0}>
          {envoi ? "…" : "Enregistrer"}
        </button>
        <button type="button" className="btn" onClick={fermer} disabled={envoi}>
          Annuler
        </button>
      </div>
    </form>
  );
}

/** « Fiche · apparence et jeu » (ticket 05): the character's brief entry, read then editable. The sheet saves as a whole (the entry is the source;
 * the mini sheet and the description follow, lib/assets/identity-sheet-apply.ts). */
export function FicheIdentite({ assetId, fiche, aImage }: { assetId: number; fiche: Fiche; aImage: boolean }) {
  const [edition, setEdition] = useState(false);
  const [brouillon, setBrouillon] = useState<Fiche>(fiche);

  return (
    <section className="fi" aria-label="Fiche · apparence et jeu">
      <div className="fi-tete">
        <h2 className="fi-titre">Fiche · apparence et jeu</h2>
        <span className="aide">Tirée du brief</span>
        {edition ? (
          <span className="fi-etat">En modification</span>
        ) : (
          <button
            type="button"
            className="btn btn-sm fi-modifier"
            onClick={() => {
              setBrouillon(fiche);
              setEdition(true);
            }}
          >
            Modifier la fiche
          </button>
        )}
      </div>
      {edition ? <Edition base={fiche} brouillon={brouillon} setBrouillon={setBrouillon} aImage={aImage} assetId={assetId} fermer={() => setEdition(false)} /> : <Lecture fiche={fiche} />}
    </section>
  );
}
