/** Independent fingerprints let each item acknowledge just the inputs it uses. */
export type ImpactStamp = Record<string, string>;

export function readImpactStamp(raw: unknown): ImpactStamp | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  return Object.fromEntries(Object.entries(raw).filter(([key, value]) => key.length <= 60 && typeof value === "string" && value.length <= 40).slice(0, 20));
}
