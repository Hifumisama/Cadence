import { styleUtilisable } from "@/lib/styles/library";
import { familleDuStyle } from "@/lib/styles/showcase";
import { listerStyles } from "@/lib/styles/styles-db";
import type { StyleVue } from "./types";

/** The library styles a creation screen offers (server side): only the ready-to-use ones (with their short clause for video). The
 * showcase image is optional (`data/styles/<id>/apercu.webp`, generated once and for all). */
export async function styleViews(): Promise<StyleVue[]> {
  return (await listerStyles())
    .filter(styleUtilisable)
    .map((s) => ({
      id: s.id,
      nom: s.nom,
      famille: familleDuStyle(s.id),
      descriptor: s.descriptor,
      clause: s.clause ?? "",
      apercu: s.apercus.length > 0,
    }));
}
