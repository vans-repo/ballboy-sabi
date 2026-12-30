import { ImageResponse } from "next/og";

import { frame, kitFonts, loadCrests, pct } from "@/lib/card-kit";
import { MatchScene, PosterScene } from "@/lib/card-scenes";
import { getFrozenPredictions, getLatestPredictions } from "@/lib/data";
import { getContext } from "@/lib/data/context";
import { hasResult, likeliest, outcomeOf } from "@/lib/football";
import { formatDay, formatKickoffTime } from "@/lib/format";
import { OG_SIZE } from "@/lib/og";

export const alt = "Match prediction: Home, Draw and Away percentages";
export const size = OG_SIZE;
export const contentType = "image/png";

/** Link preview for a match: the match card's scene, with One To Watch when it has an Upset Alert. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getContext();
  const m = ctx.matches.find((x) => x.id === id);
  const f = frame(size.width, size.height);
  const fonts = await kitFonts();
  const [latest, frozen] = await Promise.all([getLatestPredictions(), getFrozenPredictions()]);
  const played = m ? hasResult(m) : false;
  // A result is judged on the prediction frozen at kick-off; before that, the latest.
  const p = m ? (played ? (frozen[m.id] ?? latest[m.id]) : (latest[m.id] ?? frozen[m.id])) : null;
  if (!m || !p)
    return new ImageResponse(
      <PosterScene
        f={f}
        label="NPFL"
        title={["NPFL", "PREDICTIONS"]}
        text="The Ballboy's chances appear here once the model has run."
      />,
      { ...size, fonts },
    );

  const home = ctx.teams.get(m.homeId)!;
  const away = ctx.teams.get(m.awayId)!;
  const o = likeliest(p);
  const who = o === "draw" ? "A draw" : `${(o === "home" ? home : away).name} win`;
  const when = m.kickoffEstimated
    ? `${ctx.seasonLabel(m.seasonId)} season`
    : played || m.status !== "scheduled"
      ? formatDay(m.kickoff)
      : `${formatDay(m.kickoff)}, ${formatKickoffTime(m)}`;
  const said = pct(o === "home" ? p.p_home : o === "draw" ? p.p_draw : p.p_away);
  return new ImageResponse(
    <MatchScene
      f={f}
      home={home}
      away={away}
      crests={await loadCrests([home, away])}
      p={p}
      label={m.matchday ? `MATCHDAY ${m.matchday}` : "NPFL"}
      when={when}
      goals={played ? [m.homeGoals!, m.awayGoals!] : null}
      tag={!played && p.upset_alert ? "ONE TO WATCH" : undefined}
      line={played ? `The Ballboy said: ${who} (${said}%)` : `Most likely: ${who}`}
      called={played && frozen[m.id] ? likeliest(frozen[m.id]) === outcomeOf(m) : undefined}
      ask={played ? "CALL THE NEXT ONE" : undefined}
    />,
    { ...size, fonts },
  );
}
