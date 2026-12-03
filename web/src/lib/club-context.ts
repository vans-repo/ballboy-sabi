import type { Match, TableRow, Team } from "@/lib/data";
import {
  form,
  hasResult,
  outcomeOf,
  record,
  resultFor,
  type Outcome,
  type Record as WDL,
  type Result,
} from "@/lib/football";
import { ordinal } from "@/lib/format";

/*
 * Plain-English context for fans who don't follow the NPFL yet: each club's
 * position, form and run, and one fact line per match. Everything here is
 * worked out from this season's results and table, never made up.
 */

export type Club = {
  position: number | null;
  /** "3rd", or null before the table has the club. */
  place: string | null;
  points: number | null;
  /** Places moved since the last matchday with results: +2 is up two. */
  moved: number;
  form: Result[];
  overall: WDL;
  home: WDL;
  away: WDL;
  /** "Unbeaten in 4", "No win in 3" and so on, or null for nothing notable. */
  run: string | null;
};

export type SeasonForm = {
  clubs: { [teamId: string]: Club };
  /** This season's results, oldest first. */
  played: Match[];
};

type Run = { kind: "won" | "unbeaten" | "lost" | "winless"; n: number };

/** The club's current streak, newest result backwards. Three or more counts. */
function runOf(results: Result[]): Run | null {
  const r = [...results].reverse();
  const count = (ok: (x: Result) => boolean) => {
    const i = r.findIndex((x) => !ok(x));
    return i === -1 ? r.length : i;
  };
  const won = count((x) => x === "W");
  const lost = count((x) => x === "L");
  const unbeaten = count((x) => x !== "L");
  const winless = count((x) => x !== "W");
  if (won >= 3) return { kind: "won", n: won };
  if (lost >= 3) return { kind: "lost", n: lost };
  if (unbeaten >= 3) return { kind: "unbeaten", n: unbeaten };
  if (winless >= 3) return { kind: "winless", n: winless };
  return null;
}

const RUN_SHORT = {
  won: (n: number) => `Won the last ${n}`,
  lost: (n: number) => `Lost the last ${n}`,
  unbeaten: (n: number) => `Unbeaten in ${n}`,
  winless: (n: number) => `No win in ${n}`,
};

const RUN_LINE = {
  won: (t: string, n: number) => `${t} have won their last ${n} matches.`,
  lost: (t: string, n: number) => `${t} have lost their last ${n} matches.`,
  unbeaten: (t: string, n: number) => `${t} are unbeaten in ${n} matches.`,
  winless: (t: string, n: number) => `${t} haven't won in ${n} matches.`,
};

/**
 * Position before the latest matchday with results, for the trend arrow.
 * shortcut: re-ranks by points, goal difference, goals scored only (no
 * head-to-head); fine for an arrow, upgrade if the arrow ever looks wrong.
 */
function previousPositions(played: Match[], table: TableRow[]): Map<string, number> {
  const last = Math.max(-1, ...played.map((m) => m.matchday ?? -1));
  const taken = new Map<string, { pts: number; gd: number; gf: number }>();
  for (const m of played.filter((x) => x.matchday === last)) {
    for (const id of [m.homeId, m.awayId]) {
      const res = resultFor(m, id)!;
      const [f, a] = id === m.homeId ? [m.homeGoals!, m.awayGoals!] : [m.awayGoals!, m.homeGoals!];
      const t = taken.get(id) ?? { pts: 0, gd: 0, gf: 0 };
      taken.set(id, {
        pts: t.pts + (res === "W" ? 3 : res === "D" ? 1 : 0),
        gd: t.gd + f - a,
        gf: t.gf + f,
      });
    }
  }
  const before = new Map<string, number>();
  const groups = new Map<string | null, TableRow[]>();
  for (const r of table) groups.set(r.group, [...(groups.get(r.group) ?? []), r]);
  for (const rows of groups.values()) {
    const prev = rows.map((r) => {
      const t = taken.get(r.teamId) ?? { pts: 0, gd: 0, gf: 0 };
      return { r, pts: r.points - t.pts, gd: r.goalDifference - t.gd, gf: r.goalsFor - t.gf };
    });
    prev.sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf || a.r.position - b.r.position);
    // Positions restart in each group, so rank inside it from its best place.
    const first = Math.min(...rows.map((r) => r.position));
    prev.forEach((p, i) => before.set(p.r.teamId, first + i));
  }
  return before;
}

