import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const OG_SIZE = { width: 1200, height: 630 };
export const NAVY = "#001F55";
export const GOLD = "#FED700";
export const AWAY = "#4A90D9";

/** Barlow Condensed, bundled (OFL, see assets/fonts/OFL.txt) so images need no network. */
export async function ogFonts() {
  const dir = join(process.cwd(), "assets/fonts");
  const [semi, heavy] = await Promise.all([
    readFile(join(dir, "BarlowCondensed-600.woff")),
    readFile(join(dir, "BarlowCondensed-800.woff")),
  ]);
  return [
    { name: "Barlow Condensed", data: semi, weight: 600 as const, style: "normal" as const },
    { name: "Barlow Condensed", data: heavy, weight: 800 as const, style: "normal" as const },
  ];
}
