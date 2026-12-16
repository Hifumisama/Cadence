"use client";

import "./brief.css";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { modifierChampBrief } from "@/app/agents/actions";
import Link from "next/link";
import { Icone } from "@/components/ui/Icon";
import { AfficheFilm } from "./FilmPoster";
import { ResumeFilm } from "./FilmSummary";
import { urlMiniature } from "@/lib/thumbnails";
import { SECTIONS_BRIEF, type VueBrief } from "@/lib/agents/types";
import { EditeurBrief } from "./BriefEditor";
import { Sommaire, type EntreeSommaire } from "./Summary";
import { StyleBrief, type StyleBriefVue } from "./StyleBrief";
import { memeEdition, type Edition } from "./types";

type Objet = Record<string, unknown>;

/** A character or a set from the registry, as the brief shows it (read-only). */
export type EntreeRegistre = { code: string; type: "personnage" | "decor"; briefEntreeId: string | null; description: string; src: string | null };

/** « DEC_le_monde_de_l_avatar » → « Le monde de l avatar »: the readable name of an asset the brief does not know. */
const nomDepuisCode = (code: string): string => {
  const brut = code.replace(/^[A-Z]+_/, "").replace(/_/g, " ").trim();
  return brut ? brut[0]!.toUpperCase() + brut.slice(1) : code;
};

/** The « modifier » icon of a block, without a frame: the WHOLE block is clickable (the button extends to the whole
 * `.bf-cliquable` parent, see brief.css) and it switches to in-place editing. Remains a real button: keyboard focus, accessible name. */
function Zone({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="bf-zone" aria-label={`Modifier : ${label}`} title={disabled ? "Enregistre ou annule la modification en cours" : "Modifier"} onClick={onClick} disabled={disabled}>
      <Icone nom="modifier" taille={18} />
    </button>
  );
}

/** The cross that takes an entry out of the brief's list (the editor's « Retirer » stays): it asks once, in the card, before writing. */
function BoutonRetirer({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="bf-zone is-retirer" aria-label={`Retirer : ${label}`} title="Retirer du brief" onClick={onClick} disabled={disabled}>
      <Icone nom="fermer" taille={18} />
    </button>
  );
}

function BoutonAjouter({ label, onClick, disabled }: { label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="bf-btn bf-press" onClick={onClick} disabled={disabled}>
      <Icone nom="ajouter" taille={16} /> {label}
    </button>
  );
}

function TitreSection({ id, titre, children }: { id: string; titre: string; children?: React.ReactNode }) {
  return (
    <div className="bf-section-hd">
      <h2 id={id}>{titre}</h2>
      <hr className="bf-rule" />
      {children}
    </div>
  );
}

/** The design choices: changing them means redoing the project (the language touches all the dialogue, the duration the whole breakdown…). Frozen once
 * the interview is over: read-only here. */
const IDENTITE_FIGEE = ["langueDialogues", "dureeEpisodeSecondes", "genreTon"];

/** The brief page: a production dossier readable at a glance. A READ page, with a MANUAL correction in place (one click on
 * a block switches it to editing, one modification at a time) of the title, arc, characters and locations (when they do not come
 * from the registry) and notes. The style is set at design; the scene summary is read only. */
