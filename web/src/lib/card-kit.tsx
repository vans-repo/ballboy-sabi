import "server-only";

import { readFile } from "node:fs/promises";
import { join } from "node:path";

import type { ReactNode } from "react";

import { LOGO_PATH, LOGO_VIEWBOX } from "@/components/logo";
import { FREE_SHORT, SITE_NAME, X_HANDLE } from "@/config/site";
import type { Prediction, Team } from "@/lib/data";
import { publicEnv } from "@/lib/env";
import { AWAY, GOLD, NAVY, ogFonts } from "@/lib/og";
import { teamBands, type Band } from "@/lib/team-colours";

/*
 * The one look for every image the site sends out (match cards, Match of the
 * Week, link previews, the fan card). No photos of people: the picture is
 * drawn. Navy ground, pitch markings in huge faint lines, a flat ball on the
 * centre spot, clubs as their crest on a tile of their own colour, the key
 * number in gold, and the same gold "Can you call it?" band at the bottom.
 *
 * Sizes, and where each goes:
 *   1600×900  X (and Facebook) posts, 16:9
 *   1080×1350 Instagram feed, 4:5 (also fine for WhatsApp)
 *   1200×630  link previews: WhatsApp, X, Facebook, Telegram, 1.91:1
 */

export const WHITE = "#FFFFFF";
/** The deeper navy of the site's dark theme: panels on the navy ground. */
export const DEEP = "#0A1730";
export const INTER = "Inter";
export const BARLOW = "Barlow Condensed";
export const pct = (p: number | string) => Math.round(Number(p) * 100);

