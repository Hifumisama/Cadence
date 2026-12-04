"use client";

import { useState, type ReactNode } from "react";
import * as view from "@/lib/agents/sheet-card-view";
import type { FieldKey, SheetField } from "@/lib/agents/sheet-card-view";
import { DAY_MOMENTS, GENDERS, MAX_POWERS, WEATHERS, type CharacterShape, type CharacterVariant, type PaletteRole, type PlaceShape, type SheetVariant } from "@/lib/agents/visual-sheet";
import { SheetMarker } from "./SheetMarker";

/** The body of a mini sheet (mock-up v7): drawing and palette in a column, the fields beside them, each retouched in place. `reference`: what
 * the fields are compared with (« retouché »). `before`: the validated values a proposed change replaces (highlighted, old value struck). */
export function SheetBody({
  variant,
  reference,
  before,
  editable,
  required,
  change,
}: {
  variant: SheetVariant;
  reference?: SheetVariant;
  before?: SheetVariant;
  editable: boolean;
  /** The sheet is about to be validated: what is still empty is pointed out. */
  required?: boolean;
  change: (v: SheetVariant) => void;
}) {
  const missing: string[] = required ? view.missingRequired(variant) : [];
  const [open, setOpen] = useState<FieldKey | null>(null);
  const [role, setRole] = useState<PaletteRole | null>(null);
  // What the variant said under its other nature, so that going there and back loses nothing.
  const [otherNature, setOtherNature] = useState<CharacterVariant>();
  const roles = view.paletteRoles(variant);
  const editedRole = editable && role && roles.includes(role) ? role : null;
  const proposedFields = before ? view.changedFields(before, variant) : null;
  const proposedRoles = before ? view.changedRoles(before, variant) : null;
  const retouched = editable && reference ? view.changedFields(reference, variant) : null;
  const openRole = (r: PaletteRole) => {
    setOpen(null);
    setRole((x) => (x === r ? null : r));
  };

  const cell = (f: SheetField) => {
    const isOpen = editable && open === f.key;
    const proposed = !!proposedFields?.has(f.key);
    const color = f.color ? view.colorOf(variant, f.color) : undefined;
    const toPalette = f.key === "peau";
    const empty = missing.includes(f.key);
    return (
      <div key={f.key} className={`mf-champ is-${isOpen ? "full" : f.width}`}>
        <button
          type="button"
          className={`mf-cel${proposed ? " is-propose" : ""}${empty ? " is-manquant" : ""}`}
          aria-expanded={toPalette ? editedRole === "peau" : isOpen}
          disabled={!editable}
          onClick={() => {
            if (toPalette) return openRole("peau");
            setRole(null);
            setOpen(isOpen ? null : f.key);
          }}
        >
          <span className="mf-cel-nom">
            {f.label}
            {proposed ? <em> · proposé</em> : retouched?.has(f.key) ? <span> · retouché</span> : null}
            {empty ? <strong> · à remplir</strong> : null}
          </span>
          <span className="mf-cel-valeur">
            {color ? <Swatch hex={color.hex} /> : null}
            <span>{view.fieldText(variant, f.key)}</span>
          </span>
          {proposed ? <s className="mf-avant">Avant : {view.fieldText(before!, f.key) || "—"}</s> : null}
        </button>
        {isOpen ? <FieldEditor key={f.key} field={f} variant={variant} change={change} openRole={openRole} close={() => setOpen(null)} /> : null}
      </div>
    );
  };

  const fields = view.sheetFields(variant.nature);
  const details = fields.filter((f) => f.detail);
  const auto = view.autoShape(variant);

  return (
    <div className={`mf-corps ${variant.nature === "lieu" ? "is-decor" : "is-perso"}`}>
      <div className="mf-zone-rep">
        <SheetMarker variant={variant} size="card" />
        {editable ? (
          <label className="mf-forme">
            {variant.nature === "lieu" ? "Décor dessiné" : "Silhouette dessinée"}
            <select
              value={variant.repere ?? ""}
              onChange={(e) => {
                const shape = e.target.value;
                if (variant.nature === "lieu") change({ ...variant, repere: (shape || undefined) as PlaceShape | undefined });
                else change({ ...variant, repere: (shape || undefined) as CharacterShape | undefined });
              }}
            >
              <option value="">Proposée ({view.SHAPE_LABELS[auto].toLowerCase()})</option>
              {view.shapesFor(variant.nature).map((s) => <option key={s} value={s}>{view.SHAPE_LABELS[s]}</option>)}
            </select>
          </label>
        ) : null}
      </div>

      <div className="mf-zone-pal">
        <div className="mf-palette">
          {roles.map((r) => {
            const color = view.colorOf(variant, r);
            const was = proposedRoles?.has(r) ? view.colorOf(before!, r) : undefined;
            return (
              <button key={r} type="button" className={`mf-pal${proposedRoles?.has(r) ? " is-propose" : ""}`} aria-pressed={editedRole === r} disabled={!editable} onClick={() => openRole(r)}>
                <Swatch hex={color?.hex} large />
                <span>
                  <span className="mf-cel-nom">{view.roleLabel(variant.nature, r)}</span>
                  <span className="mf-pal-nom">{color?.nom ?? "à choisir"}</span>
                  {was ? <s className="mf-avant">Avant : {was.nom}</s> : null}
                </span>
              </button>
            );
          })}
        </div>
        {missing.includes("palette") ? <p className="mf-manque">Choisis au moins une couleur.</p> : null}
        {editedRole ? <PaletteEditor key={editedRole} variant={variant} role={editedRole} change={change} close={() => setRole(null)} /> : null}
      </div>

      <div className="mf-zone-champs">
        {variant.nature !== "lieu" ? (
          <div className="mf-nature" role="group" aria-label="Nature">
            <span className="mf-cel-nom">Nature</span>
            {(["humanoide", "creature"] as const).map((n) => (
              <Chip
                key={n}
                on={variant.nature === n}
                disabled={!editable}
                click={() => {
                  if (variant.nature === n) return;
                  setOpen(null);
                  setRole(null);
                  setOtherNature(variant);
                  change({ ...view.switchNature(variant, n, otherNature), repere: undefined });
                }}
              >
                {n === "humanoide" ? "Humanoïde" : "Animal / créature"}
              </Chip>
            ))}
            {before && before.nature !== variant.nature ? <s className="mf-avant">Avant : {before.nature === "humanoide" ? "Humanoïde" : "Animal / créature"}</s> : null}
          </div>
        ) : null}
        <div className="mf-champs">
          {fields.filter((f) => !f.detail).map(cell)}
          {details.length ? <p className="mf-section">Détails</p> : null}
          {details.map(cell)}
        </div>
      </div>
    </div>
  );
}

