import { test } from "node:test";
import assert from "node:assert/strict";
import { CONSIGNE_CONTINUITE_MUSIQUE, CONSIGNE_CONTINUITE_MUSIQUE_PRESENTE, musiqueDePlan, sansChronologie, sectionMusique } from "./music";

test("musiqueDePlan : la description du brief, plus la consigne de continuité", () => {
  const m = musiqueDePlan("A joyful orchestral waltz at 160 BPM: pizzicato strings, marimba and warm brass");
  assert.equal(m, `A joyful orchestral waltz at 160 BPM: pizzicato strings, marimba and warm brass. ${CONSIGNE_CONTINUITE_MUSIQUE}`);
});

test("musiqueDePlan : retire les débuts et fins écrits par le modèle", () => {
  const m = musiqueDePlan("Solo piano with low cello, slow tempo. It enters at the beginning. It drops out in the final two seconds.");
  assert.equal(m, `Solo piano with low cello, slow tempo. ${CONSIGNE_CONTINUITE_MUSIQUE}`);
});

test("musiqueDePlan : rien sans description", () => {
  assert.equal(musiqueDePlan(undefined), null);
  assert.equal(musiqueDePlan("   "), null);
  assert.equal(musiqueDePlan("It fades out."), null);
});

test("sectionMusique : la conception décide (« aucune » = N/A, « discrète » ou « présente » = la musique du brief) ; sans intention, une section vide ou N/A compilée reste", () => {
  const brief = "A playful retro-synth funk at 112 BPM";
  assert.equal(sectionMusique("Orchestra swells.", brief, "aucune"), "N/A");
  assert.equal(sectionMusique("Orchestra swells.", "N/A", undefined), "N/A", "le brief dit N/A : pas de musique");
  // The user wants music: the compiler's N/A or empty section does not decide.
  assert.equal(sectionMusique("N/A", brief, "discrete"), `${brief}. ${CONSIGNE_CONTINUITE_MUSIQUE}`);
  assert.equal(sectionMusique("", brief, "presente"), `${brief}. ${CONSIGNE_CONTINUITE_MUSIQUE_PRESENTE}`);
  assert.equal(sectionMusique("N/A", undefined, "discrete"), "N/A", "pas de description au brief : le texte compilé reste");
  // A project designed before the music intention: the compiled N/A or empty section stays.
  assert.equal(sectionMusique("N/A", brief, undefined), "N/A");
  assert.equal(sectionMusique("", brief, undefined), "");
  assert.equal(sectionMusique("Orchestra swells.", brief, "discrete"), `${brief}. ${CONSIGNE_CONTINUITE_MUSIQUE}`);
  assert.equal(sectionMusique("Orchestra swells.", brief, "presente"), `${brief}. ${CONSIGNE_CONTINUITE_MUSIQUE_PRESENTE}`);
  assert.equal(sectionMusique("Orchestra swells.", undefined, undefined), "Orchestra swells.", "pas de musique au brief : le texte compilé reste");
  assert.equal(musiqueDePlan("N/A"), null);
});

test("sansChronologie : la musique du projet 87 garde ses instruments et son tempo, pas le récit du film", () => {
  const brief =
    "A warm orchestral score carried by solo piano and strings, with a gentle celesta and muted French horn threading through. Tempo: slow and lyrical (around 60 BPM), 4/4 time. The low end is anchored by a soft contrabass and timpani rolls under the underground market scenes. As the ship ascends, woodwinds (clarinet, flute) join with a rising figure. At the summit, the full strings open into a broad, luminous melody over harp arpeggios and wordless choir — the emotional peak matching Nena's first snowfall. The score closes on a single sustained piano note with soft glockenspiel shimmer.";
  assert.equal(
    sansChronologie(brief),
    "A warm orchestral score carried by solo piano and strings, with a gentle celesta and muted French horn threading through. Tempo: slow and lyrical (around 60 BPM), 4/4 time.",
  );
  const m = musiqueDePlan(brief)!;
  assert.doesNotMatch(m, /ascends|summit|closes on|market/);
});

test("sansChronologie : d'autres briefs réels, et la première phrase si tout raconte", () => {
  assert.equal(
    sansChronologie("An orchestral battle theme: furious staccato strings driven by powerful brass and a war drum. When the whale awakens, the full orchestra drops to silence for a beat."),
    "An orchestral battle theme: furious staccato strings driven by powerful brass and a war drum.",
  );
  assert.equal(
    sansChronologie("Deep cello drones form a continuous bed beneath sparse horn calls that build in intensity as the prayer sequence unfolds."),
    "Deep cello drones form a continuous bed beneath sparse horn calls that build in intensity as the prayer sequence unfolds.",
  );
  assert.equal(sansChronologie("A playful retro-synth funk at 112 BPM, with slap bass and bright brass stabs."), "A playful retro-synth funk at 112 BPM, with slap bass and bright brass stabs.");
});
