import "server-only";

import { createHash } from "node:crypto";

import { ImageResponse } from "next/og";

import { type Crests, frame, type Frame, kitFonts, loadCrests, pct } from "@/lib/card-kit";
import { MatchScene, PodiumScene, TallyScene } from "@/lib/card-scenes";
import {
  getCalledIt,
  getFrozenPredictions,
  getLatestPredictions,
  getLeaderboard,
  type Match,
  type Prediction,
  type Team,
} from "@/lib/data";
import { getContext } from "@/lib/data/context";
import { hasResult, likeliest, outcomeOf, type Outcome } from "@/lib/football";
import { formatDay, formatKickoffTime } from "@/lib/format";

/*
 * Match card images for X and Instagram (step 1 of the automation plan).
 *
 *   preview           before kick-off: the chances bar and the most likely result
 *   result            after the match: the score, what the Ballboy said, Called it / Missed it
 *   matchday-summary  "6 of 9 called" for a matchday, plus its top fan
 *   matchday-honours  the matchday's top fans and everyone who made a Called It
 *
 * Each comes in two sizes: x (1600×900) and ig (1080×1350, portrait).
 * Served at /api/cards/<type>/<id>?format=x|ig. No betting words, ever.
 */

export const CARD_TYPES = ["preview", "result", "matchday-summary", "matchday-honours"] as const;
export type CardType = (typeof CARD_TYPES)[number];
export const FORMATS = { x: { width: 1600, height: 900 }, ig: { width: 1080, height: 1350 } };
export type Format = keyof typeof FORMATS;

type MatchCard = {
  type: "preview" | "result";
  match: Match;
  md: number | null;
  home: Team;
  away: Team;
  p: Prediction;
};
type SummaryCard = {
  type: "matchday-summary";
  md: number;
  right: number;
  total: number;
  results: { home: Team; away: Team; hg: number; ag: number; called: boolean }[];
  topFan: { name: string; points: number } | null;
};
type HonoursCard = {
  type: "matchday-honours";
  md: number;
  top: { rank: number; name: string; points: number }[];
  ballboy: number | null;
  calledIt: { name: string; count: number }[];
};
export type CardData = MatchCard | SummaryCard | HonoursCard;

/** Cards for a whole matchday (id = matchday id) rather than one match. */
export const isMatchdayCard = (d: CardData): d is SummaryCard | HonoursCard =>
  d.type === "matchday-summary" || d.type === "matchday-honours";

/**
 * The data behind a card, or null when there's nothing honest to show
 * (no prediction yet, no result yet, an unknown id). Reads the same tagged
 * caches as the site, so a saved result or a model run updates the cards.
 */
export async function cardData(type: CardType, id: string): Promise<CardData | null> {
  const ctx = await getContext();
  if (type === "matchday-honours") {
    const ms = ctx.matches.filter((m) => m.matchdayId === id);
    if (!ms.length) return null;
    const rows = await getLeaderboard("matchday", id);
    const fans = rows.filter((r) => !r.isBallboy && r.points > 0);
    if (!fans.length) return null; // nobody has scored: nothing to honour
    return {
      type,
      md: ms[0].matchday ?? 0,
      top: fans.slice(0, 5).map((r, i) => ({ rank: i + 1, name: r.name, points: r.points })),
      ballboy: rows.find((r) => r.isBallboy)?.points ?? null,
      calledIt: await getCalledIt(ms.map((m) => m.id)),
    };
  }
  if (type === "matchday-summary") {
    const ms = ctx.matches.filter((m) => m.matchdayId === id);
    if (!ms.length) return null;
    const frozen = await getFrozenPredictions();
    const scored = ms.filter((m) => hasResult(m) && frozen[m.id]);
    if (!scored.length) return null;
    const results = scored.map((m) => ({
      home: ctx.teams.get(m.homeId)!,
      away: ctx.teams.get(m.awayId)!,
      hg: m.homeGoals!,
      ag: m.awayGoals!,
      called: likeliest(frozen[m.id]) === outcomeOf(m),
    }));
    const fan = (await getLeaderboard("matchday", id)).find((r) => !r.isBallboy && r.points > 0);
    return {
      type,
      md: ms[0].matchday ?? 0,
      right: results.filter((r) => r.called).length,
      total: results.length,
      results,
      topFan: fan ? { name: fan.name, points: fan.points } : null,
    };
  }
  const m = ctx.matches.find((x) => x.id === id);
  if (!m) return null;
  const [latest, frozen] = await Promise.all([getLatestPredictions(), getFrozenPredictions()]);
  // A result is judged on the prediction frozen at kick-off; a preview shows the latest.
  const p = type === "result" ? frozen[m.id] : (latest[m.id] ?? frozen[m.id]);
  if (!p || (type === "result") !== hasResult(m)) return null;
  return {
    type,
    match: m,
    md: m.matchday,
    home: ctx.teams.get(m.homeId)!,
    away: ctx.teams.get(m.awayId)!,
    p,
  };
}

/** Short hash of a card's data: changes whenever the picture would. Added as ?v= to bust caches. */
export function cardVersion(d: CardData): string {
  return createHash("sha1").update(JSON.stringify(d)).digest("hex").slice(0, 10);
}

/* ------------------------------------------------------------------ images */

const outcomeText = (o: Outcome, d: MatchCard) =>
  o === "draw" ? "A draw" : `${(o === "home" ? d.home : d.away).name} win`;

