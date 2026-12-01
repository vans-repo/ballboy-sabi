/**
 * The two team-colour bands on posters and match headers. Each band uses
 * the team's main colour with its code in the team's second colour. When the
 * two main colours are too alike (blue v blue, the usual green-and-yellow
 * clash), the away side switches to its second colour, the way an away kit
 * would: band in the second colour, code in the main colour. A code colour
 * that doesn't reach MIN_CONTRAST on its band becomes white or ink instead.
 */
type TeamColours = { primary_colour: string; secondary_colour: string };
export type Band = { bg: string; fg: string };

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Rough perceptual distance (redmean); under about 120 the bands look the same. */
export function colourDistance(a: string, b: string): number {
  const [r1, g1, b1] = rgb(a);
  const [r2, g2, b2] = rgb(b);
  const rm = (r1 + r2) / 2;
  const dr = r1 - r2,
    dg = g1 - g2,
    db = b1 - b2;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}

export const CLASH_DISTANCE = 120;

/** WCAG relative luminance of a #rrggbb colour. */
function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, from 1 (none) to 21 (black on white). */
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Codes need real contrast on their band, not an outline to rescue them. */
export const MIN_CONTRAST = 4.5;
const WHITE = "#FFFFFF";
const INK = "#0A1730";

/** The team's own colour when it reads on the band; otherwise white or ink, whichever reads better. */
function readableOn(bg: string, preferred: string): string {
  if (contrast(bg, preferred) >= MIN_CONTRAST) return preferred;
  return contrast(bg, WHITE) >= contrast(bg, INK) ? WHITE : INK;
}

export function teamBands(home: TeamColours, away: TeamColours): { home: Band; away: Band } {
  const h = { bg: home.primary_colour, fg: readableOn(home.primary_colour, home.secondary_colour) };
  const clash = colourDistance(home.primary_colour, away.primary_colour) < CLASH_DISTANCE;
  const a = clash
    ? { bg: away.secondary_colour, fg: readableOn(away.secondary_colour, away.primary_colour) }
    : { bg: away.primary_colour, fg: readableOn(away.primary_colour, away.secondary_colour) };
  return { home: h, away: a };
}
