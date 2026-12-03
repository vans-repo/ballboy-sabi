import "server-only";

import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

import { ImageResponse } from "next/og";

import { LOGO_PATH, LOGO_VIEWBOX } from "@/components/logo";
import { KIT_PATTERNS, kitTexture } from "@/config/kits";
import { FREE_SHORT, SITE_NAME } from "@/config/site";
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
import { AWAY, GOLD, NAVY, ogFonts, SURFACE } from "@/lib/og";
import { cardHalves, LOGO_OPACITY, type CardHalf } from "@/lib/team-colours";
import manifest from "../../public/cards/logos/manifest.json";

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

type LogoSource = "white-logo" | "crest";
type Files = Record<string, string>;
const LOGOS = manifest as Record<string, LogoSource>;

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

const INTER = "Inter";
const n = (p: number | string) => Math.round(Number(p) * 100);
const WHITE = "#FFFFFF";

async function cardFonts() {
  const dir = join(process.cwd(), "assets/fonts");
  const [regular, medium] = await Promise.all([
    readFile(join(dir, "Inter-400.woff")),
    readFile(join(dir, "Inter-500.woff")),
  ]);
  return [
    ...(await ogFonts()),
    { name: INTER, data: regular, weight: 400 as const, style: "normal" as const },
    { name: INTER, data: medium, weight: 500 as const, style: "normal" as const },
  ];
}

/** Sizes that differ between the wide X card and the tall Instagram card. */
function layout(format: Format) {
  const { width, height } = FORMATS[format];
  const x = format === "x";
  return {
    width,
    height,
    band: x ? 96 : 120,
    pad: x ? 56 : 48,
    crest: x ? 120 : 150,
    name: x ? 64 : 62,
    score: x ? 260 : 280,
    body: x ? 30 : 32,
  };
}

type L = ReturnType<typeof layout>;

function Logo({ height }: { height: number }) {
  const [, , w, h] = LOGO_VIEWBOX.split(" ").map(Number);
  return (
    <svg width={(height * w) / h} height={height} viewBox={LOGO_VIEWBOX}>
      <path fill={GOLD} fillRule="evenodd" d={LOGO_PATH} />
    </svg>
  );
}

/** The fixed Ballboy Sabi frame: navy band, gold mark and name, a gold rule under it. */
function TopBand({ l, right }: { l: L; right: string }) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        height: l.band,
        padding: `0 ${l.pad}px`,
        background: NAVY,
        borderBottom: `6px solid ${GOLD}`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
        <Logo height={l.band * 0.5} />
        <div style={{ display: "flex", fontSize: l.band * 0.46, fontWeight: 800, color: GOLD }}>
          {SITE_NAME.toUpperCase()}
        </div>
      </div>
      <div style={{ display: "flex", fontSize: l.band * 0.36, fontWeight: 600, color: WHITE }}>
        {right}
      </div>
    </div>
  );
}

function Footer({ l, text }: { l: L; text: string }) {
  return (
    <div
      style={{
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        padding: `${l.pad * 0.45}px ${l.pad}px`,
        background: NAVY,
        borderTop: `6px solid ${GOLD}`,
        fontFamily: INTER,
        fontSize: l.body * 0.85,
        color: WHITE,
      }}
    >
      <div style={{ display: "flex" }}>{text}</div>
      <div style={{ display: "flex", color: GOLD, fontWeight: 500 }}>{FREE_SHORT}</div>
    </div>
  );
}

/**
 * One club's half: dark shade of its colour, kit texture, the big faint
 * logo cropped at the outer edge, then crest, name and (on results) goals.
 */
function Half({
  l,
  files,
  team,
  half,
  side,
  goals,
  h,
}: {
  l: L;
  files: Files;
  team: Team;
  half: CardHalf;
  side: "home" | "away";
  goals: number | null;
  h: number;
}) {
  const texture = kitTexture(KIT_PATTERNS[team.slug], WHITE, l.width / 800);
  // Logos only when the site shows crests ("Hide all crests" in admin blanks crest_url).
  const source = team.crest_url ? LOGOS[team.slug] : undefined;
  const big = h * 0.85;
  const crestSrc =
    source === "white-logo" ? files[`${team.slug}-white.png`] : files[`${team.slug}-crest`];
  const outer = side === "home" ? "left" : "right";
  return (
    <div
      style={{
        display: "flex",
        flex: 1,
        position: "relative",
        overflow: "hidden",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 18,
        padding: `0 ${l.pad}px`,
        backgroundColor: half.bg,
        // The image renderer chokes on an undefined backgroundImage: only set it for a real texture.
        ...(texture ? { backgroundImage: texture } : {}),
        color: WHITE,
      }}
    >
      {source && files[`${team.slug}-${half.logo}.png`] && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={files[`${team.slug}-${half.logo}.png`]}
          width={big}
          height={big}
          alt=""
          style={{
            position: "absolute",
            top: (h - big) / 2,
            [outer]: -big * 0.35,
            objectFit: "contain",
            opacity: LOGO_OPACITY,
          }}
        />
      )}
      {crestSrc && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={crestSrc}
          width={l.crest}
          height={l.crest}
          alt=""
          style={{ objectFit: "contain" }}
        />
      )}
      <div
        style={{
          display: "flex",
          textAlign: "center",
          justifyContent: "center",
          fontSize: l.name,
          fontWeight: 800,
          lineHeight: 0.95,
        }}
      >
        {team.name.toUpperCase()}
      </div>
      {goals !== null && (
        <div style={{ display: "flex", fontSize: l.score, fontWeight: 800, lineHeight: 0.85 }}>
          {String(goals)}
        </div>
      )}
    </div>
  );
}