/** Every club's context for one season. Pass that season's matches and table. */
export function seasonForm(season: Match[], table: TableRow[]): SeasonForm {
  const played = season
    .filter(hasResult)
    .sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
  const before = previousPositions(played, table);
  const ids = new Set([...season.flatMap((m) => [m.homeId, m.awayId])]);
  const clubs: SeasonForm["clubs"] = {};
  for (const id of ids) {
    const row = table.find((r) => r.teamId === id);
    const results = played.filter((m) => m.homeId === id || m.awayId === id);
    const run = runOf(results.map((m) => resultFor(m, id)!));
    const was = before.get(id);
    clubs[id] = {
      position: row?.position ?? null,
      place: row && row.played > 0 ? ordinal(row.position) : null,
      points: row?.points ?? null,
      moved: row && was !== undefined && row.played > 1 ? was - row.position : 0,
      form: form(played, id),
      overall: record(results, id),
      home: record(
        results.filter((m) => m.homeId === id),
        id,
      ),
      away: record(
        results.filter((m) => m.awayId === id),
        id,
      ),
      run: run ? RUN_SHORT[run.kind](run.n) : null,
    };
  }
  return { clubs, played };
}

/**
 * One sentence that makes a fixture make sense to a newcomer: the most
 * notable of the clubs' runs, home and away records, and this season's
 * earlier meeting. Null when nothing stands out yet (early season).
 */
export function factLine(match: Match, home: Team, away: Team, sf: SeasonForm): string | null {
  const h = sf.clubs[home.id];
  const a = sf.clubs[away.id];
  if (!h || !a) return null;
  const facts: { score: number; text: string }[] = [];

  for (const [team, id] of [
    [home, home.id],
    [away, away.id],
  ] as const) {
    const results = sf.played
      .filter((m) => m.homeId === id || m.awayId === id)
      .map((m) => resultFor(m, id)!);
    const run = runOf(results);
    if (run) facts.push({ score: run.n, text: RUN_LINE[run.kind](team.name, run.n) });
  }

  const hh = h.home;
  if (hh.played >= 3 && hh.won / hh.played >= 0.75)
    facts.push({
      score: hh.played * 0.8,
      text: `${home.name} have won ${hh.won} of ${hh.played} at home this season.`,
    });
  if (hh.played >= 3 && hh.won === 0)
    facts.push({
      score: hh.played,
      text: `${home.name} are still looking for a home win this season (${hh.played} played).`,
    });
  const aa = a.away;
  if (aa.played >= 3 && aa.won === 0)
    facts.push({
      score: aa.played * 0.7,
      text: `${away.name} haven't won away this season (${aa.played} played).`,
    });
  if (aa.played >= 3 && aa.lost === 0)
    facts.push({
      score: aa.played,
      text: `${away.name} are unbeaten away this season (${aa.played} played).`,
    });

  const earlier = sf.played.find(
    (m) =>
      m.id !== match.id &&
      ((m.homeId === home.id && m.awayId === away.id) ||
        (m.homeId === away.id && m.awayId === home.id)),
  );
  if (earlier) {
    const first = earlier.homeId === home.id ? home : away;
    const second = first === home ? away : home;
    facts.push({
      score: 2.5,
      text: `Earlier this season: ${first.name} ${earlier.homeGoals}–${earlier.awayGoals} ${second.name}.`,
    });
  }

  return facts.sort((x, y) => y.score - x.score)[0]?.text ?? null;
}

/** Share of results that were home wins, draws and away wins, as whole percentages. */
export function resultSplit(matches: Match[]): { [o in Outcome]: number } & { total: number } {
  const n = { home: 0, draw: 0, away: 0 };
  for (const m of matches) {
    const o = outcomeOf(m);
    if (o) n[o]++;
  }
  const total = n.home + n.draw + n.away;
  const p = (x: number) => (total ? Math.round((x / total) * 100) : 0);
  return { home: p(n.home), draw: p(n.draw), away: p(n.away), total };
}