export function Swatch({ hex, large }: { hex?: string; large?: boolean }) {
  return (
    <svg aria-hidden="true" className={`mf-pastille-couleur${large ? " is-grande" : ""}${hex ? "" : " is-vide"}`} viewBox="0 0 10 10">
      <rect width="10" height="10" fill={hex ?? "transparent"} />
    </svg>
  );
}

function Chip({ on, click, disabled, children }: { on?: boolean; click: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button type="button" className="mf-puce" aria-pressed={on} disabled={disabled} onClick={click}>
      {children}
    </button>
  );
}

function Chips({ label, choices, on, click }: { label?: string; choices: readonly string[]; on?: (c: string) => boolean; click: (c: string) => void }) {
  return (
    <div className="mf-rangee">
      {label ? <span className="mf-cel-nom">{label}</span> : null}
      <div>
        {choices.map((c) => (
          <Chip key={c} on={on ? on(c) : undefined} click={() => click(c)}>
            {on ? c : `+ ${c}`}
          </Chip>
        ))}
      </div>
    </div>
  );
}

/** Free text: a box that grows with its content, so nothing is ever cut. */
function Text({ label, value, placeholder, change }: { label: string; value: string; placeholder?: string; change: (v: string) => void }) {
  return <textarea className="mf-saisie" rows={Math.max(1, Math.ceil(value.length / 34))} aria-label={label} placeholder={placeholder ?? label} value={value} onChange={(e) => change(e.target.value.replace(/\n/g, " "))} />;
}

function TagList({ tags }: { tags: { label: string; before?: ReactNode; remove: () => void }[] }) {
  if (!tags.length) return null;
  return (
    <ul className="mf-etiquettes">
      {tags.map((t, i) => (
        <li key={`${t.label}-${i}`}>
          {t.before}
          <span>{t.label}</span>
          <button type="button" className="mf-mini" aria-label={`Retirer ${t.label}`} onClick={t.remove}>
            <svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M6 6l12 12M18 6L6 18" /></svg>
          </button>
        </li>
      ))}
    </ul>
  );
}