function Split({ l, files, d, h }: { l: L; files: Files; d: MatchCard; h: number }) {
  const halves = cardHalves(d.home, d.away);
  const played = d.type === "result";
  const vs = l.width * 0.07;
  return (
    <div style={{ display: "flex", position: "relative", height: h }}>
      <Half
        l={l}
        files={files}
        team={d.home}
        half={halves.home}
        side="home"
        h={h}
        goals={played ? d.match.homeGoals : null}
      />
      <Half
        l={l}
        files={files}
        team={d.away}
        half={halves.away}
        side="away"
        h={h}
        goals={played ? d.match.awayGoals : null}
      />
      <div
        style={{
          position: "absolute",
          top: h / 2 - vs / 2,
          left: l.width / 2 - vs / 2,
          width: vs,
          height: vs,
          borderRadius: vs,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: NAVY,
          border: `4px solid ${GOLD}`,
          color: GOLD,
          fontSize: vs * 0.38,
          fontWeight: 800,
        }}
      >
        {played ? "FT" : "VS"}
      </div>
    </div>
  );
}

/** The model's chances, Home / Draw / Away. Every label is checked for 4.5:1 in tests. */
function ChancesBar({ l, p }: { l: L; p: Prediction }) {
  const parts = [
    { name: "HOME", v: n(p.p_home), bg: GOLD, fg: NAVY },
    { name: "DRAW", v: n(p.p_draw), bg: WHITE, fg: NAVY },
    { name: "AWAY", v: n(p.p_away), bg: AWAY, fg: NAVY },
  ];
  return (
    <div style={{ display: "flex", height: l.body * 3.2, borderRadius: 14, overflow: "hidden" }}>
      {parts.map((x) => (
        <div
          key={x.name}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            padding: "0 18px",
            background: x.bg,
            color: x.fg,
            flexGrow: Math.max(x.v, 20),
            flexBasis: 0,
          }}
        >
          <div style={{ display: "flex", fontSize: l.body * 0.85, fontWeight: 800 }}>{x.name}</div>
          <div
            style={{ display: "flex", fontSize: l.body * 1.9, fontWeight: 800 }}
          >{`${x.v}%`}</div>
        </div>
      ))}
    </div>
  );
}

function outcomeText(o: Outcome, d: MatchCard) {
  return o === "draw" ? "A draw" : `${(o === "home" ? d.home : d.away).name} win`;
}

/** The navy panel under the halves: what this card type is about. */
function Panel({ l, d }: { l: L; d: MatchCard }) {
  const o = likeliest(d.p);
  // The likeliest score that fits the likeliest result (the single likeliest score is often a draw).
  const top = d.p.top_scores?.find(
    (x) => (x.home > x.away ? "home" : x.home === x.away ? "draw" : "away") === o,
  );
  const line = { display: "flex", fontFamily: INTER, fontSize: l.body, color: WHITE } as const;
  if (d.type === "preview")
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 20,
          padding: `${l.pad * 0.6}px ${l.pad}px`,
        }}
      >
        <div style={{ display: "flex", fontSize: l.body * 1.2, fontWeight: 800, color: GOLD }}>
          THE BALLBOY&apos;S CHANCES
        </div>
        <ChancesBar l={l} p={d.p} />
        <div style={line}>
          {`Most likely: ${outcomeText(o, d)}${top ? `, ${top.home}–${top.away}` : ""}`}
        </div>
      </div>
    );
  const called = o === outcomeOf(d.match);
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 24,
        padding: `${l.pad * 0.6}px ${l.pad}px`,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", fontSize: l.body * 1.1, fontWeight: 800, color: GOLD }}>
          THE BALLBOY SAID
        </div>
        <div style={line}>
          {`${outcomeText(o, d)} (${n(o === "home" ? d.p.p_home : o === "draw" ? d.p.p_draw : d.p.p_away)}%)`}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          fontSize: l.body * 2,
          fontWeight: 800,
          padding: "6px 28px",
          borderRadius: 12,
          background: called ? GOLD : WHITE,
          color: NAVY,
        }}
      >
        {called ? "CALLED IT" : "MISSED IT"}
      </div>
    </div>
  );
}

