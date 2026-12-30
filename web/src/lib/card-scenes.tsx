import "server-only";

import type { ReactNode } from "react";

import {
  Ball,
  bandsFor,
  CallBand,
  Chances,
  ClubRow,
  type Crests,
  DEEP,
  type Frame,
  Header,
  INTER,
  Pill,
  Pitch,
  root,
  WHITE,
} from "@/lib/card-kit";
import type { Prediction, Team } from "@/lib/data";
import { AWAY, GOLD } from "@/lib/og";

/*
 * The scenes every outgoing image is built from, so they all look like one
 * set: a match (preview, result, Match of the Week, match link preview), a
 * tally (matchday summary, the Ballboy's week), and a podium (Matchday
 * Honours, a fan's matchday). Each lays itself out wide or tall.
 */

const FIXED = { header: 90, band: 96, bar: 92, gap: 28 };

/** A big title in white: "MATCH OF THE WEEK". Lines are given, never wrapped. */
function Title({ lines, size }: { lines: string[]; size: number }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        fontSize: size,
        fontWeight: 800,
        lineHeight: 0.88,
      }}
    >
      {lines.map((l) => (
        <div key={l} style={{ display: "flex" }}>
          {l}
        </div>
      ))}
    </div>
  );
}

/** The centre of the pitch with whatever sits on the spot: the ball, a score, a number. */
function Stage({ w, h, r, children }: { w: number; h: number; r: number; children?: ReactNode }) {
  // Clipped to its box so the lines never run through text beside it.
  return (
    <div
      style={{
        display: "flex",
        position: "relative",
        width: w,
        height: h,
        flexShrink: 0,
        overflow: "hidden",
      }}
    >
      <Pitch cx={w / 2} cy={h / 2} r={r} spot={!children} />
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: w,
          height: h,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Two scores either side of the halfway line, in the centre circle. */
function Score({ home, away, size }: { home: number; away: number; size: number }) {
  const num = (v: number) => (
    <div
      style={{
        display: "flex",
        width: size * 0.75,
        justifyContent: "center",
        fontSize: size,
        fontWeight: 800,
        lineHeight: 0.8,
      }}
    >
      {String(v)}
    </div>
  );
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.12 }}>
      {num(home)}
      <div
        style={{
          display: "flex",
          width: Math.max(4, size * 0.03),
          height: size * 0.8,
          background: GOLD,
        }}
      />
      {num(away)}
    </div>
  );
}

export type MatchSceneProps = {
  f: Frame;
  home: Team;
  away: Team;
  crests: Crests;
  p: Prediction;
  /** "NPFL · MATCHDAY 20" */
  label: string;
  /** "Sat 9 Jan · 4:00 PM WAT" */
  when: string;
  /** Final score; null before the result. */
  goals: [number, number] | null;
  /** Big headline for posters ("MATCH OF", "THE WEEK"). */
  title?: string[];
  /** "ONE TO WATCH" */
  tag?: string;
  /** Under the clubs: "Most likely: Sporting Lagos win, 2–0" or what the Ballboy said. */
  line: string;
  /** Result cards: did the Ballboy's likeliest result happen? */
  called?: boolean;
  ask?: string;
};

/**
 * A match. Before kick-off the ball waits on the centre spot; after the
 * result the score sits either side of the halfway line, and a stamp says
 * whether the Ballboy called it.
 */
