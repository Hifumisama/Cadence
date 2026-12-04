import { hasLongHair, markerColors, markerShape, MOMENT_LABELS, SHAPE_LABELS, type MarkerShape } from "@/lib/agents/sheet-card-view";
import type { DayMoment, PaletteRole, PlaceShape, SheetVariant, Weather } from "@/lib/agents/visual-sheet";

/** The schematic placeholder of a mini sheet (mock-up « Repere.dc.html »): a silhouette or a set drawn by the code in the palette's colours.
 * Never an image, never a reference; its band says so. */
export function SheetMarker({ variant, size }: { variant: SheetVariant; size: "thumb" | "card" }) {
  const shape = markerShape(variant);
  return (
    <span className={`mf-rep is-${size}${variant.nature === "lieu" ? " is-decor" : ""} is-${shape}`}>
      <span className="mf-rep-vue">
        {shape === "bandes" ? (
          <Stripes colors={variant.palette.map((c) => c.hex)} />
        ) : variant.nature === "lieu" ? (
          <Place shape={shape as PlaceShape} colors={markerColors(variant)} moment={variant.moment} weather={variant.meteo} />
        ) : (
          <Figure shape={shape} colors={markerColors(variant)} longHair={hasLongHair(variant)} dressed={variant.tenue.pieces.length > 0} />
        )}
      </span>
      <span className="mf-rep-legende">Repère de couleurs, pas une image</span>
    </span>
  );
}

const label = (what: string): string => `Repère de couleurs, pas une image : ${what}`;

function Stripes({ colors }: { colors: string[] }) {
  return (
    <svg role="img" aria-label={label("bandes des couleurs de la palette")} viewBox="0 0 10 10" preserveAspectRatio="none" className="mf-svg is-plein">
      {colors.map((hex, i) => <rect key={i} x="0" y={(i * 10) / colors.length} width="10" height={10 / colors.length} fill={hex} />)}
    </svg>
  );
}

type Colors = Record<PaletteRole, string>;