/** Barlow Condensed (headlines) and Inter (text), bundled so drawing needs no network. */
export async function kitFonts() {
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

/** Geometry of an image: wide (X, link previews) or tall (Instagram), and a unit that scales type. */
export type Frame = { w: number; h: number; wide: boolean; u: number; pad: number };
export function frame(w: number, h: number): Frame {
  const wide = w / h > 1.3;
  // 1 unit = 1px on the 1600×900 X card and on the 1080-wide Instagram card.
  const u = wide ? h / 900 : w / 1080;
  return { w, h, wide, u, pad: Math.round(64 * u) };
}

export const root = {
  width: "100%",
  height: "100%",
  display: "flex",
  flexDirection: "column",
  position: "relative",
  overflow: "hidden",
  background: NAVY,
  color: WHITE,
  fontFamily: BARLOW,
} as const;

/* ------------------------------------------------------------- the picture */

/**
 * A full pitch's markings (105 × 68 m) drawn with the centre circle at
 * (cx, cy) and a radius of r pixels. Most of it falls off the image: what's
 * left is the big cropped circle and lines that give every card its shape.
 */
export function Pitch({
  cx,
  cy,
  r,
  colour = WHITE,
  opacity = 0.14,
  rotate = 0,
  spot = true,
}: {
  cx: number;
  cy: number;
  r: number;
  colour?: string;
  opacity?: number;
  rotate?: number;
  /** The centre spot; off when a number sits on it. */
  spot?: boolean;
}) {
  const k = r / 9.15; // pixels per metre
  const W = 105 * k;
  const H = 68 * k;
  const line = { fill: "none", stroke: colour, strokeOpacity: opacity, strokeWidth: 0.6 };
  return (
    <svg
      width={W}
      height={H}
      viewBox="0 0 105 68"
      style={{
        position: "absolute",
        left: cx - W / 2,
        top: cy - H / 2,
        // The renderer rejects an undefined transform: only set it when rotated.
        ...(rotate ? { transform: `rotate(${rotate}deg)` } : {}),
      }}
    >
      <rect x="0.3" y="0.3" width="104.4" height="67.4" {...line} />
      <line x1="52.5" y1="0" x2="52.5" y2="68" {...line} />
      <circle cx="52.5" cy="34" r="9.15" {...line} />
      {spot && <circle cx="52.5" cy="34" r="0.5" fill={colour} fillOpacity={opacity} />}
      <rect x="0" y="13.84" width="16.5" height="40.32" {...line} />
      <rect x="88.5" y="13.84" width="16.5" height="40.32" {...line} />
      <rect x="0" y="24.84" width="5.5" height="18.32" {...line} />
      <rect x="99.5" y="24.84" width="5.5" height="18.32" {...line} />
      <path d="M16.5 26.7 A9.15 9.15 0 0 1 16.5 41.3" {...line} />
      <path d="M88.5 26.7 A9.15 9.15 0 0 0 88.5 41.3" {...line} />
    </svg>
  );
}

/**
 * A flat white ball with navy panels and a long shadow, like the object on a
 * magazine cover. Drawn as the classic ball seen face on: a pentagon in the
 * middle, seams from its corners to five pentagons cut off by the edge.
 */
export function Ball({ size }: { size: number }) {
  const at = (deg: number, r: number, c = [50, 50]) => {
    const t = (deg * Math.PI) / 180;
    return [c[0] + r * Math.cos(t), c[1] + r * Math.sin(t)];
  };
  const poly = (c: number[], r: number, turn: number) =>
    [0, 72, 144, 216, 288]
      .map((a) =>
        at(a + turn, r, c)
          .map((v) => v.toFixed(2))
          .join(","),
      )
      .join(" ");
  const corners = [-90, -18, 54, 126, 198];
  const seam = { stroke: NAVY, strokeWidth: 2.4, strokeLinecap: "round" as const };
  return (
    <div style={{ position: "relative", width: size, height: size, display: "flex" }}>
      {/* shadow first, so the ball sits on it */}
      <svg
        width={size * 1.9}
        height={size}
        viewBox="0 0 190 100"
        style={{ position: "absolute", left: size * 0.12, top: size * 0.38 }}
      >
        <ellipse cx="95" cy="50" rx="92" ry="34" fill={DEEP} fillOpacity="0.75" />
      </svg>
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        style={{ position: "absolute", left: 0, top: 0 }}
      >
        <defs>
          <clipPath id="ball">
            <circle cx="50" cy="50" r="48" />
          </clipPath>
        </defs>
        <circle cx="50" cy="50" r="48" fill={WHITE} />
        <g clipPath="url(#ball)">
          {corners.map((a) => {
            const [x1, y1] = at(a, 15);
            const [x2, y2] = at(a, 31);
            // Each outer pentagon points back at the middle one.
            return (
              <g key={a}>
                <line x1={x1} y1={y1} x2={x2} y2={y2} {...seam} />
                <polygon points={poly(at(a, 42), 12, a + 180)} fill={NAVY} />
              </g>
            );
          })}
          {/* the seams between neighbouring outer pentagons */}
          {corners.map((a) => {
            const [x1, y1] = at(a + 36, 30);
            const [x2, y2] = at(a + 36, 52);
            return <line key={`s${a}`} x1={x1} y1={y1} x2={x2} y2={y2} {...seam} />;
          })}
          {corners.map((a) => {
            const [x1, y1] = at(a + 36, 30);
            const p = at(a, 31);
            const q = at(a + 72, 31);
            return (
              <g key={`h${a}`}>
                <line x1={x1} y1={y1} x2={p[0]} y2={p[1]} {...seam} />
                <line x1={x1} y1={y1} x2={q[0]} y2={q[1]} {...seam} />
              </g>
            );
          })}
          <polygon points={poly([50, 50], 15, -90)} fill={NAVY} />
        </g>
        <circle
          cx="50"
          cy="50"
          r="48"
          fill="none"
          stroke={DEEP}
          strokeOpacity="0.3"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------ frame pieces */

export function TnbMark({ height, colour = GOLD }: { height: number; colour?: string }) {
  const [, , w, h] = LOGO_VIEWBOX.split(" ").map(Number);
  return (
    <svg width={(height * w) / h} height={height} viewBox={LOGO_VIEWBOX}>
      <path fill={colour} fillRule="evenodd" d={LOGO_PATH} />
    </svg>
  );
}

/** Top row: the TNB mark and site name on the left, a small label on the right. */
export function Header({ f, right }: { f: Frame; right?: string }) {
  const s = f.u;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: `${Math.round(48 * s)}px ${f.pad}px 0`,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 14 * s }}>
        <TnbMark height={42 * s} />
        <div style={{ display: "flex", fontSize: 40 * s, fontWeight: 800, color: GOLD }}>
          {SITE_NAME.toUpperCase()}
        </div>
      </div>
      {right && (
        <div
          style={{
            display: "flex",
            fontSize: 34 * s,
            fontWeight: 600,
            color: WHITE,
            opacity: 0.75,
          }}
        >
          {right}
        </div>
      )}
    </div>
  );
}

const siteHost = () => new URL(publicEnv.siteUrl).host;

/** The gold band every image ends on: the question, and where to answer it. */
export function CallBand({
  f,
  ask = "CAN YOU CALL IT?",
  note,
}: {
  f: Frame;
  ask?: string;
  note?: string;
}) {
  const s = f.u;
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 24 * s,
        marginTop: "auto",
        padding: `${Math.round(22 * s)}px ${f.pad}px`,
        background: GOLD,
        color: NAVY,
      }}
    >
      <div style={{ display: "flex", flex: 1, fontSize: 46 * s, fontWeight: 800, lineHeight: 1 }}>
        {ask}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "flex-end",
          flexShrink: 0,
          fontFamily: INTER,
          fontSize: 22 * s,
          fontWeight: 500,
          lineHeight: 1.3,
        }}
      >
        <div style={{ display: "flex" }}>{note ?? `${FREE_SHORT} at ${siteHost()}`}</div>
        <div style={{ display: "flex" }}>{X_HANDLE}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------- clubs */

export type Crests = Record<string, string>;

