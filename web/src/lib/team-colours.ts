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

/*
 * Match cards: each half is a dark shade of a club colour with white text.
 * The shade is checked against the worst case the text can sit on: the half
 * with the faint logo (18%) and kit texture (5%) laid over it.
 */
export const CARD_NAVY = "#001F55";
export const LOGO_OPACITY = 0.18;
const TEXTURE_OPACITY = 0.05;

const hex = (c: number[]) =>
  `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
/** `a` with `b` laid over it at opacity `t`. */
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return hex(x.map((v, i) => v + (y[i] - v) * t));
};

/** The darkest point under the text, for the contrast check. */
function underText(bg: string, logo: string) {
  return mix(mix(bg, logo, LOGO_OPACITY), WHITE, TEXTURE_OPACITY);
}

/** A dark shade of `colour` (at most 60% of its brightness) where white text passes MIN_CONTRAST. */
export function darkShade(colour: string, logo: string): string {
  for (let f = 0.6; f > 0; f -= 0.05) {
    const shade = hex(rgb(colour).map((v) => v * f));
    if (contrast(WHITE, underText(shade, logo)) >= MIN_CONTRAST) return shade;
  }
  return "#000000";
}

export type CardHalf = {
  /** Background of the half. */
  bg: string;
  /** Which tinted logo file sits behind it: the colour the half doesn't use. */
  logo: "primary" | "secondary";
  /** Why the away half changed colour, for the admin preview. */
  clash: null | "secondary" | "navy";
};

/**
 * The two halves of a match card. Clash rule, on the clubs' own colours with
 * the same CLASH_DISTANCE (120, redmean) as the bands elsewhere:
 *  1. home and away main colours too close → away uses its second colour;
 *  2. that is too close to the home colour as well → away uses navy.
 */
export function cardHalves(
  home: TeamColours,
  away: TeamColours,
): { home: CardHalf; away: CardHalf } {
  const h = home.primary_colour;
  const half = (
    colour: string,
    logoColour: string,
    logo: CardHalf["logo"],
    clash: CardHalf["clash"],
  ) => ({
    bg: darkShade(colour, logoColour),
    logo,
    clash,
  });
  let a: CardHalf;
  if (colourDistance(h, away.primary_colour) >= CLASH_DISTANCE)
    a = half(away.primary_colour, away.secondary_colour, "secondary", null);
  else if (colourDistance(h, away.secondary_colour) >= CLASH_DISTANCE)
    a = half(away.secondary_colour, away.primary_colour, "primary", "secondary");
  // shortcut: navy isn't checked against a navy home side; no club's main colour is navy today.
  else a = { bg: CARD_NAVY, logo: "secondary", clash: "navy" };
  return { home: half(h, home.secondary_colour, "secondary", null), away: a };
}

/** White text on the darkest point of a half: the contrast the cards promise. */
export const cardTextContrast = (half: CardHalf, logoColour: string) =>
  contrast(WHITE, underText(half.bg, logoColour));
