/** The French name of a colour picked on screen: image models read names, never hex values. Pure, usable in the browser.
 * Placeholder until the colour table is written (mini sheet, lot A). */
export function colorName(hex: string): string {
  return hex ? "couleur" : "";
}
