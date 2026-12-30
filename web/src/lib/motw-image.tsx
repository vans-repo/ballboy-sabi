import "server-only";

import { ImageResponse } from "next/og";

import { type Crests, frame, type Frame, kitFonts, loadCrests } from "@/lib/card-kit";
import { MatchScene, PosterScene, TallyScene } from "@/lib/card-scenes";
import { formatDay, formatKickoffTime } from "@/lib/format";
import { likeliest } from "@/lib/football";
import type { Motw } from "@/lib/motw";

/*
 * Match of the Week images, in the same look as the match cards
 * (lib/card-kit, lib/card-scenes):
 *
 *   poster  1080×1350  "Save image": Instagram feed, WhatsApp, X
 *   card    1200×630   the link preview WhatsApp, X and Facebook show
 */

export const POSTER_SIZE = { width: 1080, height: 1350 };
export const CARD_SIZE = { width: 1200, height: 630 };

function headline(w: Motw): string[] {
  if (w.kind === "match") return ["MATCH OF", "THE WEEK"];
  if (w.kind === "recap") return ["THE BALLBOY'S", "WEEK"];
  return ["BEAT THE", "BALLBOY"];
}

function labelText(w: Motw): string | undefined {
  if (w.kind !== "match") return undefined;
  return w.label === "upset" ? "ONE TO WATCH" : w.label === "closest" ? "CLOSEST CALL" : undefined;
}

function MotwImage({ w, f, crests }: { w: Motw; f: Frame; crests: Crests }) {
  if (w.kind === "start")
    return (
      <PosterScene
        f={f}
        label="NPFL"
        title={headline(w)}
        text="Pick home, draw or away for every NPFL match. Score more for the results the Ballboy thought unlikely."
      />
    );
  if (w.kind === "recap")
    return (
      <TallyScene
        f={f}
        label={`MATCHDAY ${w.md}`}
        big={`${w.right}/${w.total}`}
        caption={["RESULTS THE", "BALLBOY CALLED"]}
        rows={w.top.map((t) => ({
          left: `${t.position}. ${t.team.name}`,
          mid: String(t.points),
          right: "pts",
          mark: "none",
        }))}
        extra="Top of the table"
        ask="CALL THE NEXT MATCHDAY"
      />
    );
  const o = likeliest(w.p);
  const top = w.p.top_scores?.find(
    (x) => (x.home > x.away ? "home" : x.home === x.away ? "draw" : "away") === o,
  );
  const who = o === "draw" ? "A draw" : `${(o === "home" ? w.home : w.away).name} win`;
  return (
    <MatchScene
      f={f}
      home={w.home}
      away={w.away}
      crests={crests}
      p={w.p}
      label={`MATCHDAY ${w.md}`}
      when={`${formatDay(w.match.kickoff)}, ${formatKickoffTime(w.match)}`}
      goals={null}
      title={f.wide && f.h < 700 ? undefined : headline(w)}
      tag={labelText(w) ?? (f.wide && f.h < 700 ? "MATCH OF THE WEEK" : undefined)}
      line={`Most likely: ${who}${top ? `, ${top.home}–${top.away}` : ""}`}
    />
  );
}

async function draw(w: Motw, size: { width: number; height: number }, init?: ResponseInit) {
  const crests = w.kind === "match" ? await loadCrests([w.home, w.away]) : {};
  return new ImageResponse(<MotwImage w={w} f={frame(size.width, size.height)} crests={crests} />, {
    ...size,
    fonts: await kitFonts(),
    ...init,
  });
}

export const motwPoster = (w: Motw, init?: ResponseInit) => draw(w, POSTER_SIZE, init);
export const motwCard = (w: Motw) => draw(w, CARD_SIZE);