function AddTag({ placeholder, full, add }: { placeholder: string; full?: boolean; add: (t: string) => void }) {
  const [text, setText] = useState("");
  const send = () => {
    if (!text.trim() || full) return;
    add(text);
    setText("");
  };
  return (
    <div className="mf-ajout">
      <input
        type="text"
        className="mf-saisie"
        aria-label={placeholder}
        placeholder={placeholder}
        value={text}
        disabled={full}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
          }
        }}
      />
      <button type="button" className="btn" disabled={full || !text.trim()} onClick={send}>Ajouter</button>
    </div>
  );
}

function FieldEditor({ field, variant, change, openRole, close }: { field: SheetField; variant: SheetVariant; change: (v: SheetVariant) => void; openRole: (r: PaletteRole) => void; close: () => void }) {
  let rows: ReactNode = null;
  let note = "";
  const actions: { label: string; hex?: string; click: () => void }[] = [];
  const toPalette = (r: PaletteRole, label: string) => actions.push({ label: `${label} : ${view.colorOf(variant, r)?.nom ?? "à choisir"}`, hex: view.colorOf(variant, r)?.hex, click: () => openRole(r) });
  const key = field.key;

  if (key === "nom") rows = <Text label="Nom" value={variant.nom} change={(nom) => change({ ...variant, nom })} />;
  else if (variant.nature === "lieu") {
    if (key === "lumiere") {
      rows = (
        <>
          <Chips label="Moment" choices={DAY_MOMENTS.map((m) => view.MOMENT_LABELS[m])} on={(c) => c === view.MOMENT_LABELS[variant.moment]} click={(c) => change({ ...variant, moment: DAY_MOMENTS.find((m) => view.MOMENT_LABELS[m] === c)! })} />
          <Chips
            label="Météo"
            choices={["Dégagée", ...WEATHERS.map((w) => view.WEATHER_LABELS[w])]}
            on={(c) => c === (variant.meteo ? view.WEATHER_LABELS[variant.meteo] : "Dégagée")}
            click={(c) => change({ ...variant, meteo: WEATHERS.find((w) => view.WEATHER_LABELS[w] === c) })}
          />
          <Text label="Précision sur la lumière" value={variant.lumiere} change={(lumiere) => change({ ...variant, lumiere })} />
        </>
      );
      toPalette("lumiere", "Couleur");
    } else if (key === "description") rows = <Text label="Description" value={variant.description} change={(description) => change({ ...variant, description })} />;
    else if (key === "matieres") {
      rows = (
        <>
          <Chips choices={view.PLACE_MATERIALS} on={(c) => view.hasChoice(variant.matieres, c)} click={(c) => change({ ...variant, matieres: view.toggleChoice(variant.matieres, c) })} />
          <Text label="Matières" value={variant.matieres} change={(matieres) => change({ ...variant, matieres })} />
        </>
      );
    }
  } else if (key === "tenue") {
    const dressed = variant.nature === "humanoide" || view.paletteRoles(variant).includes("tenue");
    if (!dressed) {
      actions.push({ label: "Habiller", click: () => change(view.dressCreature(variant as Extract<SheetVariant, { nature: "creature" }>)) });
      note = "Une tenue ne s’ajoute que si l’animal est habillé ; elle ajoute le rôle Tenue à la palette.";
    } else {
      const pieces = variant.tenue.pieces;
      const setPieces = (next: typeof pieces) => change({ ...variant, tenue: { ...variant.tenue, pieces: next } });
      rows = (
        <>
          <TagList
            tags={pieces.map((p, i) => {
              const r = view.pieceColorRole(variant.nature, p.role);
              return {
                label: p.piece,
                remove: () => setPieces(pieces.filter((_, k) => k !== i)),
                before: (
                  <button type="button" className="mf-mini" title="Changer de couleur" aria-label={`${p.piece} : couleur ${view.roleLabel(variant.nature, r)}, cliquer pour changer`} onClick={() => setPieces(pieces.map((x, k) => (k === i ? { ...x, role: x.role === "principale" ? "secondaire" : "principale" } : x)))}>
                    <Swatch hex={view.colorOf(variant, r)?.hex} />
                    {r}
                  </button>
                ),
              };
            })}
          />
          <AddTag placeholder="Ajouter une pièce : cape courte…" add={(t) => change(view.addPiece(variant, t))} />
          <Chips label="Matières" choices={view.MATERIALS} on={(c) => view.hasChoice(variant.tenue.matieres, c)} click={(c) => change({ ...variant, tenue: { ...variant.tenue, matieres: view.toggleChoice(variant.tenue.matieres, c) } })} />
          <Text label="Matières de la tenue" value={variant.tenue.matieres} change={(matieres) => change({ ...variant, tenue: { ...variant.tenue, matieres } })} />
        </>
      );
      if (variant.nature === "creature") actions.push({ label: "Retirer la tenue", click: () => change(view.undressCreature(variant)) });
      if (pieces.length) note = "La pastille d’une pièce change sa couleur.";
    }
  } else if (key === "accessoires") {
    const ideas = view.ACCESSORY_IDEAS.filter((a) => !variant.accessoires.includes(a));
    rows = (
      <>
        <TagList tags={variant.accessoires.map((a, i) => ({ label: a, remove: () => change({ ...variant, accessoires: variant.accessoires.filter((_, k) => k !== i) }) }))} />
        {ideas.length ? <Chips label="Idées" choices={ideas} click={(c) => change({ ...variant, accessoires: view.addTag(variant.accessoires, c) })} /> : null}
        <AddTag placeholder="Ajouter un accessoire porté" add={(t) => change({ ...variant, accessoires: view.addTag(variant.accessoires, t) })} />
      </>
    );
    note = "Prennent la couleur d’accent. Un objet tenu en main reste hors de l’image de référence.";
  } else if (key === "pouvoirs") {
    rows = (
      <>
        <TagList tags={variant.pouvoirs.map((p, i) => ({ label: p, remove: () => change({ ...variant, pouvoirs: variant.pouvoirs.filter((_, k) => k !== i) }) }))} />
        <AddTag placeholder="Ajouter un pouvoir" full={view.powersFull(variant)} add={(t) => change({ ...variant, pouvoirs: view.addTag(variant.pouvoirs, t, MAX_POWERS) })} />
      </>
    );
    note = `${MAX_POWERS} au plus. Ils n’entrent pas dans l’image de référence.`;
  } else if (key === "signe") {
    rows = (
      <>
        <Chips label="Idées" choices={view.MARK_IDEAS} on={(c) => variant.signe.trim() === c} click={(signe) => change({ ...variant, signe })} />
        <Text label="Signe distinctif" placeholder="Ce qui le rend reconnaissable au premier coup d’œil" value={variant.signe} change={(signe) => change({ ...variant, signe })} />
      </>
    );
  } else if (variant.nature === "humanoide") {
    if (key === "age") {
      rows = (
        <>
          <Chips choices={view.AGES} on={(c) => variant.age === c} click={(age) => change({ ...variant, age })} />
          <Text label="Âge" placeholder="Ou un âge précis : 19 ans" value={variant.age} change={(age) => change({ ...variant, age })} />
        </>
      );
    } else if (key === "genre") {
      const other = variant.genre !== "Femme" && variant.genre !== "Homme";
      rows = (
        <>
          <Chips choices={GENDERS} on={(c) => (c === "Autre" ? other : variant.genre === c)} click={(genre) => change({ ...variant, genre })} />
          {other ? <Text label="Précision sur le genre" placeholder="Précise si tu veux" value={variant.genre === "Autre" ? "" : variant.genre} change={(g) => change({ ...variant, genre: g || "Autre" })} /> : null}
        </>
      );
    } else if (key === "silhouette") {
      rows = (
        <>
          <Chips label="Corpulence" choices={view.BUILDS} on={(c) => view.hasChoice(variant.silhouette, c)} click={(c) => change({ ...variant, silhouette: view.toggleChoice(variant.silhouette, c) })} />
          <Chips label="Taille" choices={view.HEIGHTS} on={(c) => view.hasChoice(variant.silhouette, c)} click={(c) => change({ ...variant, silhouette: view.toggleChoice(variant.silhouette, c, view.HEIGHTS) })} />
          <Text label="Silhouette" value={variant.silhouette} change={(silhouette) => change({ ...variant, silhouette })} />
        </>
      );
    } else if (key === "visage") rows = <Text label="Visage" placeholder="Forme, traits, regard" value={variant.visage} change={(visage) => change({ ...variant, visage })} />;
    else if (key === "cheveux") {
      rows = (
        <>
          <Chips label="Longueur" choices={view.HAIR_LENGTHS} on={(c) => view.hasChoice(variant.cheveux, c)} click={(c) => change({ ...variant, cheveux: view.toggleChoice(variant.cheveux, c, view.HAIR_LENGTHS) })} />
          <Chips label="Coupe" choices={view.HAIRCUTS} on={(c) => view.hasChoice(variant.cheveux, c)} click={(c) => change({ ...variant, cheveux: view.toggleChoice(variant.cheveux, c, view.HAIRCUTS) })} />
          <Text label="Cheveux" value={variant.cheveux} change={(cheveux) => change({ ...variant, cheveux })} />
        </>
      );
      toPalette("cheveux", "Couleur");
    }
  } else {
    if (key === "espece") {
      rows = <Text label="Espèce" placeholder="Poule, renard, dragon…" value={variant.espece} change={(espece) => change({ ...variant, espece })} />;
      note = "L’espèce choisit aussi la silhouette dessinée.";
    } else if (key === "taille") {
      rows = (
        <>
          <Chips label="Par comparaison" choices={view.SIZES} on={(c) => variant.taille === c} click={(taille) => change({ ...variant, taille })} />
          <Text label="Taille" placeholder="Ou compare à autre chose : grand comme une porte…" value={variant.taille} change={(taille) => change({ ...variant, taille })} />
        </>
      );
    } else if (key === "corps") {
      rows = (
        <>
          <Chips choices={view.LIMBS} on={(c) => view.hasChoice(variant.corps, c)} click={(c) => change({ ...variant, corps: view.toggleChoice(variant.corps, c) })} />
          <Text label="Corps" placeholder="Six pattes, longues griffes…" value={variant.corps} change={(corps) => change({ ...variant, corps })} />
        </>
      );
    } else if (key === "revetement") {
      rows = (
        <>
          <Chips choices={view.COATS} on={(c) => view.hasChoice(variant.revetement, c)} click={(c) => change({ ...variant, revetement: view.toggleChoice(variant.revetement, c, view.COATS) })} />
          <Text label="Pelage, plumes, écailles" placeholder="Ébouriffées, lustrées, moussues…" value={variant.revetement} change={(revetement) => change({ ...variant, revetement })} />
        </>
      );
      toPalette("corps", "Couleur");
    } else if (key === "tete") {
      rows = (
        <>
          <Chips choices={view.HEAD_TRAITS} on={(c) => view.hasChoice(variant.tete, c)} click={(c) => change({ ...variant, tete: view.toggleChoice(variant.tete, c) })} />
          <Text label="Tête" placeholder="Yeux fendus, bec crochu…" value={variant.tete} change={(tete) => change({ ...variant, tete })} />
        </>
      );
      toPalette("yeux", "Yeux");
    }
  }

  return (
    <div className="mf-editeur" role="group" aria-label={`Retoucher : ${field.label}`}>
      {rows}
      <div className="mf-editeur-pied">
        {actions.map((a) => (
          <button key={a.label} type="button" className="btn" onClick={a.click}>
            {a.hex ? <Swatch hex={a.hex} /> : null}
            {a.label}
          </button>
        ))}
        {note ? <span className="mf-note">{note}</span> : null}
        <button type="button" className="btn btn-ghost mf-fermer" onClick={close}>Fermer</button>
      </div>
    </div>
  );
}