function Figure({ shape, colors: c, longHair, dressed }: { shape: MarkerShape; colors: Colors; longHair: boolean; dressed: boolean }) {
  const common = { role: "img", stroke: "rgba(255,255,255,.34)", strokeWidth: 1, className: "mf-svg", "aria-label": label(`silhouette, ${SHAPE_LABELS[shape].toLowerCase()}`) };
  switch (shape) {
    case "femme":
      return (
        <svg {...common} viewBox="0 0 100 170">
          {longHair ? <path d="M37 22 Q35 72 43 90 L57 90 Q65 72 63 22 Z" fill={c.cheveux} /> : null}
          <path d="M34 44 L27 94 L32 95 L39 52 Z" fill={c.peau} /><path d="M66 44 L73 94 L68 95 L61 52 Z" fill={c.peau} />
          <rect x="26.5" y="74" width="7.5" height="9" fill={c.secondaire} /><rect x="66" y="74" width="7.5" height="9" fill={c.secondaire} />
          <rect x="46" y="33" width="8" height="10" fill={c.peau} />
          <circle cx="50" cy="24" r="12" fill={c.peau} />
          <path d="M37.5 23 Q39 9 50 9 Q61 9 62.5 23 Q57 15 50 16 Q43 15 37.5 23 Z" fill={c.cheveux} />
          <circle cx="61" cy="13" r="3.2" fill={c.accent} />
          <path d="M35 42 L65 42 L60 84 L40 84 Z" fill={c.principale} />
          <rect x="39" y="82" width="22" height="6" fill={c.secondaire} />
          <path d="M40 88 L60 88 L68 140 L32 140 Z" fill={c.principale} />
          <rect x="40" y="140" width="7" height="22" fill={c.peau} /><rect x="53" y="140" width="7" height="22" fill={c.peau} />
          <rect x="39" y="153" width="9" height="3.5" fill={c.accent} /><rect x="52" y="153" width="9" height="3.5" fill={c.accent} />
        </svg>
      );
    case "homme":
      return (
        <svg {...common} viewBox="0 0 100 170">
          {longHair ? <path d="M38 22 Q37 50 42 60 L58 60 Q63 50 62 22 Z" fill={c.cheveux} /> : null}
          <path d="M29 43 L21 96 L28 97 L37 52 Z" fill={c.peau} /><path d="M71 43 L79 96 L72 97 L63 52 Z" fill={c.peau} />
          <rect x="20.5" y="76" width="8.5" height="9" fill={c.secondaire} /><rect x="71" y="76" width="8.5" height="9" fill={c.secondaire} />
          <rect x="45" y="33" width="10" height="10" fill={c.peau} />
          <circle cx="50" cy="23" r="12" fill={c.peau} />
          <path d="M38 21 Q39 9 50 9 Q61 9 62 21 Q56 16 50 16 Q44 16 38 21 Z" fill={c.cheveux} />
          <path d="M29 41 L71 41 L64 88 L36 88 Z" fill={c.principale} />
          <circle cx="50" cy="50" r="2.6" fill={c.accent} />
          <rect x="36" y="86" width="28" height="6" fill={c.secondaire} />
          <path d="M36 92 L49 92 L48 152 L38 152 Z" fill={c.principale} /><path d="M51 92 L64 92 L62 152 L52 152 Z" fill={c.principale} />
          <rect x="36" y="152" width="13" height="9" fill={c.accent} /><rect x="51" y="152" width="13" height="9" fill={c.accent} />
        </svg>
      );
    case "quadrupede":
      return (
        <svg {...common} viewBox="0 0 170 120">
          <path d="M40 56 Q14 48 12 22 Q22 42 42 48 Z" fill={c.secondaire} />
          <rect x="48" y="70" width="10" height="38" rx="3" fill={c.corps} /><rect x="64" y="72" width="10" height="36" rx="3" fill={c.corps} />
          <rect x="102" y="72" width="10" height="36" rx="3" fill={c.corps} /><rect x="118" y="70" width="10" height="38" rx="3" fill={c.corps} />
          <ellipse cx="86" cy="60" rx="48" ry="24" fill={c.corps} />
          <ellipse cx="86" cy="73" rx="32" ry="9" fill={c.secondaire} />
          {dressed ? <rect x="70" y="38" width="22" height="44" rx="4" fill={c.tenue} /> : null}
          <path d="M122 52 L132 28 L146 30 L140 58 Z" fill={c.corps} />
          <circle cx="142" cy="32" r="15" fill={c.corps} />
          <path d="M132 22 L134 8 L142 18 Z" fill={c.corps} /><path d="M146 18 L152 6 L155 22 Z" fill={c.corps} />
          <ellipse cx="156" cy="36" rx="7" ry="5" fill={c.secondaire} />
          <circle cx="146" cy="29" r="3.2" fill={c.yeux} />
          <rect x="124" y="46" width="16" height="5" rx="2" fill={c.accent} transform="rotate(-60 132 48)" />
        </svg>
      );
    case "oiseau":
      return (
        <svg {...common} viewBox="0 0 140 140">
          <path d="M40 70 L10 40 L18 66 L6 62 L30 88 Z" fill={c.secondaire} />
          <line x1="62" y1="104" x2="58" y2="128" stroke={c.accent} strokeWidth="4" /><line x1="80" y1="104" x2="84" y2="128" stroke={c.accent} strokeWidth="4" />
          <ellipse cx="70" cy="80" rx="36" ry="28" fill={c.corps} />
          {dressed ? <path d="M52 58 L92 58 L96 96 L48 96 Z" fill={c.tenue} /> : null}
          <ellipse cx="62" cy="82" rx="22" ry="14" fill={c.secondaire} />
          <circle cx="98" cy="46" r="16" fill={c.corps} />
          <path d="M88 32 Q90 20 96 28 Q99 18 104 28 Q110 22 108 34 Z" fill={c.accent} />
          <path d="M112 44 L126 49 L112 54 Z" fill={c.accent} />
          <circle cx="103" cy="43" r="3.2" fill={c.yeux} />
        </svg>
      );
    case "dragon":
      return (
        <svg {...common} viewBox="0 0 200 140">
          <path d="M80 62 L60 8 L100 30 L120 4 L118 56 Z" fill={c.secondaire} />
          <path d="M56 78 Q24 92 6 70 Q26 82 50 70 Z" fill={c.corps} />
          <rect x="66" y="84" width="11" height="40" rx="3" fill={c.corps} /><rect x="108" y="84" width="11" height="40" rx="3" fill={c.corps} />
          <ellipse cx="92" cy="74" rx="44" ry="22" fill={c.corps} />
          <ellipse cx="92" cy="86" rx="30" ry="8" fill={c.secondaire} />
          {dressed ? <path d="M100 54 L116 54 L112 96 L96 96 Z" fill={c.tenue} /> : null}
          <path d="M124 64 Q140 40 150 30 L162 38 Q150 52 134 76 Z" fill={c.corps} />
          <ellipse cx="168" cy="32" rx="18" ry="11" fill={c.corps} />
          <path d="M158 24 L150 6 L164 21 Z" fill={c.accent} /><path d="M168 22 L168 4 L175 22 Z" fill={c.accent} />
          <circle cx="172" cy="29" r="3.2" fill={c.yeux} />
        </svg>
      );
    default:
      return (
        <svg {...common} viewBox="0 0 100 170">
          {longHair ? <path d="M38 22 Q36 62 42 74 L58 74 Q64 62 62 22 Z" fill={c.cheveux} /> : null}
          <rect x="28" y="44" width="7" height="50" rx="3" fill={c.peau} /><rect x="65" y="44" width="7" height="50" rx="3" fill={c.peau} />
          <rect x="27.5" y="76" width="8" height="8" fill={c.secondaire} /><rect x="64.5" y="76" width="8" height="8" fill={c.secondaire} />
          <rect x="46" y="33" width="8" height="10" fill={c.peau} />
          <circle cx="50" cy="24" r="12" fill={c.peau} />
          <path d="M38 22 Q39 10 50 10 Q61 10 62 22 Q56 16 50 16 Q44 16 38 22 Z" fill={c.cheveux} />
          <rect x="35" y="42" width="30" height="70" rx="3" fill={c.principale} />
          <rect x="35" y="82" width="30" height="5" fill={c.secondaire} />
          <circle cx="50" cy="52" r="2.6" fill={c.accent} />
          <rect x="39" y="112" width="9" height="46" fill={c.principale} opacity=".8" /><rect x="52" y="112" width="9" height="46" fill={c.principale} opacity=".8" />
          <rect x="38" y="156" width="11" height="6" fill={c.accent} /><rect x="51" y="156" width="11" height="6" fill={c.accent} />
        </svg>
      );
  }
}