export function MatchScene(props: MatchSceneProps) {
  const { f, home, away, crests, p, goals, title, tag, line, called } = props;
  const u = f.u;
  const bands = bandsFor(home, away);
  const played = goals !== null;
  const stamp =
    called === undefined ? null : (
      <Pill
        text={called ? "THE BALLBOY CALLED IT" : "THE BALLBOY MISSED IT"}
        size={34 * u}
        outline={!called}
      />
    );
  const info = (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 * u }}>
      {stamp}
      <div
        style={{ display: "flex", fontFamily: INTER, fontSize: 26 * u, color: WHITE, opacity: 0.9 }}
      >
        {line}
      </div>
    </div>
  );
  const vs = (
    <div style={{ display: "flex", fontSize: 44 * u, fontWeight: 800, color: GOLD, lineHeight: 1 }}>
      V
    </div>
  );
  const bottom = (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        gap: 14 * u,
        padding: `0 ${f.pad}px ${FIXED.gap * u}px`,
      }}
    >
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 26 * u,
          fontWeight: 600,
          color: WHITE,
        }}
      >
        <div style={{ display: "flex", opacity: 0.75 }}>
          {played ? "THE BALLBOY'S CHANCES BEFORE KICK-OFF" : "THE BALLBOY'S CHANCES"}
        </div>
        <div style={{ display: "flex", opacity: 0.75 }}>{props.when}</div>
      </div>
      <Chances p={p} height={FIXED.bar * u} u={u} />
    </div>
  );
  const centre = (size: number) =>
    played ? <Score home={goals[0]} away={goals[1]} size={size * 0.95} /> : null;

  if (f.wide) {
    const stageW = f.w * 0.42;
    const top = (FIXED.header + 10) * u;
    const stageH = f.h - top - (FIXED.band + FIXED.bar + 14 + 26 + FIXED.gap + 24) * u;
    const r = Math.min(stageH * 0.47, stageW * 0.45);
    const tile = (title ? 96 : 116) * u;
    const nameMax = f.w - stageW - f.pad - tile * 1.3;
    return (
      <div style={root}>
        <Header f={f} right={props.label} />
        <div style={{ display: "flex", height: stageH, marginTop: 10 * u }}>
          <div
            style={{
              display: "flex",
              flex: 1,
              flexDirection: "column",
              justifyContent: "center",
              gap: 18 * u,
              padding: `0 ${24 * u}px 0 ${f.pad}px`,
            }}
          >
            {title && <Title lines={title} size={92 * u} />}
            {tag && <Pill text={tag} size={30 * u} bg={AWAY} />}
            <ClubRow team={home} band={bands.home} crests={crests} size={tile} max={nameMax} />
            <div style={{ display: "flex", paddingLeft: tile * 0.36 }}>{vs}</div>
            <ClubRow team={away} band={bands.away} crests={crests} size={tile} max={nameMax} />
            <div style={{ display: "flex", marginTop: 10 * u }}>{info}</div>
          </div>
          <Stage w={stageW} h={stageH} r={r}>
            {played ? centre(r * 1.15) : <Ball size={r * 0.7} />}
          </Stage>
        </div>
        {bottom}
        <CallBand f={f} ask={props.ask} />
      </div>
    );
  }

  // Tall (Instagram): title, the pitch centre with the ball or score, then the clubs.
  const tile = 104 * u;
  const titleH = title ? (92 * 0.88 * title.length + 30) * u : 0;
  const clubsH = tile * 2 + 66 * u + 18 * u * 2 + (played ? 120 : 70) * u + (tag ? 56 * u : 0);
  const stageH =
    f.h -
    (FIXED.header + 10) * u -
    titleH -
    clubsH -
    (FIXED.band + FIXED.bar + 14 + 26 + FIXED.gap + 30) * u;
  const r = Math.min(stageH * 0.46, f.w * 0.3);
  return (
    <div style={root}>
      <Header f={f} right={props.label} />
      {title && (
        <div style={{ display: "flex", padding: `${30 * u}px ${f.pad}px 0` }}>
          <Title lines={title} size={92 * u} />
        </div>
      )}
      <div style={{ display: "flex", marginTop: 10 * u }}>
        <Stage w={f.w} h={stageH} r={r}>
          {played ? centre(r * 1.15) : <Ball size={r * 0.7} />}
        </Stage>
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: 18 * u,
          padding: `0 ${f.pad}px ${30 * u}px`,
        }}
      >
        {tag && <Pill text={tag} size={30 * u} bg={AWAY} />}
        <ClubRow
          team={home}
          band={bands.home}
          crests={crests}
          size={tile}
          max={f.w - f.pad * 2 - tile * 1.3}
        />
        <div style={{ display: "flex", paddingLeft: tile * 0.36 }}>{vs}</div>
        <ClubRow
          team={away}
          band={bands.away}
          crests={crests}
          size={tile}
          max={f.w - f.pad * 2 - tile * 1.3}
        />
        <div style={{ display: "flex", marginTop: 10 * u }}>{info}</div>
      </div>
      {bottom}
      <CallBand f={f} ask={props.ask} />
    </div>
  );
}

/* --------------------------------------------------------------- the tally */

