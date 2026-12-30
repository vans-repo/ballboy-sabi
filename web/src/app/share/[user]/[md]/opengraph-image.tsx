import { ImageResponse } from "next/og";

import { frame, kitFonts } from "@/lib/card-kit";
import { PodiumScene, PosterScene } from "@/lib/card-scenes";
import { ordinal } from "@/lib/format";
import { OG_SIZE } from "@/lib/og";
import { matchdayCard } from "@/lib/share";

export const alt = "A fan's Call It score for one matchday";
export const size = OG_SIZE;
export const contentType = "image/png";

/** "My Matchday": the fan's points in the centre circle, their rank and how they did against The Ballboy. */
export default async function Image({ params }: { params: Promise<{ user: string; md: string }> }) {
  const { user, md } = await params;
  const card = await matchdayCard(user, Number(md));
  const f = frame(size.width, size.height);
  const fonts = await kitFonts();
  if (!card)
    return new ImageResponse(
      <PosterScene
        f={f}
        label="CALL IT"
        title={["BEAT THE", "BALLBOY"]}
        text="Pick home, draw or away for every NPFL match."
      />,
      { ...size, fonts },
    );
  const beat = card.ballboy ? card.me.points - card.ballboy.points : null;
  const versus =
    beat === null
      ? null
      : beat > 0
        ? `${beat} more than the Ballboy`
        : beat === 0
          ? "Level with the Ballboy"
          : `The Ballboy scored ${card.ballboy!.points}`;
  return new ImageResponse(
    <PodiumScene
      f={f}
      label="CALL IT"
      title={["MY", `MATCHDAY ${card.md}`]}
      name={card.name}
      points={card.me.points}
      sub={`MATCHDAY ${card.md}`}
      list={[
        { left: "Place", right: `${ordinal(card.me.rank)} of ${card.fans + 1}` },
        { left: "Results right", right: String(card.me.correct) },
        { left: "Exact scores", right: String(card.me.exact) },
      ]}
      note={versus ?? undefined}
      ask="CAN YOU BEAT ME?"
    />,
    { ...size, fonts },
  );
}
