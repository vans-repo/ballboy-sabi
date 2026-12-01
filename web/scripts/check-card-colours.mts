/**
 * Self-check for the match-card colours: every home/away pairing of the
 * clubs in the database must give white text at least 4.5:1 on both halves.
 * The frame's fixed text colours are checked too. Lists the pairings where the clash rule changes the away colour.
 *
 *   node scripts/check-card-colours.mts teams.json
 * (teams.json: the teams table as JSON, slug + primary_colour + secondary_colour)
 */
import { readFileSync } from "node:fs";

import { cardHalves, cardTextContrast, contrast, MIN_CONTRAST } from "../src/lib/team-colours.ts";

type T = { slug: string; primary_colour: string; secondary_colour: string };
const teams: T[] = JSON.parse(readFileSync(process.argv[2], "utf8"));
let worst = 99;
const clashes: string[] = [];
for (const h of teams)
  for (const a of teams) {
    if (h === a) continue;
    const c = cardHalves(h, a);
    const logoOf = (t: T, which: "primary" | "secondary") =>
      which === "primary" ? t.primary_colour : t.secondary_colour;
    for (const [half, t] of [
      [c.home, h],
      [c.away, a],
    ] as const) {
      const r = cardTextContrast(half, logoOf(t, half.logo));
      worst = Math.min(worst, r);
      if (r < MIN_CONTRAST) console.log(`FAIL ${h.slug} v ${a.slug}: ${r.toFixed(2)}`);
    }
    if (c.away.clash)
      clashes.push(
        `${h.slug} v ${a.slug}: away uses ${c.away.clash} (${c.home.bg} / ${c.away.bg})`,
      );
  }
// The frame's fixed pairs (lib/og.tsx colours): band, chances bar, summary rows.
const [N, S, G, A, W] = ["#001F55", "#062664", "#FED700", "#4A90D9", "#FFFFFF"];
for (const [fg, bg] of [
  [N, G],
  [N, W],
  [N, A],
  [G, N],
  [G, S],
  [W, S],
  [W, N],
])
  worst = Math.min(worst, contrast(fg, bg));
console.log(`Worst white-text contrast: ${worst.toFixed(2)}:1 (needs ${MIN_CONTRAST})`);
console.log(
  `${clashes.length} pairings use the clash rule, e.g.:\n  ${clashes.slice(0, 8).join("\n  ")}`,
);
process.exit(worst < MIN_CONTRAST ? 1 : 0);
