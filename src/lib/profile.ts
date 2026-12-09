export type ScoringFormat = "standard" | "half_ppr" | "ppr";

export type Profile = {
  id: string;
  display_name: string | null;
  scoring_format: ScoringFormat;
};

export const SCORING_FORMATS: { value: ScoringFormat; label: string; hint: string }[] = [
  { value: "standard", label: "Standard", hint: "0 points per catch" },
  { value: "half_ppr", label: "Half-PPR", hint: "0.5 points per catch" },
  { value: "ppr", label: "PPR", hint: "1 point per catch" },
];

export const DISPLAY_NAME_MAX = 30;

/** Returns an error message, or null if the name is OK. */
export function checkDisplayName(name: string): string | null {
  const n = name.trim();
  if (!n) return "Enter a display name.";
  if (n.length > DISPLAY_NAME_MAX) return `Keep it under ${DISPLAY_NAME_MAX} characters.`;
  return null;
}