export type TallyRow = {
  left: string;
  mid: string;
  right: string;
  mark: "called" | "missed" | "none";
};

/**
 * One big number in the centre circle ("6/10") and the list behind it: the
 * matchday's results (summary) or the top of the table (the Ballboy's week).
 */
export function TallyScene({
  f,
  label,
  big,
  caption,
  rows,
  extra,
  ask,
}: {
  f: Frame;
  label: string;
  /** "6/10" */
  big: string;
  /** Two short lines beside or under the number: ["THE BALLBOY CALLED", "6 OF 10 RESULTS"] */
  caption: string[];
  rows: TallyRow[];
  /** One line under the list: "Top fan: Van, 5 pts". */
  extra?: string;
  ask?: string;
}) {
  const u = f.u;
  const top = (FIXED.header + 10) * u;
  const avail = f.h - top - (FIXED.band + 24) * u;
  // A table (no called/missed marks) reads left to right with its heading on top.
  const table = rows.every((r) => r.mark === "none");
  const list = (width: number, height: number) => {
    const rowH = Math.min((table ? 96 : 70) * u, (height - 50 * u) / Math.max(rows.length, 1));
    const font = rowH * 0.5;
    if (table)
      return (
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            width,
            height,
            justifyContent: "center",
            gap: rowH * 0.14,
          }}
        >
          {extra && (
            <div
              style={{
                display: "flex",
                fontSize: 34 * u,
                fontWeight: 800,
                color: GOLD,
                marginBottom: 6 * u,
              }}
            >
              {extra}
            </div>
          )}
          {rows.map((r) => (
            <div
              key={r.left}
              style={{
                display: "flex",
                alignItems: "center",
                height: rowH * 0.88,
                padding: `0 ${24 * u}px`,
                borderRadius: 10 * u,
                background: DEEP,
                fontSize: font,
                fontWeight: 600,
              }}
            >
              <div style={{ display: "flex", flex: 1 }}>{r.left}</div>
              <div
                style={{ display: "flex", fontWeight: 800, color: GOLD }}
              >{`${r.mid} ${r.right}`}</div>
            </div>
          ))}
        </div>
      );
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width,
          justifyContent: "center",
          gap: rowH * 0.12,
        }}
      >
        {rows.map((r) => (
          <div
            key={`${r.left}${r.right}`}
            style={{
              display: "flex",
              alignItems: "center",
              height: rowH * 0.88,
              padding: `0 ${18 * u}px`,
              gap: 16 * u,
              borderRadius: 10 * u,
              background: DEEP,
              fontSize: font,
              fontWeight: 600,
            }}
          >
            <div
              style={{
                display: "flex",
                width: font * 0.55,
                height: font * 0.55,
                flexShrink: 0,
                borderRadius: font,
                ...(r.mark === "called"
                  ? { background: GOLD }
                  : r.mark === "missed"
                    ? { border: `${Math.max(2, 3 * u)}px solid ${WHITE}` }
                    : { background: AWAY }),
              }}
            />
            <div
              style={{ display: "flex", flex: 1, justifyContent: "flex-end", textAlign: "right" }}
            >
              {r.left}
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "center",
                minWidth: font * 2.2,
                fontWeight: 800,
                color: r.mark === "called" ? GOLD : WHITE,
              }}
            >
              {r.mid}
            </div>
            <div style={{ display: "flex", flex: 1 }}>{r.right}</div>
          </div>
        ))}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 10 * u,
          }}
        >
          <div style={{ display: "flex", fontSize: 30 * u, fontWeight: 800, color: GOLD }}>
            {extra ?? ""}
          </div>
          {rows.some((r) => r.mark !== "none") && (
            // The key to the dots: filled gold = called, white ring = missed.
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10 * u,
                fontFamily: INTER,
                fontSize: 20 * u,
              }}
            >
              <div
                style={{
                  display: "flex",
                  width: 14 * u,
                  height: 14 * u,
                  borderRadius: 99,
                  background: GOLD,
                }}
              />
              <div style={{ display: "flex", marginRight: 14 * u }}>Called it</div>
              <div
                style={{
                  display: "flex",
                  width: 14 * u,
                  height: 14 * u,
                  borderRadius: 99,
                  border: `${Math.max(2, 3 * u)}px solid ${WHITE}`,
                }}
              />
              <div style={{ display: "flex" }}>Missed it</div>
            </div>
          )}
        </div>
      </div>
    );
  };
  const number = (size: number) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div
        style={{ display: "flex", fontSize: size, fontWeight: 800, color: GOLD, lineHeight: 0.85 }}
      >
        {big}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          fontSize: size * 0.2,
          fontWeight: 800,
          lineHeight: 1,
          marginTop: size * 0.08,
        }}
      >
        {caption.map((c) => (
          <div key={c} style={{ display: "flex" }}>
            {c}
          </div>
        ))}
      </div>
    </div>
  );
  if (f.wide) {
    const stageW = f.w * 0.4;
    return (
      <div style={root}>
        <Header f={f} right={label} />
        <div style={{ display: "flex", height: avail, marginTop: 10 * u, alignItems: "center" }}>
          <Stage w={stageW} h={avail} r={Math.min(avail * 0.45, stageW * 0.46)}>
            {number(avail * 0.34)}
          </Stage>
          <div style={{ display: "flex", flex: 1, paddingRight: f.pad }}>
            {list(f.w - stageW - f.pad, avail - 30 * u)}
          </div>
        </div>
        <CallBand f={f} ask={ask} />
      </div>
    );
  }
  const stageH = avail * 0.42;
  return (
    <div style={root}>
      <Header f={f} right={label} />
      <div style={{ display: "flex", marginTop: 10 * u }}>
        <Stage w={f.w} h={stageH} r={stageH * 0.46}>
          {number(stageH * 0.36)}
        </Stage>
      </div>
      <div style={{ display: "flex", padding: `${12 * u}px ${f.pad}px` }}>
        {list(f.w - f.pad * 2, avail - stageH - 40 * u)}
      </div>
      <CallBand f={f} ask={ask} />
    </div>
  );
}

