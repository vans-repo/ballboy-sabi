import { ImageResponse } from "next/og";

import { frame, kitFonts } from "@/lib/card-kit";
import { PosterScene } from "@/lib/card-scenes";
import { OG_SIZE } from "@/lib/og";

export const alt = "NPFL match predictions and Call It, a free prediction game";
export const size = OG_SIZE;
export const contentType = "image/png";

/** The default link preview (WhatsApp, X, Facebook) for pages without their own. */
export default async function Image() {
  return new ImageResponse(
    <PosterScene
      f={frame(size.width, size.height)}
      label="NPFL"
      title={["NPFL", "PREDICTIONS"]}
      text="Home, draw and away chances for every match. Then call them yourself."
    />,
    { ...size, fonts: await kitFonts() },
  );
}
