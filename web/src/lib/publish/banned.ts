/**
 * Words that must never appear in anything the site generates (project
 * rules: no betting, ever). Plurals are caught too.
 */
export const BANNED_WORDS = [
  "odds",
  "bet",
  "betting",
  "stake",
  "banker",
  "sure win",
  "tips",
  "accumulator",
  "acca",
  "booking code",
  "slip",
] as const;

const PATTERN = new RegExp(
  `\\b(${BANNED_WORDS.map((w) => (w === "tips" ? "tip" : w).replace(" ", "\\s+")).join("|")})s?\\b`,
  "i",
);

/** The first banned word in `text`, or null when it's clean. */
export function bannedWord(text: string): string | null {
  return PATTERN.exec(text)?.[0] ?? null;
}
