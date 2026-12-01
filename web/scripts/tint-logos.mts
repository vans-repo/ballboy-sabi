/**
 * Match-card logos: turns each club logo into tinted PNG copies.
 *
 *   npm run cards:logos
 *   (scripts/tint-logos.mts: an ES module run straight by Node, which strips the types)
 *
 * For every club it writes, under public/cards/logos/:
 *   <slug>-primary.png    the logo in the club's primary colour
 *   <slug>-secondary.png  the logo in the club's secondary colour
 *   <slug>-white.png      the logo in white (the small foreground crest)
 * plus manifest.json, which says where each club's logo came from.
 *
 * Source logos, best first:
 *   1. assets/logos-white/<slug>.png: a white logo, ideally 1000 px or taller.
 *   2. public/crests/<slug>.png: the small colour crest, turned into a
 *      one-colour engraving (softened, since it's blown up about 20 times).
 *      Good enough as a faint background mark. The cards still show the
 *      colour crest in the foreground for these clubs.
 *
 * Club colours come from the site's database (the public teams table), so
 * NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set.
 * Re-run after adding a club, changing a club's colours or adding a logo.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

const WHITE_DIR = "assets/logos-white";
const CREST_DIR = "public/crests";
const OUT_DIR = "public/cards/logos";
/**
 * Output height. A white logo is kept big enough to fill 70–90% of the
 * tallest card (1350 px). A crest has no detail past ~70 px anyway, so it is
 * stored smaller and the card scales it up: keeps the folder to a few MB.
 */
const HEIGHT = { "white-logo": 1200, crest: 480 } as const;

type Team = { slug: string; primary_colour: string; secondary_colour: string };
export type LogoSource = "white-logo" | "crest";

async function loadTeams(): Promise<Team[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key)
    throw new Error("Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.");
  const res = await fetch(`${url}/rest/v1/teams?select=slug,primary_colour,secondary_colour`, {
    headers: { apikey: key, Authorization: `Bearer ${key}` },
  });
  if (!res.ok) throw new Error(`Couldn't read the teams: ${res.status} ${await res.text()}`);
  return res.json();
}

/**
 * The logo as a one-channel mask, HEIGHT pixels tall: how strongly each pixel
 * takes the tint colour.
 *  - White logo: its transparency, as it is.
 *  - Colour crest: transparency times brightness, so the crest's lettering
 *    and artwork survive as a one-colour engraving. Softened a little,
 *    because a 60 px crest blown up 20 times is blocky.
 */
async function mask(file: string, fromCrest: boolean) {
  let img = sharp(file)
    .ensureAlpha()
    .resize({
      height: HEIGHT[fromCrest ? "crest" : "white-logo"],
      fit: "inside",
      kernel: "lanczos3",
    });
  if (fromCrest) img = img.blur(2);
  const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
  const px = info.width * info.height;
  const out = Buffer.alloc(px);
  for (let i = 0; i < px; i++) {
    const [r, g, b, a] = [data[i * 4], data[i * 4 + 1], data[i * 4 + 2], data[i * 4 + 3]];
    // Brightness 0-255, lifted so dark parts of a crest stay faintly visible.
    const light = 80 + (0.2126 * r + 0.7152 * g + 0.0722 * b) * (175 / 255);
    out[i] = fromCrest ? Math.round((a * light) / 255) : a;
  }
  const raw = { width: info.width, height: info.height, channels: 1 as const };
  return { shape: out, raw };
}

/** Fill the mask with one colour and save it as a transparent PNG. */
async function tint(m: Awaited<ReturnType<typeof mask>>, colour: string, out: string) {
  await sharp({
    create: { width: m.raw.width, height: m.raw.height, channels: 3, background: colour },
  })
    .joinChannel(m.shape, { raw: m.raw })
    .png({ palette: true, quality: 90, compressionLevel: 9 }) // 8-bit palette: a fraction of the size
    .toFile(out);
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  const teams = await loadTeams();
  const manifest: Record<string, LogoSource> = {};
  for (const t of teams) {
    const white = join(WHITE_DIR, `${t.slug}.png`);
    const crest = join(CREST_DIR, `${t.slug}.png`);
    const source: LogoSource | null = existsSync(white)
      ? "white-logo"
      : existsSync(crest)
        ? "crest"
        : null;
    if (!source) continue; // no logo of any kind: the card shows colours only
    const m = await mask(source === "white-logo" ? white : crest, source === "crest");
    await tint(m, t.primary_colour, join(OUT_DIR, `${t.slug}-primary.png`));
    await tint(m, t.secondary_colour, join(OUT_DIR, `${t.slug}-secondary.png`));
    await tint(m, "#FFFFFF", join(OUT_DIR, `${t.slug}-white.png`));
    manifest[t.slug] = source;
    console.log(`${t.slug}: ${source}`);
  }
  writeFileSync(join(OUT_DIR, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  const unused = readdirSync(WHITE_DIR).filter(
    (f) => f.endsWith(".png") && !teams.some((t) => `${t.slug}.png` === f),
  );
  if (unused.length) console.warn(`No club matches these white logos: ${unused.join(", ")}`);
  console.log(`Wrote ${Object.keys(manifest).length} clubs to ${OUT_DIR}.`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