/* -------------------------------------------------------------- the podium */

/**
 * A winner in the centre circle (name and points) with the rest beside it:
 * Matchday Honours, and a fan's own matchday card. Holds up with one name.
 */
export function PodiumScene({
  f,
  label,
  title,
  name,
  points,
  sub,
  list,
  chips,
  chipsTitle,
  ask,
  note,
}: {
  f: Frame;
  label: string;
  title: string[];
  name: string;
  points: number;
  /** Under the winner: "TOP OF MATCHDAY 19". */
  sub: string;
  /** The rest: "2. Ada  4 pts". */
  list: { left: string; right: string }[];
  chips?: string[];
  chipsTitle?: string;
  ask?: string;
  note?: string;
}) {
  const u = f.u;
  const top = (FIXED.header + 10) * u;
  const avail = f.h - top - (FIXED.band + 24) * u;
  const winner = (size: number) => (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div
        style={{
          display: "flex",
          fontSize: size * 0.2,
          fontWeight: 800,
          color: WHITE,
          opacity: 0.8,
        }}
      >
        {sub}
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: size * 0.05 }}>
        <div
          style={{
            display: "flex",
            fontSize: size,
            fontWeight: 800,
            color: GOLD,
            lineHeight: 0.85,
          }}
        >
          {String(points)}
        </div>
        <div
          style={{
            display: "flex",
            fontSize: size * 0.24,
            fontWeight: 800,
            color: GOLD,
            paddingBottom: size * 0.06,
          }}
        >
          {points === 1 ? "PT" : "PTS"}
        </div>
      </div>
      <div
        style={{
          display: "flex",
          fontSize: Math.min(size * 0.34, (size * 2.6) / Math.max(name.length * 0.46, 1)),
          fontWeight: 800,
          lineHeight: 1,
          marginTop: size * 0.06,
        }}
      >
        {name.toUpperCase()}
      </div>
    </div>
  );
  const side = (width: number, withTitle: boolean) => (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        width,
        gap: 12 * u,
        justifyContent: "center",
      }}
    >
      {withTitle && (
        <div style={{ display: "flex", marginBottom: 14 * u }}>
          <Title lines={title} size={84 * u} />
        </div>
      )}
      {list.map((r) => (
        <div
          key={r.left}
          style={{
            display: "flex",
            justifyContent: "space-between",
            padding: `${8 * u}px ${18 * u}px`,
            borderRadius: 10 * u,
            background: DEEP,
            fontSize: 36 * u,
            fontWeight: 600,
          }}
        >
          <div style={{ display: "flex" }}>{r.left}</div>
          <div style={{ display: "flex", color: GOLD }}>{r.right}</div>
        </div>
      ))}
      {chips && chipsTitle && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 * u, marginTop: 8 * u }}>
          <div style={{ display: "flex", fontSize: 30 * u, fontWeight: 800, color: GOLD }}>
            {chipsTitle}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 * u }}>
            {chips.map((c) => (
              <div
                key={c}
                style={{
                  display: "flex",
                  padding: `${4 * u}px ${16 * u}px`,
                  borderRadius: 999,
                  border: `${2 * u}px solid ${GOLD}`,
                  fontSize: 30 * u,
                  fontWeight: 600,
                }}
              >
                {c}
              </div>
            ))}
          </div>
        </div>
      )}
      {note && (
        <div style={{ display: "flex", fontFamily: INTER, fontSize: 24 * u, opacity: 0.85 }}>
          {note}
        </div>
      )}
    </div>
  );
  if (f.wide) {
    const stageW = f.w * 0.44;
    return (
      <div style={root}>
        <Header f={f} right={label} />
        <div
          style={{
            display: "flex",
            height: avail,
            marginTop: 10 * u,
            alignItems: "center",
            gap: 20 * u,
          }}
        >
          <div style={{ display: "flex", paddingLeft: f.pad }}>
            {side(f.w - stageW - f.pad - 20 * u, true)}
          </div>
          <Stage w={stageW} h={avail} r={Math.min(avail * 0.46, stageW * 0.46)}>
            {winner(avail * 0.3)}
          </Stage>
        </div>
        <CallBand f={f} ask={ask} />
      </div>
    );
  }
  // Tall: the title, then the winner in the centre circle taking whatever
  // room the list leaves (so one name still fills the card), then the list.
  const titleH = 92 * 0.88 * title.length * u + 30 * u;
  const listH =
    list.length * 64 * u +
    (chips ? 100 * u + Math.ceil(chips.length / 3) * 56 * u : 0) +
    (note ? 40 * u : 0) +
    30 * u;
  const stageH = Math.min(avail - titleH - listH, avail * 0.72);
  return (
    <div style={root}>
      <Header f={f} right={label} />
      <div style={{ display: "flex", padding: `${30 * u}px ${f.pad}px 0` }}>
        <Title lines={title} size={92 * u} />
      </div>
      <div style={{ display: "flex", marginTop: 10 * u }}>
        <Stage w={f.w} h={stageH} r={stageH * 0.46}>
          {winner(stageH * 0.3)}
        </Stage>
      </div>
      <div style={{ display: "flex", padding: `${10 * u}px ${f.pad}px` }}>
        {side(f.w - f.pad * 2, false)}
      </div>
      <CallBand f={f} ask={ask} />
    </div>
  );
}

