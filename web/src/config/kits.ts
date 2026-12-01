/**
 * Home-kit design per club (by slug), drawn as a faint texture behind the
 * team's colour band on match headers and posters. Clubs not listed are
 * plain. Update when a club changes its kit design.
 */
export type KitPattern =
  "plain" | "stripes" | "pinstripes" | "hoops" | "sash" | "halves" | "checks";

export const KIT_PATTERNS: Record<string, KitPattern> = {};

/**
 * CSS background-image for a kit texture in `colour` (#rrggbb), at very low
 * opacity so it reads as texture, never as contrast against the code.
 * `scale` sizes the stripes to the band (1 = a ~180px-tall header).
 */
export function kitTexture(pattern: KitPattern | undefined, colour: string, scale = 1) {
  const c = `${colour}0D`; // ~5% opacity: a texture, not a contrast
  const w = Math.round(14 * scale);
  const thin = Math.max(2, Math.round(2 * scale));
  switch (pattern) {
    case "stripes":
      return `repeating-linear-gradient(90deg, ${c} 0px, ${c} ${w}px, transparent ${w}px, transparent ${w * 2}px)`;
    case "pinstripes":
      return `repeating-linear-gradient(90deg, ${c} 0px, ${c} ${thin}px, transparent ${thin}px, transparent ${w}px)`;
    case "hoops":
      return `repeating-linear-gradient(0deg, ${c} 0px, ${c} ${w}px, transparent ${w}px, transparent ${w * 2}px)`;
    case "sash":
      return `linear-gradient(135deg, transparent 38%, ${c} 38%, ${c} 62%, transparent 62%)`;
    case "halves":
      return `linear-gradient(90deg, transparent 50%, ${c} 50%)`;
    case "checks":
      return `repeating-linear-gradient(90deg, ${c} 0px, ${c} ${w}px, transparent ${w}px, transparent ${w * 2}px), repeating-linear-gradient(0deg, ${c} 0px, ${c} ${w}px, transparent ${w}px, transparent ${w * 2}px)`;
    default:
      return undefined;
  }
}
