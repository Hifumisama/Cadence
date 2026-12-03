/** The words by which a character's voice description says their lines are a voice-over (thoughts, inner monologue). Pure: read when
 * the video brief is built (conversion.ts) and shown on the form's cast cards. */
export const isVoiceOver = (voice: string): boolean => /voix\s*off|pens[ée]e|monologue|int[ée]rieur|inner|voice-?over/i.test(voice);
