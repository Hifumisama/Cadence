/** The « Ajouts de l'IA » of a rewritten pitch. The skill asks for the whole list, but the model drops items whose subject is still in
 * the text (first real run, 2026-12-03): the code keeps those. Pure. */

type Addition = { ingredient: string; added: string };

const plain = (s: string): string => s.toLowerCase().replace(/œ/g, "oe").normalize("NFD").replace(/[̀-ͯ]/g, "");
const words = (s: string): string[] => plain(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** Words that say nothing of what an addition is about. */
const EMPTY_WORDS = new Set(["dans", "avec", "pour", "sans", "sous", "vers", "chez", "elle", "elles", "leur", "leurs", "cette", "celui", "plus", "moins", "tout", "toute", "tous", "entre", "devient", "reste", "sont", "mais", "comme"]);

/** The start of a word, so that « renverser » is found in « renverse ». */
const stem = (word: string): string => word.slice(0, Math.max(4, word.length - 2));

/** Whether everything the addition names is still written in the text. */
function stillSaid(added: string, text: readonly string[]): boolean {
  const meaningful = words(added).filter((w) => w.length >= 4 && !EMPTY_WORDS.has(w));
  return meaningful.length > 0 && meaningful.every((w) => text.some((t) => t.startsWith(stem(w))));
}

/** « Fin modifiée » is still the « Fin ». */
const subject = (ingredient: string): string => words(ingredient).filter((w) => !/^(modifiee?|nouvea?u|nouvelle)$/.test(w)).join(" ");

/** The list after a requested change: the model's, plus the former items it dropped although the new pitch still says them. An item
 * the model rewrote (same ingredient) is the model's. */
export function keptAdditions(before: readonly Addition[], after: readonly Addition[], pitch: string): Addition[] {
  const said = new Set(after.map((a) => subject(a.ingredient)));
  const text = words(pitch);
  const dropped = before.filter((a) => !said.has(subject(a.ingredient)) && stillSaid(a.added, text));
  return [...after, ...dropped];
}