/**
 * Each club's crest as a data URI (no network fetch while drawing). A vector
 * crest in public/crests/<slug>.svg wins over the uploaded image, so sharp
 * crests can be dropped in as files. No crest_url (or "Hide all crests") → none.
 */
export async function loadCrests(teams: Team[]): Promise<Crests> {
  const dir = join(process.cwd(), "public/crests");
  const entries = await Promise.all(
    teams.map(async (t): Promise<[string, string]> => {
      if (!t.crest_url) return [t.slug, ""];
      const svg = await readFile(join(dir, `${t.slug}.svg`)).catch(() => null);
      if (svg) return [t.slug, `data:image/svg+xml;base64,${svg.toString("base64")}`];
      try {
        const r = await fetch(t.crest_url, { signal: AbortSignal.timeout(5000) });
        const type = r.headers.get("content-type") ?? "";
        if (!r.ok || !type.startsWith("image/")) return [t.slug, ""];
        return [
          t.slug,
          `data:${type};base64,${Buffer.from(await r.arrayBuffer()).toString("base64")}`,
        ];
      } catch {
        return [t.slug, ""]; // a slow or missing crest leaves a tile with the club's code
      }
    }),
  );
  return Object.fromEntries(entries.filter(([, v]) => v));
}

/** The club's tile: its crest on its own colour, or its code when there's no crest. */
export function Tile({
  team,
  band,
  size,
  crests,
}: {
  team: Team;
  band: Band;
  size: number;
  crests: Crests;
}) {
  const src = crests[team.slug];
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        width: size,
        height: size,
        flexShrink: 0,
        borderRadius: size * 0.18,
        background: band.bg,
      }}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          width={size * 0.74}
          height={size * 0.74}
          alt=""
          style={{ objectFit: "contain" }}
        />
      ) : (
        <div style={{ display: "flex", fontSize: size * 0.4, fontWeight: 800, color: band.fg }}>
          {team.code}
        </div>
      )}
    </div>
  );
}

/** Both clubs' bands, with the clash rule (away side switches to its second colour). */
export const bandsFor = (home: Team, away: Team) => teamBands(home, away);

/** Crest tile and full name in one row; the name shrinks for long club names. */
export function ClubRow({
  team,
  band,
  crests,
  size,
  max,
  right,
}: {
  team: Team;
  band: Band;
  crests: Crests;
  size: number;
  /** Width the name may take, to pick a font size that fits on one line. */
  max: number;
  right?: ReactNode;
}) {
  const name = team.name.toUpperCase();
  // Barlow Condensed 800 caps average about 0.46 em wide.
  const font = Math.min(size * 0.95, max / (name.length * 0.46));
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.22 }}>
      <Tile team={team} band={band} size={size} crests={crests} />
      <div style={{ display: "flex", flex: 1, fontSize: font, fontWeight: 800, lineHeight: 0.9 }}>
        {name}
      </div>
      {right}
    </div>
  );
}

/* ----------------------------------------------------------------- numbers */

/**
 * The Ballboy's chances as one bar: Home gold, Draw white, Away blue, the
 * same three colours everywhere. Navy text on all three passes 4.5:1.
 */
export function Chances({ p, height, u }: { p: Prediction; height: number; u: number }) {
  const parts = [
    { name: "HOME", v: pct(p.p_home), bg: GOLD },
    { name: "DRAW", v: pct(p.p_draw), bg: WHITE },
    { name: "AWAY", v: pct(p.p_away), bg: AWAY },
  ];
  return (
    <div style={{ display: "flex", height, borderRadius: 14 * u, overflow: "hidden" }}>
      {parts.map((x) => (
        <div
          key={x.name}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 8 * u,
            padding: `0 ${18 * u}px`,
            background: x.bg,
            color: NAVY,
            flexGrow: Math.max(x.v, 22),
            flexBasis: 0,
          }}
        >
          <div style={{ display: "flex", fontSize: height * 0.26, fontWeight: 800 }}>{x.name}</div>
          <div
            style={{ display: "flex", fontSize: height * 0.62, fontWeight: 800 }}
          >{`${x.v}%`}</div>
        </div>
      ))}
    </div>
  );
}

/** A small gold or blue label: "ONE TO WATCH", "CALLED IT". */
export function Pill({
  text,
  size,
  bg = GOLD,
  fg = NAVY,
  outline = false,
}: {
  text: string;
  size: number;
  bg?: string;
  fg?: string;
  outline?: boolean;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignSelf: "flex-start",
        padding: `${size * 0.18}px ${size * 0.5}px`,
        borderRadius: size * 0.25,
        fontSize: size,
        fontWeight: 800,
        lineHeight: 1,
        ...(outline
          ? { border: `${Math.max(3, size * 0.07)}px solid ${WHITE}`, color: WHITE }
          : { background: bg, color: fg }),
      }}
    >
      {text}
    </div>
  );
}
