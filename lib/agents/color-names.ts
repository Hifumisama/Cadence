/** The French name of a colour picked on screen: image models read names, never hex values. A house table and the nearest neighbour in
 * CIELAB (a perceptual enough space for sixty names). Pure, no dependency, usable in the browser. */

const TABLE: readonly (readonly [string, string])[] = [
  // Neutrals
  ["noir", "#141416"],
  ["anthracite", "#2e2e33"],
  ["gris acier", "#5b6370"],
  ["gris", "#808080"],
  ["gris perle", "#b9bcc4"],
  ["blanc", "#f5f5f2"],
  ["ivoire", "#efe6d2"],
  ["crème", "#ece0c6"],
  ["beige", "#d8c3a0"],
  ["sable", "#c9b18a"],
  ["taupe", "#8b7d6b"],
  // Browns and hair
  ["brun", "#5c4030"],
  ["brun", "#4a2e20"],
  ["chocolat", "#3d2618"],
  ["châtain", "#6e4a2e"],
  ["brun foncé", "#2b1d16"],
  ["caramel", "#a9692f"],
  ["cuivre", "#b4713d"],
  ["roux", "#a3471f"],
  ["rouille", "#9a4a2a"],
  ["blond", "#d8b26a"],
  ["blond platine", "#e9dcb4"],
  // Skins
  ["chair très claire", "#f1d9c6"],
  ["chair claire", "#e3bf9f"],
  ["peau mate", "#c99a76"],
  ["hâlé", "#b47c52"],
  ["peau dorée", "#c8925c"],
  ["brun doré", "#8a5a3b"],
  ["brun profond", "#5e3a26"],
  ["ébène", "#3b2619"],
  // Reds and pinks
  ["rouge", "#c42a2a"],
  ["écarlate", "#e0301e"],
  ["rouge sombre", "#8f1d1d"],
  ["bordeaux", "#5e1a2a"],
  ["corail", "#e87461"],
  ["saumon", "#f0a58f"],
  ["rose", "#e58fb0"],
  ["rose pâle", "#f2cdd6"],
  ["fuchsia", "#c9267c"],
  // Oranges and yellows
  ["terracotta", "#c0623b"],
  ["orange", "#ea7a1f"],
  ["ambre", "#f0b35a"],
  ["ocre", "#c27a2c"],
  ["safran", "#d39a2c"],
  ["or", "#c9a24b"],
  ["moutarde", "#b8962e"],
  ["jaune", "#f2d230"],
  ["jaune pâle", "#f6e9a8"],
  // Greens
  ["kaki", "#78723f"],
  ["olive", "#6f7a35"],
  ["vert mousse", "#5d6b45"],
  ["vert", "#3a8a3f"],
  ["vert sapin", "#1f4a35"],
  ["émeraude", "#169a6b"],
  ["jade", "#3f8f6b"],
  ["vert d'eau", "#a8d5c2"],
  // Blues
  ["turquoise", "#2bb5b0"],
  ["bleu canard", "#14606b"],
  ["cyan", "#22d3ee"],
  ["bleu pâle", "#a9c6dc"],
  ["bleu ciel", "#79b4e8"],
  ["bleu", "#2f67c4"],
  ["bleu roi", "#2438a8"],
  ["bleu ardoise", "#46566e"],
  ["bleu nuit", "#1f2a4a"],
  ["indigo", "#33356e"],
  // Purples
  ["violet", "#6a3fb0"],
  ["lavande", "#b3a1d8"],
  ["mauve", "#9a6f98"],
  ["prune", "#6e2f4f"],
];

type Lab = readonly [number, number, number];

function lab(hex: string): Lab {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c > 0.04045 ? ((c + 0.055) / 1.055) ** 2.4 : c / 12.92)) as [number, number, number];
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.9505);
  const y = f(r * 0.2126 + g * 0.7152 + b * 0.0722);
  const z = f((r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

const POINTS = TABLE.map(([name, hex]) => ({ name, point: lab(hex) }));

/** "" for an empty value; « couleur » for anything that is not a 6-digit hex. */
export function colorName(hex: string): string {
  if (!hex) return "";
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return "couleur";
  const a = lab(hex.toLowerCase());
  const distance = (b: Lab) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
  return POINTS.reduce((best, p) => (distance(p.point) < distance(best.point) ? p : best)).name;
}
