import Link from "next/link";

import { FormDots } from "@/components/form-dots";
import { TeamBadge } from "@/components/team-badge";
import type { Club } from "@/lib/club-context";
import type { Team } from "@/lib/data";
import type { Record as WDL } from "@/lib/football";

/** ▲ or ▼ for places moved since the last matchday; nothing if level. */
export function Trend({ moved }: { moved: number }) {
  if (!moved) return null;
  const up = moved > 0;
  const n = Math.abs(moved);
  return (
    <span className={up ? "text-success" : "text-danger"}>
      <span aria-hidden="true">{up ? "▲" : "▼"}</span>
      <span className="sr-only">
        {up ? "up" : "down"} {n} {n === 1 ? "place" : "places"} since the last matchday
      </span>
    </span>
  );
}

const wdl = (r: WDL) => (r.played ? `W${r.won} D${r.drawn} L${r.lost}` : "Not played yet");

/**
 * A club on a match card: badge, name, table place and trend. Tapping it
 * opens a snapshot (no JavaScript: the browser's popover) with the numbers a
 * newcomer needs, and a link to the full team page.
 */
export function ClubSnapshot({ id, team, club }: { id: string; team: Team; club: Club }) {
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        className="relative z-10 -my-1 flex min-h-11 min-w-0 items-center gap-2 rounded-lg text-left hover:underline"
      >
        <TeamBadge team={team} size="sm" />
        <span className="font-medium">{team.name}</span>
        {club.place && (
          <span className="figure shrink-0 text-xs text-muted-foreground">
            {club.place} <Trend moved={club.moved} />
          </span>
        )}
        <span className="sr-only">, open club snapshot</span>
      </button>
      <div
        id={id}
        popover="auto"
        className="m-auto w-[min(22rem,calc(100vw-2rem))] rounded-2xl bg-surface p-5 text-foreground shadow-xl backdrop:bg-black/60"
      >
        <div className="flex items-center gap-3">
          <TeamBadge team={team} />
          <div className="min-w-0">
            <p className="font-heading text-2xl leading-none uppercase">{team.name}</p>
            {team.city && <p className="text-sm text-muted-foreground">{team.city}</p>}
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Position</dt>
          <dd>
            {club.place ? (
              <>
                <span className="figure">{club.place}</span>, {club.points} points{" "}
                <Trend moved={club.moved} />
              </>
            ) : (
              "No games yet"
            )}
          </dd>
          <dt className="text-muted-foreground">Season</dt>
          <dd className="figure">{wdl(club.overall)}</dd>
          <dt className="text-muted-foreground">At home</dt>
          <dd className="figure">{wdl(club.home)}</dd>
          <dt className="text-muted-foreground">Away</dt>
          <dd className="figure">{wdl(club.away)}</dd>
          <dt className="text-muted-foreground">Last 5</dt>
          <dd>
            <FormDots results={club.form} />
          </dd>
        </dl>
        {club.run && <p className="mt-3 text-sm font-medium">{club.run}.</p>}
        <p className="mt-2 text-xs text-muted-foreground">
          W won, D drew, L lost. Newest result on the right.
        </p>
        <div className="mt-4 flex items-center justify-between gap-2">
          <Link
            href={`/team/${team.slug}`}
            className="inline-flex min-h-11 items-center text-sm font-semibold text-ink hover:underline"
          >
            All about {team.name} <span aria-hidden="true">→</span>
          </Link>
          <button
            type="button"
            popoverTarget={id}
            popoverTargetAction="hide"
            className="inline-flex min-h-11 items-center rounded-lg px-3 text-sm hover:bg-muted"
          >
            Close
          </button>
        </div>
      </div>
    </>
  );
}