function MatchCardImage({ d, l, files }: { d: MatchCard; l: L; files: Files }) {
  const m = d.match;
  const when =
    d.type === "preview"
      ? `${formatDay(m.kickoff)} · ${formatKickoffTime(m)}`
      : formatDay(m.kickoff);
  // Fixed parts: band, panel and footer. The halves take the rest.
  const panel = d.type === "preview" ? l.body * 7.6 + l.pad * 1.2 : l.body * 3.4 + l.pad * 1.2;
  const footer = l.body * 0.85 * 1.3 + l.pad * 0.9 + 6;
  const h = l.height - l.band - 6 - panel - footer;
  return (
    <div style={root}>
      <TopBand l={l} right={`NPFL${d.md ? ` · MATCHDAY ${d.md}` : ""}`} />
      <Split l={l} files={files} d={d} h={h} />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          height: panel,
          justifyContent: "center",
          background: NAVY,
        }}
      >
        <Panel l={l} d={d} />
      </div>
      <Footer l={l} text={when} />
    </div>
  );
}

function SummaryImage({ d, l }: { d: SummaryCard; l: L }) {
  const x = l.width > l.height;
  const rows = d.results;
  const cols = x && rows.length > 5 ? 2 : 1;
  return (
    <div style={root}>
      <TopBand l={l} right={`NPFL · MATCHDAY ${d.md}`} />
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 40,
          padding: `${l.pad * 0.7}px ${l.pad}px`,
          background: GOLD,
          color: NAVY,
        }}
      >
        <div
          style={{ display: "flex", fontSize: x ? 190 : 210, fontWeight: 800, lineHeight: 0.85 }}
        >
          {`${d.right} of ${d.total}`}
        </div>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: x ? 54 : 52,
            fontWeight: 800,
            lineHeight: 0.95,
          }}
        >
          <div style={{ display: "flex" }}>RESULTS</div>
          <div style={{ display: "flex" }}>CALLED</div>
        </div>
      </div>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          flex: 1,
          alignContent: "center",
          gap: 12,
          padding: `${l.pad * 0.5}px ${l.pad}px`,
        }}
      >
        {rows.map((r) => (
          <div
            key={`${r.home.id}-${r.away.id}`}
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: cols === 2 ? (l.width - l.pad * 2 - 12) / 2 : l.width - l.pad * 2,
              background: SURFACE,
              borderRadius: 12,
              padding: "8px 18px",
              borderLeft: `8px solid ${r.called ? GOLD : WHITE}`,
            }}
          >
            <div
              style={{ display: "flex", fontSize: l.body * 1.15, fontWeight: 600, color: WHITE }}
            >
              {`${r.home.name}  ${r.hg}–${r.ag}  ${r.away.name}`}
            </div>
            <div
              style={{
                display: "flex",
                fontFamily: INTER,
                fontSize: l.body * 0.75,
                fontWeight: 500,
                color: r.called ? GOLD : WHITE,
              }}
            >
              {r.called ? "Called it" : "Missed it"}
            </div>
          </div>
        ))}
      </div>
      {d.topFan && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: `${l.pad * 0.4}px ${l.pad}px`,
            background: SURFACE,
            borderTop: `2px solid ${GOLD}`,
            color: WHITE,
          }}
        >
          <div style={{ display: "flex", fontSize: l.body * 1.2, fontWeight: 800, color: GOLD }}>
            TOP FAN
          </div>
          <div style={{ display: "flex", fontSize: l.body * 1.2, fontWeight: 600 }}>
            {`${d.topFan.name} · ${d.topFan.points} pts`}
          </div>
        </div>
      )}
      <Footer l={l} text="Think you can call the next matchday?" />
    </div>
  );
}