/** Preview or result: the shared match scene (lib/card-scenes). */
function MatchCardImage({ d, f, crests }: { d: MatchCard; f: Frame; crests: Crests }) {
  const m = d.match;
  const o = likeliest(d.p);
  // The likeliest score that fits the likeliest result (the single likeliest score is often a draw).
  const top = d.p.top_scores?.find(
    (x) => (x.home > x.away ? "home" : x.home === x.away ? "draw" : "away") === o,
  );
  const said = pct(o === "home" ? d.p.p_home : o === "draw" ? d.p.p_draw : d.p.p_away);
  const played = d.type === "result";
  return (
    <MatchScene
      f={f}
      home={d.home}
      away={d.away}
      crests={crests}
      p={d.p}
      label={d.md ? `MATCHDAY ${d.md}` : "NPFL"}
      when={played ? formatDay(m.kickoff) : `${formatDay(m.kickoff)}, ${formatKickoffTime(m)}`}
      goals={played ? [m.homeGoals!, m.awayGoals!] : null}
      line={
        played
          ? `The Ballboy said: ${outcomeText(o, d)} (${said}%)`
          : `Most likely: ${outcomeText(o, d)}${top ? `, ${top.home}–${top.away}` : ""}`
      }
      called={played ? o === outcomeOf(m) : undefined}
      ask={played ? "CALL THE NEXT ONE" : "CAN YOU CALL IT?"}
    />
  );
}

function SummaryImage({ d, f }: { d: SummaryCard; f: Frame }) {
  return (
    <TallyScene
      f={f}
      label={`MATCHDAY ${d.md}`}
      big={`${d.right}/${d.total}`}
      caption={["RESULTS THE", "BALLBOY CALLED"]}
      rows={d.results.map((r) => ({
        left: r.home.name,
        mid: `${r.hg}–${r.ag}`,
        right: r.away.name,
        mark: r.called ? "called" : "missed",
      }))}
      extra={d.topFan ? `Top fan: ${d.topFan.name}, ${d.topFan.points} pts` : undefined}
      ask="CAN YOU BEAT THE BALLBOY?"
    />
  );
}

/** Matchday Honours: the matchday's winner in the centre circle, the next four and every Called It. */
function HonoursImage({ d, f }: { d: HonoursCard; f: Frame }) {
  const [first, ...rest] = d.top;
  const MAX = f.wide ? 8 : 10;
  const chips = d.calledIt
    .slice(0, MAX)
    .map((c) => (c.count > 1 ? `${c.name} ×${c.count}` : c.name));
  if (d.calledIt.length > MAX) chips.push(`and ${d.calledIt.length - MAX} more`);
  return (
    <PodiumScene
      f={f}
      label={`MATCHDAY ${d.md}`}
      title={["MATCHDAY", "HONOURS"]}
      name={first.name}
      points={first.points}
      sub={`TOP OF MATCHDAY ${d.md}`}
      list={rest.map((r) => ({ left: `${r.rank}. ${r.name}`, right: `${r.points} pts` }))}
      chipsTitle={chips.length ? "CALLED IT: RIGHT WHEN THE BALLBOY GAVE IT UNDER 30%" : undefined}
      chips={chips.length ? chips : undefined}
      note={
        d.ballboy !== null
          ? `Every matchday starts at zero. The Ballboy scored ${d.ballboy}.`
          : "Every matchday starts at zero."
      }
      ask="CALL THE NEXT MATCHDAY"
    />
  );
}

/** The PNG for a card. */
export async function cardImage(d: CardData, format: Format, init: ResponseInit = {}) {
  const { width, height } = FORMATS[format];
  const f = frame(width, height);
  const crests = isMatchdayCard(d) ? {} : await loadCrests([d.home, d.away]);
  return new ImageResponse(
    d.type === "matchday-honours" ? (
      <HonoursImage d={d} f={f} />
    ) : d.type === "matchday-summary" ? (
      <SummaryImage d={d} f={f} />
    ) : (
      <MatchCardImage d={d} f={f} crests={crests} />
    ),
    { width, height, fonts: await kitFonts(), ...init },
  );
}

/** Data for /admin/cards: the next matchday and the last one with results. */
export async function adminCardList() {
  const now = Date.now();
  const ctx = await getContext();
  const [latest, frozen] = await Promise.all([getLatestPredictions(), getFrozenPredictions()]);
  const season = ctx.matches.filter((m) => m.seasonId === ctx.current.id && m.matchdayId);
  const upcoming = season.filter(
    (m) => !hasResult(m) && Date.parse(m.kickoff) > now && (latest[m.id] ?? frozen[m.id]),
  );
  const played = season.filter((m) => hasResult(m) && frozen[m.id]);
  const nextMd = upcoming.length ? Math.min(...upcoming.map((m) => m.matchday ?? 0)) : null;
  const lastMd = played.length ? Math.max(...played.map((m) => m.matchday ?? 0)) : null;
  const pick = (type: "preview" | "result", ms: Match[], md: number | null) =>
    ms
      .filter((m) => m.matchday === md)
      .sort((a, b) => a.kickoff.localeCompare(b.kickoff))
      .map((m) => ({ type, id: m.id }));
  const lastId = played.find((m) => m.matchday === lastMd)?.matchdayId ?? null;
  return {
    nextMd,
    lastMd,
    cards: [
      ...pick("preview", upcoming, nextMd),
      ...pick("result", played, lastMd),
      ...(lastId
        ? [
            { type: "matchday-summary" as const, id: lastId },
            { type: "matchday-honours" as const, id: lastId },
          ]
        : []),
    ],
  };
}
