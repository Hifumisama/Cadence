import type { MomentGroup } from "@/lib/clips/moments";

/** The header of a block of clips: the moment in the user's own words, or « Ajouté à la main ». Nothing for the flat block of an older film.
 * `script`: the one-line form of the screenplay view. */
export function EnteteMoment({ groupe, script = false }: { groupe: MomentGroup<unknown>; script?: boolean }) {
  if (groupe.kind === "flat") return null;
  const ajout = groupe.kind === "added";
  const etiquette = groupe.kind === "added" ? "Ajouté à la main" : `Moment${groupe.number ? ` ${groupe.number}` : ""}${groupe.continued ? ", suite" : ""}`;
  if (script) {
    return (
      <p className={`sl-moment${ajout ? " is-added" : ""}`}>
        <b>{etiquette}</b> · {groupe.kind === "added" ? "rattaché à aucun moment" : <i>{groupe.text}</i>}
      </p>
    );
  }
  return (
    <div className="sc-moment-tete">
      <span className={`sc-moment-badge${ajout ? " is-added" : ""}`} aria-hidden="true">
        {groupe.kind === "added" ? "+" : (groupe.number ?? "·")}
      </span>
      <div>
        <b>{etiquette}</b>
        <p>{groupe.kind === "added" ? "Ce plan n'est rattaché à aucun moment de ton histoire." : `« ${groupe.text} »`}</p>
      </div>
    </div>
  );
}
