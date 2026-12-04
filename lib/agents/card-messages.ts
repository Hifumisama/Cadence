/** The user messages a click on a card sends (synopsis or sequence validation, change-of-direction decision). The CODE wrote their text, mostly
 * copied from what the agent proposed: they are decisions, not the user's own words. Pure, no import: `sheet.ts` is imported by the modules
 * that build these messages. */
const CARD_MESSAGES: readonly RegExp[] = [
  /^je valide le synopsis tel quel\.?$/i,
  /^je valide la s[ée]quence telle quelle(\s*\(temps fort\s*:\s*moment\s*\d+\))?\.?$/i,
  /^je garde l['’]ancienne version/i,
  /^je prends la nouvelle direction/i,
];

export const isCardMessage = (message: string): boolean => CARD_MESSAGES.some((re) => re.test(message.trim()));