export function BriefDossier({
  projectId,
  nomProjet,
  brief,
  style,
  identiteFigee = false,
  registre = [],
  affiche = null,
  episodeId = null,
  resume = "",
}: {
  projectId: number;
  nomProjet: string;
  brief: VueBrief;
  style: StyleBriefVue;
  identiteFigee?: boolean;
  registre?: EntreeRegistre[];
  /** URL of the film's poster (resolved server side), or null: fallback gradient. */
  affiche?: string | null;
  /** The film's episode and its summary (`episodes.resume`): the summary is read and corrected here. */
  episodeId?: number | null;
  resume?: string;
}) {
  const router = useRouter();
  const c = brief.contenu;
  const donnees = c as unknown as Record<string, unknown>;
  const [edition, setEdition] = useState<Edition | null>(null);
  const [occupe, setOccupe] = useState(false);
  /** The entry whose cross was clicked, waiting for « Oui, retirer » (`section:index`). */
  const [aRetirer, setARetirer] = useState<string | null>(null);

  const libelle = (cle: string) => SECTIONS_BRIEF.find((s) => s.cle === cle)?.libelle ?? cle;
  const liste = (cle: string): Objet[] => (Array.isArray(donnees[cle]) ? (donnees[cle] as Objet[]) : []);
  const texte = (v: unknown) => (typeof v === "string" ? v : "");

  const personnages = liste("personnages");
  const lieux = liste("lieux");
  const notes = texte(donnees.notes);

  // The registry prevails as soon as it exists: locations = sets, characters = registry characters (the brief only keeps what it adds: role, voice…).
  const decors = registre.filter((a) => a.type === "decor");
  const persosRegistre = registre.filter((a) => a.type === "personnage");
  // A registry character shows its brief entry: the one whose id it keeps (ADR 0003), never found again by its name.
  const briefParId = new Map(personnages.flatMap((p, i) => (typeof p.id === "string" ? [[p.id, { p, i }] as const] : [])));
  const entreeDe = (a: EntreeRegistre) => (a.briefEntreeId ? briefParId.get(a.briefEntreeId) : undefined);
  const apparies = new Set(persosRegistre.flatMap((a) => { const e = entreeDe(a); return e ? [e.i] : []; }));
  const lieuxViaRegistre = decors.length > 0;
  const persosViaRegistre = persosRegistre.length > 0;

  // --- Writes (everything goes through modifierChampBrief: the written section switches to « fourni ») ---
  const enregistrer = async (cle: string, valeur: unknown): Promise<string | null> => {
    setOccupe(true);
    try {
      const r = await modifierChampBrief(projectId, cle, valeur);
      if (!r.ok) return r.erreur;
      router.refresh();
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "Erreur inattendue.";
    } finally {
      setOccupe(false);
    }
  };
  const retirer = (e: Edition): Promise<string | null> =>
    e.type === "element"
      ? enregistrer(
          e.cle,
          liste(e.cle).filter((_, i) => i !== e.index),
        )
      : Promise.resolve(null);

  const confirmationRetrait = (cle: string, index: number, nom: string) =>
    aRetirer === `${cle}:${index}` ? (
      <p className="bf-confirmer-retrait" role="alert">
        Retirer {nom || "cette entrée"} du brief ?{" "}
        <button type="button" className="bf-btn-texte is-danger" disabled={occupe} onClick={() => void retirer(E(cle, index)).then(() => setARetirer(null))}>
          Oui, retirer
        </button>{" "}
        <button type="button" className="bf-btn-texte" disabled={occupe} onClick={() => setARetirer(null)}>
          Non
        </button>
      </p>
    ) : null;

  // --- In-place editing ---
  const S = (cle: string): Edition => ({ type: "section", cle, titre: libelle(cle) });
  const E = (cle: string, index: number): Edition => ({ type: "element", cle, index });
  const enCours = (e: Edition) => memeEdition(edition, e);
  const verrou = occupe || edition !== null;
  const editeur = (e: Edition) => (
    <EditeurBrief key={`${e.type}-${e.cle}-${e.type === "section" ? "" : e.index}`} edition={e} contenu={c} onFermer={() => setEdition(null)} onEnregistrer={enregistrer} onRetirer={retirer} />
  );

  const carteRegistre = (a: EntreeRegistre, nom: string, complement?: React.ReactNode) => (
    <article key={a.code} className="bf-carte bf-reveal bf-registre">
      <Link href={`/p/${projectId}/assets/${a.code}`} className="bf-registre-lien" aria-label={`Ouvrir ${nom} dans le registre`}>
        <span className={`bf-registre-vignette${a.src ? "" : " is-vide"}`} aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element -- media storage, resized by the route */}
          {a.src ? <img src={urlMiniature(a.src, 192)} alt="" loading="lazy" decoding="async" /> : (nom.trim()[0] ?? "?").toUpperCase()}
        </span>
        <span className="bf-registre-corps">
          <h3>{nom}</h3>
          {complement}
          <p>{a.description || "Pas encore de description."}</p>
        </span>
      </Link>
    </article>
  );
  const lienRegistre = (
    <Link href={`/p/${projectId}/assets`} className="bf-btn bf-press">
      Ouvrir le registre
    </Link>
  );

  const faits: { cle: string; label: string; valeur: string }[] = [
    { cle: "langueDialogues", label: "Langue des dialogues", valeur: texte(c.langueDialogues) },
    { cle: "dureeEpisodeSecondes", label: "Durée", valeur: c.dureeEpisodeSecondes ? `${c.dureeEpisodeSecondes} s` : "" },
    { cle: "genreTon", label: "Genre et ton", valeur: texte(c.genreTon) },
  ];

  const entrees: EntreeSommaire[] = [
    { id: "bf-haut", label: "Vue d'ensemble" },
    { id: "bf-style", label: "Style" },
    { id: "bf-resume", label: "Résumé" },
    { id: "bf-personnages", label: "Personnages", compte: persosViaRegistre ? persosRegistre.length + personnages.filter((_, i) => !apparies.has(i)).length : personnages.length },
    { id: "bf-lieux", label: "Lieux", compte: lieuxViaRegistre ? decors.length : lieux.length },
    { id: "bf-notes", label: "Notes du projet" },
  ];

  return (
    <div className="bf-page">
      <div className="bf-layout">
        <Sommaire entrees={entrees} />

        <div className="bf-contenu">
          <section id="bf-haut" className="bf-hero has-affiche">
            <div className="bf-hero-texte">
              <p className="bf-etiquette bf-in bf-d1">Brief du projet · {brief.statut === "brouillon" ? "brouillon" : `version ${brief.version}`}</p>

              {enCours(S("titre")) ? (
                <div className="bf-edition bf-bloc">{editeur(S("titre"))}</div>
              ) : (
                <div className="bf-titre-ligne bf-cliquable bf-in bf-d2">
                  <h1>{c.titre || nomProjet}</h1>
                  <Zone label="le titre" onClick={() => setEdition(S("titre"))} disabled={verrou} />
                </div>
              )}
              <span className="bf-filet" aria-hidden="true" />

              {enCours(S("arc")) ? (
                <div className="bf-edition bf-bloc">{editeur(S("arc"))}</div>
              ) : (
                <div className="bf-arc-bloc bf-cliquable bf-in bf-d3">
                  <div className="bf-tete">
                    <span className="bf-etiquette">L&rsquo;arc</span>
                    <Zone label="l'arc" onClick={() => setEdition(S("arc"))} disabled={verrou} />
                  </div>
                  <p className="bf-arc">{texte(c.arc) || "Pas encore d'arc."}</p>
                </div>
              )}

              <div className="bf-faits bf-in bf-d4">
                {faits.map((f) =>
                  enCours(S(f.cle)) && !(identiteFigee && IDENTITE_FIGEE.includes(f.cle)) ? (
                    <div key={f.cle} className="bf-fait bf-edition">
                      {editeur(S(f.cle))}
                    </div>
                  ) : (
                    <div key={f.cle} className="bf-fait bf-cliquable">
                      <div className="bf-tete">
                        <span className="bf-etiquette">{f.label}</span>
                        {identiteFigee && IDENTITE_FIGEE.includes(f.cle) ? (
                          <span className="bf-fige" title="Choisi à la conception : le changer reviendrait à refaire le projet.">fixé</span>
                        ) : (
                          <Zone label={f.label} onClick={() => setEdition(S(f.cle))} disabled={verrou} />
                        )}
                      </div>
                      <span className={`bf-fait-valeur${f.valeur ? "" : " is-vide"}`}>{f.valeur || "À définir"}</span>
                    </div>
                  ),
                )}
              </div>
            </div>
            <AfficheFilm projectId={projectId} titre={nomProjet} src={affiche} />
          </section>

          <section id="bf-style" className="bf-section" aria-labelledby="bf-t-style">
            <TitreSection id="bf-t-style" titre="Style" />
            <StyleBrief style={style} />
          </section>

          <section id="bf-resume" className="bf-section" aria-labelledby="bf-t-resume">
            <TitreSection id="bf-t-resume" titre="Résumé" />
            {episodeId != null ? <ResumeFilm episodeId={episodeId} resume={resume} disabled={verrou} /> : <p className="bf-vide">Ce projet n&rsquo;a pas encore d&rsquo;épisode : le résumé viendra avec lui.</p>}
          </section>

          <section id="bf-personnages" className="bf-section" aria-labelledby="bf-t-personnages">
            <TitreSection id="bf-t-personnages" titre="Personnages">
              {persosViaRegistre ? lienRegistre : <BoutonAjouter label="Ajouter" onClick={() => setEdition(E("personnages", personnages.length))} disabled={verrou} />}
            </TitreSection>
            {persosViaRegistre ? <p className="bf-aide">Vue du registre : c&rsquo;est là que les personnages se modifient (description, image, voix).</p> : null}
            {personnages.length === 0 && !persosViaRegistre && !enCours(E("personnages", 0)) ? <p className="bf-vide">Aucun personnage dans le brief.</p> : null}
            <div className="bf-grille">
              {persosRegistre.map((a) => {
                const lie = entreeDe(a)?.p;
                return carteRegistre(a, lie ? texte(lie.nom) || nomDepuisCode(a.code) : nomDepuisCode(a.code), lie && texte(lie.role) ? <p className="bf-registre-role">{texte(lie.role)}</p> : undefined);
              })}
              {personnages.map((p, i) =>
                persosViaRegistre && apparies.has(i) ? null : enCours(E("personnages", i)) ? (
                  <article key={i} id={`bf-personnages-${i}`} className="bf-carte bf-edition">
                    {editeur(E("personnages", i))}
                  </article>
                ) : (
                  <article key={i} id={`bf-personnages-${i}`} className="bf-carte bf-cliquable bf-reveal">
                    <header className="bf-perso-hd">
                      <span className="bf-monogramme" aria-hidden="true">
                        {(texte(p.nom).trim()[0] ?? "?").toUpperCase()}
                      </span>
                      <div>
                        <div className="bf-tete">
                          <h3>{texte(p.nom) || "Sans nom"}</h3>
                        </div>
                        <p>{texte(p.role)}</p>
                      </div>
                      <span className="bf-actions">
                        <Zone label={texte(p.nom) || `personnage ${i + 1}`} onClick={() => setEdition(E("personnages", i))} disabled={verrou} />
                        <BoutonRetirer label={texte(p.nom) || `personnage ${i + 1}`} onClick={() => setARetirer(`personnages:${i}`)} disabled={verrou} />
                      </span>
                    </header>
                    {confirmationRetrait("personnages", i, texte(p.nom))}
                    <dl className="bf-def">
                      <dt>Reconnaissable</dt>
                      <dd>{texte(p.reconnaissable) || "—"}</dd>
                      <dt>Voix</dt>
                      <dd>{texte(p.voix) || "—"}</dd>
                    </dl>
                  </article>
                ),
              )}
              {enCours(E("personnages", personnages.length)) ? <article className="bf-carte bf-edition">{editeur(E("personnages", personnages.length))}</article> : null}
            </div>
          </section>

          <section id="bf-lieux" className="bf-section" aria-labelledby="bf-t-lieux">
            <TitreSection id="bf-t-lieux" titre="Lieux">
              {lieuxViaRegistre ? lienRegistre : <BoutonAjouter label="Ajouter" onClick={() => setEdition(E("lieux", lieux.length))} disabled={verrou} />}
            </TitreSection>
            {lieuxViaRegistre ? <p className="bf-aide">Vue du registre : les lieux sont les décors, et c&rsquo;est là qu&rsquo;ils se modifient.</p> : null}
            {lieux.length === 0 && !lieuxViaRegistre && !enCours(E("lieux", 0)) ? <p className="bf-vide">Aucun lieu dans le brief.</p> : null}
            <div className="bf-grille">
              {lieuxViaRegistre ? decors.map((a) => carteRegistre(a, nomDepuisCode(a.code))) : null}
              {(lieuxViaRegistre ? [] : lieux).map((l, i) =>
                enCours(E("lieux", i)) ? (
                  <article key={i} id={`bf-lieux-${i}`} className="bf-carte bf-edition">
                    {editeur(E("lieux", i))}
                  </article>
                ) : (
                  <article key={i} id={`bf-lieux-${i}`} className="bf-carte bf-cliquable bf-reveal">
                    <header className="bf-perso-hd">
                      <div className="bf-tete">
                        <h3>{texte(l.nom) || "Sans nom"}</h3>
                      </div>
                      <span className="bf-actions">
                        <Zone label={texte(l.nom) || `lieu ${i + 1}`} onClick={() => setEdition(E("lieux", i))} disabled={verrou} />
                        <BoutonRetirer label={texte(l.nom) || `lieu ${i + 1}`} onClick={() => setARetirer(`lieux:${i}`)} disabled={verrou} />
                      </span>
                    </header>
                    {confirmationRetrait("lieux", i, texte(l.nom))}
                    <p>{texte(l.description)}</p>
                  </article>
                ),
              )}
              {enCours(E("lieux", lieux.length)) ? <article className="bf-carte bf-edition">{editeur(E("lieux", lieux.length))}</article> : null}
            </div>
          </section>

          <section id="bf-notes" className="bf-section" aria-labelledby="bf-t-notes">
            <TitreSection id="bf-t-notes" titre="Notes du projet" />
            {enCours(S("notes")) ? (
              <div className="bf-carte bf-edition">{editeur(S("notes"))}</div>
            ) : notes.trim() ? (
              <article className="bf-carte bf-cliquable bf-reveal bf-notes">
                <p>{notes}</p>
                <Zone label="les notes du projet" onClick={() => setEdition(S("notes"))} disabled={verrou} />
              </article>
            ) : (
              <div className="bf-vide-boite">
                <p>Rien pour l&rsquo;instant. Ces notes sont à toi : l&rsquo;agent ne les écrit jamais, mais il les relit chaque fois qu&rsquo;il travaille sur ton projet.</p>
                <BoutonAjouter label="Ajouter une note" onClick={() => setEdition(S("notes"))} disabled={verrou} />
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