/** Matchday Honours: the top five of the matchday's fresh table and every Called It. */
function HonoursImage({ d, l }: { d: HonoursCard; l: L }) {
  const x = l.width > l.height;
  const MAX_NAMES = x ? 14 : 18;
  const names = d.calledIt
    .slice(0, MAX_NAMES)
    .map((c) => (c.count > 1 ? `${c.name} ×${c.count}` : c.name));
  const more = d.calledIt.length - names.length;
  const heading = (text: string) => (
    <div
      style={{
        display: "flex",
        fontSize: l.body * 1.2,
        fontWeight: 800,
        color: GOLD,
        marginBottom: 10,
      }}
    >
      {text}
    </div>
  );
  return (
    <div style={root}>
      <TopBand l={l} right={`NPFL · MATCHDAY ${d.md}`} />
      <div
        style={{
          display: "flex",
          padding: `${l.pad * 0.5}px ${l.pad}px`,
          background: GOLD,
          color: NAVY,
          fontSize: x ? 120 : 130,
          fontWeight: 800,
          lineHeight: 0.9,
        }}
      >
        MATCHDAY HONOURS
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: x ? "row" : "column",
          flex: 1,
          gap: l.pad * 0.8,
          padding: `${l.pad * 0.6}px ${l.pad}px`,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          {heading("TOP OF THE MATCHDAY")}
          {d.top.map((r) => (
            <div
              key={r.rank}
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                background: SURFACE,
                borderRadius: 12,
                padding: "8px 18px",
                marginBottom: 8,
                borderLeft: `8px solid ${r.rank === 1 ? GOLD : WHITE}`,
                fontSize: l.body * 1.2,
                fontWeight: 600,
              }}
            >
              <div style={{ display: "flex" }}>{`${r.rank}. ${r.name}`}</div>
              <div style={{ display: "flex", color: GOLD }}>{`${r.points} pts`}</div>
            </div>
          ))}
          {d.ballboy !== null && (
            <div
              style={{ display: "flex", fontFamily: INTER, fontSize: l.body * 0.75, marginTop: 4 }}
            >
              {`The Ballboy scored ${d.ballboy}.`}
            </div>
          )}
        </div>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          {heading("CALLED IT")}
          <div
            style={{
              display: "flex",
              fontFamily: INTER,
              fontSize: l.body * 0.75,
              marginBottom: 12,
            }}
          >
            Right about a result the Ballboy gave under 30%.
          </div>
          {names.length ? (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {names.map((n) => (
                <div
                  key={n}
                  style={{
                    display: "flex",
                    background: SURFACE,
                    border: `2px solid ${GOLD}`,
                    borderRadius: 999,
                    padding: "4px 16px",
                    fontSize: l.body * 1.05,
                    fontWeight: 600,
                  }}
                >
                  {n}
                </div>
              ))}
              {more > 0 && (
                <div style={{ display: "flex", padding: "4px 8px", fontSize: l.body * 1.05 }}>
                  {`and ${more} more`}
                </div>
              )}
            </div>
          ) : (
            <div style={{ display: "flex", fontFamily: INTER, fontSize: l.body * 0.85 }}>
              No long shots came in this time.
            </div>
          )}
        </div>
      </div>
      <Footer l={l} text="Every matchday starts at zero. Call the next one." />
    </div>
  );
}

const root = {
  width: "100%",
  height: "100%",
  display: "flex",
  flexDirection: "column",
  background: NAVY,
  color: WHITE,
  fontFamily: "Barlow Condensed",
} as const;

/**
 * The tinted logo files a card needs, read from public/cards/logos as data
 * URIs: no network fetch while drawing (next/og refuses local addresses).
 */
async function logoFiles(d: CardData): Promise<Files> {
  if (isMatchdayCard(d)) return {};
  const names = [d.home, d.away].flatMap((t) =>
    ["primary", "secondary", "white"].map((c) => `${t.slug}-${c}.png`),
  );
  const dir = join(process.cwd(), "public/cards/logos");
  const entries = await Promise.all(
    names.map(async (f) => {
      const data = await readFile(join(dir, f)).catch(() => null); // no logo: colours only
      return [f, data ? `data:image/png;base64,${data.toString("base64")}` : ""] as const;
    }),
  );
  // The colour crest for the foreground (clubs without a white logo): fetched
  // once here so a missing or slow image leaves a card without a crest, not an error.
  const crests = await Promise.all(
    [d.home, d.away].map(async (t) => {
      if (!t.crest_url) return [`${t.slug}-crest`, ""] as const;
      try {
        const r = await fetch(t.crest_url, { signal: AbortSignal.timeout(5000) });
        const type = r.headers.get("content-type") ?? "";
        if (!r.ok || !type.startsWith("image/")) return [`${t.slug}-crest`, ""] as const;
        const b64 = Buffer.from(await r.arrayBuffer()).toString("base64");
        return [`${t.slug}-crest`, `data:${type};base64,${b64}`] as const;
      } catch {
        return [`${t.slug}-crest`, ""] as const;
      }
    }),
  );
  return Object.fromEntries([...entries, ...crests].filter(([, v]) => v));
}

/** The PNG for a card. */
export async function cardImage(d: CardData, format: Format, init: ResponseInit = {}) {
  const l = layout(format);
  const files = await logoFiles(d);
  return new ImageResponse(
    d.type === "matchday-honours" ? (
      <HonoursImage d={d} l={l} />
    ) : d.type === "matchday-summary" ? (
      <SummaryImage d={d} l={l} />
    ) : (
      <MatchCardImage d={d} l={l} files={files} />
    ),
    { width: l.width, height: l.height, fonts: await cardFonts(), ...init },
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