/** A colour is picked by its hue only: the code names it (image models read names, never hex values). */
function PaletteEditor({ variant, role, change, close }: { variant: SheetVariant; role: PaletteRole; change: (v: SheetVariant) => void; close: () => void }) {
  const color = view.colorOf(variant, role);
  const swatches = role === "peau" ? view.SKIN_SWATCHES : role === "cheveux" ? view.HAIR_SWATCHES : [];
  return (
    <div className="mf-editeur" role="group" aria-label={view.roleLabel(variant.nature, role)}>
      <span className="mf-cel-nom">{view.roleLabel(variant.nature, role)}</span>
      {swatches.length ? (
        <div className="mf-teintes">
          {swatches.map((hex, i) => (
            <button key={hex} type="button" className="mf-mini" aria-label={`Teinte ${i + 1}`} aria-pressed={color?.hex.toLowerCase() === hex} onClick={() => change(view.setColor(variant, role, hex))}>
              <Swatch hex={hex} large />
            </button>
          ))}
        </div>
      ) : null}
      <input type="color" className="mf-teinte" aria-label="Teinte" value={/^#[0-9a-f]{6}$/i.test(color?.hex ?? "") ? color!.hex : "#808080"} onChange={(e) => change(view.setColor(variant, role, e.target.value))} />
      <span className="mf-note">{color ? `Choisis une teinte. Son nom, « ${color.nom} », est donné par le code pour le prompt d’image.` : "Choisis une teinte : le code lui donne son nom."}</span>
      <button type="button" className="btn btn-ghost mf-fermer" onClick={close}>Fermer</button>
    </div>
  );
}
