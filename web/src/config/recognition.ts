/*
 * How Call It celebrates players. Everything here is earned by playing, and
 * none of it resets to zero in a way that ends the chase.
 *
 *  - Levels: all-time points move you up, and you never drop. Change the
 *    names or thresholds here; the site and cards follow.
 *  - Called It: a correct pick worth CALLED_IT_POINTS or more (a result the
 *    Ballboy gave under a 30% chance). The database counts these in
 *    player_stats; keep the two in step if you change it.
 *  - Picking run: matchdays in a row with at least one pick.
 *  - Founding Fan: the first FOUNDING_FANS fans to sign up, for good.
 */

export const LEVELS = [
  { name: "Trialist", from: 0 },
  { name: "Squad Player", from: 20 },
  { name: "First Team", from: 60 },
  { name: "Captain", from: 150 },
  { name: "Club Legend", from: 300 },
  { name: "Hall of Fame", from: 600 },
] as const;

export const CALLED_IT_POINTS = 4;
export const FOUNDING_FANS = 100;

export type Level = { name: string; from: number; next: { name: string; from: number } | null };

/** The level for some all-time points, and the one after it. */
export function levelFor(points: number): Level {
  const i = LEVELS.findLastIndex((l) => points >= l.from);
  const at = LEVELS[Math.max(0, i)];
  return { name: at.name, from: at.from, next: LEVELS[i + 1] ?? null };
}

/** "6 in a row", or nothing under 2. */
export const runWords = (run: number) => (run >= 2 ? `${run} in a row` : null);