/* -------------------------------------------------------------- the poster */

/**
 * Words and the ball, nothing else: the site's own link preview and the
 * "before the season" Match of the Week.
 */
export function PosterScene({
  f,
  label,
  title,
  text,
}: {
  f: Frame;
  label: string;
  title: string[];
  text: string;
}) {
  const u = f.u;
  const r = (f.wide ? 300 : 330) * u;
  const words = (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 * u, padding: `0 ${f.pad}px` }}>
      <Title lines={title} size={128 * u} />
      <div
        style={{
          display: "flex",
          fontFamily: INTER,
          fontSize: 30 * u,
          lineHeight: 1.35,
          maxWidth: 640 * u,
        }}
      >
        {text}
      </div>
    </div>
  );
  const body = f.h - (FIXED.header + FIXED.band + 24) * u;
  return (
    <div style={root}>
      <Header f={f} right={label} />
      {f.wide ? (
        <div style={{ display: "flex", alignItems: "center", height: body }}>
          <div style={{ display: "flex", flex: 1 }}>{words}</div>
          <Stage w={f.w * 0.42} h={body} r={r}>
            <Ball size={r * 0.7} />
          </Stage>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", height: body, paddingTop: 30 * u }}>
          {words}
          <Stage w={f.w} h={body - 420 * u} r={r}>
            <Ball size={r * 0.7} />
          </Stage>
        </div>
      )}
      <CallBand f={f} />
    </div>
  );
}