const SKY: Record<DayMoment, [number, number]> = { aube: [26, 40], jour: [112, 20], crepuscule: [134, 40], nuit: [118, 20] };
const WINDOW: Record<DayMoment, [number, number]> = { aube: [100, 48], jour: [122, 28], crepuscule: [130, 48], nuit: [124, 28] };
const RAIN = "M12 4 l-5 12 M32 18 l-5 12 M52 2 l-5 12 M72 22 l-5 12 M92 6 l-5 12 M112 20 l-5 12 M132 4 l-5 12 M152 16 l-5 12 M22 46 l-5 12 M62 52 l-5 12 M102 44 l-5 12 M142 50 l-5 12 M42 74 l-5 12 M82 80 l-5 12 M122 76 l-5 12";

function Place({ shape, colors: c, moment, weather }: { shape: PlaceShape; colors: Colors; moment: DayMoment; weather?: Weather }) {
  const inside = shape === "interieur";
  const [x, y] = inside ? WINDOW[moment] : shape === "foret" ? [100, 14] : SKY[moment];
  const night = moment === "nuit";
  const disc = inside ? 6 : 8;
  return (
    <svg role="img" aria-label={label(`${SHAPE_LABELS[shape].toLowerCase()}, ${MOMENT_LABELS[moment].toLowerCase()}`)} viewBox="0 0 160 100" preserveAspectRatio="xMidYMid slice" className="mf-svg is-plein" stroke="rgba(255,255,255,.4)" strokeWidth=".8" strokeLinejoin="round">
      <rect width="160" height="100" fill={c.ciel} stroke="none" />
      {moment === "aube" || moment === "crepuscule" ? <ellipse cx={x} cy="62" rx="70" ry="24" fill={c.lumiere} opacity=".35" stroke="none" /> : null}
      {shape === "paysage" ? (
        <>
          <path d="M0 66 Q22 48 44 60 Q70 40 98 56 Q120 46 140 54 Q152 50 160 54 V100 H0 Z" fill={c.formes} />
          <path d="M0 78 Q50 72 100 76 Q130 78 160 74 V100 H0 Z" fill={c.sol} />
          <rect x="117" y="58" width="4" height="18" fill={c.accent} /><circle cx="119" cy="55" r="9" fill={c.accent} />
        </>
      ) : null}
      {shape === "eau" ? (
        <>
          <path d="M10 62 L26 42 L36 48 L50 62 Z" fill={c.formes} /><path d="M126 62 L134 54 L146 62 Z" fill={c.formes} />
          <rect x="0" y="62" width="160" height="38" fill={c.sol} />
          <path d={`M${x - 5} 62 L${x + 5} 62 L${x + 16} 100 L${x - 16} 100 Z`} fill={c.lumiere} opacity=".3" stroke="none" />
          <path d="M14 74 q6 -4 12 0 t12 0 M70 70 q6 -4 12 0 t12 0 M118 78 q6 -4 12 0 t12 0 M34 88 q6 -4 12 0 t12 0 M96 92 q6 -4 12 0 t12 0" fill="none" stroke={c.accent} strokeWidth="1.6" />
        </>
      ) : null}
      {shape === "celeste" ? (
        <>
          <ellipse cx="36" cy="94" rx="60" ry="14" fill="#ffffff" opacity=".3" stroke="none" /><ellipse cx="128" cy="96" rx="64" ry="14" fill="#ffffff" opacity=".3" stroke="none" />
          <ellipse cx="142" cy="40" rx="9" ry="4" fill={c.formes} />
          <path d="M44 76 L80 96 L116 76 Z" fill={c.formes} opacity=".85" stroke="none" />
          <path d="M30 64 L40 78 L120 78 L130 64 Z" fill={c.formes} />
          <rect x="46" y="34" width="6" height="30" fill={c.formes} /><rect x="62" y="40" width="6" height="24" fill={c.formes} />
          <rect x="96" y="38" width="6" height="26" fill={c.formes} /><rect x="112" y="32" width="6" height="32" fill={c.formes} />
          <ellipse cx="80" cy="64" rx="50" ry="9" fill={c.sol} />
          <rect x="44" y="31" width="10" height="3" fill={c.accent} /><rect x="60" y="37" width="10" height="3" fill={c.accent} />
          <rect x="94" y="35" width="10" height="3" fill={c.accent} /><rect x="110" y="29" width="10" height="3" fill={c.accent} />
        </>
      ) : null}
      {shape === "foret" ? (
        <>
          <path d="M0 80 Q60 74 160 80 V100 H0 Z" fill={c.sol} />
          <path d="M86 0 L112 0 L130 82 L80 82 Z" fill={c.lumiere} opacity=".3" stroke="none" />
          <rect x="12" y="18" width="8" height="64" fill={c.formes} /><rect x="40" y="24" width="6" height="58" fill={c.formes} />
          <rect x="62" y="16" width="9" height="66" fill={c.formes} /><rect x="122" y="20" width="8" height="62" fill={c.formes} /><rect x="146" y="26" width="6" height="56" fill={c.formes} />
          <ellipse cx="30" cy="10" rx="42" ry="20" fill={c.formes} /><ellipse cx="68" cy="6" rx="22" ry="16" fill={c.formes} /><ellipse cx="140" cy="10" rx="34" ry="20" fill={c.formes} />
          <ellipse cx="30" cy="82" rx="12" ry="5" fill={c.accent} /><ellipse cx="104" cy="84" rx="10" ry="4" fill={c.accent} />
        </>
      ) : null}
      {shape === "ville" ? (
        <>
          <rect x="0" y="50" width="18" height="50" fill={c.formes} /><rect x="20" y="38" width="16" height="62" fill={c.formes} />
          <rect x="38" y="58" width="22" height="42" fill={c.formes} /><rect x="62" y="30" width="14" height="70" fill={c.formes} />
          <rect x="78" y="46" width="20" height="54" fill={c.formes} /><rect x="100" y="56" width="16" height="44" fill={c.formes} />
          <rect x="118" y="36" width="18" height="64" fill={c.formes} /><rect x="138" y="50" width="22" height="50" fill={c.formes} />
          <path d="M18 38 L28 28 L38 38 Z M36 58 L49 48 L62 58 Z M98 56 L108 48 L118 56 Z M136 50 L149 40 L162 50 Z" fill={c.accent} />
          <rect x="0" y="88" width="160" height="12" fill={c.sol} />
        </>
      ) : null}
      {inside ? (
        <>
          <rect width="160" height="100" fill={c.formes} stroke="none" />
          <rect x="92" y="16" width="46" height="42" fill={c.ciel} />
          <path d="M0 74 L160 74 L160 100 L0 100 Z" fill={c.sol} />
          <path d="M96 74 L136 74 L152 100 L82 100 Z" fill={c.lumiere} opacity=".3" stroke="none" />
          <rect x="22" y="56" width="46" height="5" fill={c.accent} /><rect x="26" y="61" width="4" height="15" fill={c.accent} /><rect x="60" y="61" width="4" height="15" fill={c.accent} />
        </>
      ) : null}
      {night ? <rect width="160" height="100" fill="#0b0d1a" opacity=".45" stroke="none" /> : null}
      <circle cx={x} cy={y} r={inside ? 14 : 20} fill={c.lumiere} opacity=".22" stroke="none" />
      <circle cx={x} cy={y} r={disc} fill={c.lumiere} stroke="none" />
      {night ? (
        <>
          <circle cx={x + 4} cy={y - 3} r={disc} fill={c.ciel} />
          <circle cx={x + 4} cy={y - 3} r={disc} fill="#0b0d1a" opacity=".45" stroke="none" />
        </>
      ) : null}
      {inside ? <path d="M92 16 h46 v42 h-46 Z M115 16 v42 M92 37 h46" fill="none" stroke={c.accent} strokeWidth="2.5" /> : null}
      {shape === "ville" ? <path d="M24 44 h4 v5 h-4 Z M30 56 h4 v5 h-4 Z M66 36 h4 v5 h-4 Z M66 50 h4 v5 h-4 Z M84 52 h4 v5 h-4 Z M90 66 h4 v5 h-4 Z M122 42 h4 v5 h-4 Z M128 58 h4 v5 h-4 Z M144 56 h4 v5 h-4 Z M44 66 h4 v5 h-4 Z" fill={c.lumiere} stroke="none" /> : null}
      {weather === "pluie" ? <path d={RAIN} fill="none" stroke="#dfe6f0" strokeWidth=".9" opacity=".5" /> : null}
      {weather === "brume" ? (
        <>
          <rect x="0" y="40" width="160" height="7" fill="#ffffff" opacity=".14" stroke="none" />
          <rect x="0" y="56" width="160" height="10" fill="#ffffff" opacity=".2" stroke="none" />
          <rect x="0" y="72" width="160" height="8" fill="#ffffff" opacity=".2" stroke="none" />
        </>
      ) : null}
    </svg>
  );
}
