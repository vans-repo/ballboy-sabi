import Link from "next/link";

import { ProbabilityBar } from "@/components/probability-bar";
import { ShareMenu } from "@/components/share-menu";
import { publicEnv } from "@/lib/env";
import { formatDay, formatKickoffTime } from "@/lib/format";
import { type Motw, motwPostText, xIntentUrl } from "@/lib/motw";
import { KIT_PATTERNS, kitTexture } from "@/config/kits";
import { teamBands } from "@/lib/team-colours";
import { cn } from "@/lib/utils";

/**
 * Fans: "Share…" (X, Facebook, WhatsApp, Instagram and more, with the
 * sign-off line). Admin: "Post on X with the Ballboy's read". Both: "Save
 * image" (the portrait poster).
 */
export function MotwShareButtons({
  w,
  className,
  withRead = false,
}: {
  w: Motw;
  className?: string;
  /** Admin only: the post hints at how the Ballboy reads the match. */
  withRead?: boolean;
}) {
  const link = `${publicEnv.siteUrl}/motw/${w.key}`;
  return (
    <div className={cn("flex flex-wrap items-start gap-2", className)}>
      {withRead ? (
        <a
          href={xIntentUrl(motwPostText(w, true), link)}
          target="_blank"
          rel="noopener"
          className="inline-flex h-11 items-center gap-2 rounded-lg bg-foreground px-4 text-sm font-bold text-background hover:opacity-90"
        >
          <XIcon /> Post on X with the Ballboy&apos;s read
        </a>
      ) : (
        <ShareMenu
          message={motwPostText(w)}
          path={`/motw/${w.key}`}
          image={`/motw/${w.key}/poster`}
          imageName={`ballboy-sabi-${w.key}.png`}
          buttonClassName="bg-primary font-bold text-primary-foreground hover:bg-primary-pressed"
        />
      )}
      <a
        href={`/motw/${w.key}/poster`}
        download={`ballboy-sabi-${w.key}.png`}
        className="inline-flex h-11 items-center gap-2 rounded-lg bg-muted px-4 text-sm font-semibold hover:bg-muted/70"
      >
        <DownloadIcon /> Save image
      </a>
    </div>
  );
}

/**
 * Two team-colour bands, each with its team's code, staggered like a
 * poster. Each code stays inside its own band in a colour that contrasts
 * with it (lib/team-colours), over a faint texture of the home kit's design
 * (config/kits). Clashing colours switch the away side to its second colour.
 */
export function TeamCodes({
  home,
  away,
  className,
}: {
  home: { code: string; slug?: string; primary_colour: string; secondary_colour: string };
  away: { code: string; slug?: string; primary_colour: string; secondary_colour: string };
  className?: string;
}) {
  const bands = teamBands(home, away);
  const side = (team: typeof home, band: typeof bands.home, align: "top" | "bottom") => (
    <div
      className={cn(
        "relative flex flex-1 overflow-hidden px-3",
        // Clear of the VS badge at the seam.
        align === "bottom"
          ? "items-end justify-end pr-8 pb-4"
          : "items-start justify-start pt-4 pl-8",
      )}
      style={{
        backgroundColor: band.bg,
        backgroundImage: kitTexture(team.slug ? KIT_PATTERNS[team.slug] : undefined, band.fg),
      }}
    >
      <span
        className="font-heading text-[5.5rem] leading-[0.82] font-extrabold tracking-tighter"
        style={{ color: band.fg }}
      >
        {team.code}
      </span>
    </div>
  );
  return (
    <div className={cn("relative flex h-44 overflow-hidden", className)} aria-hidden="true">
      {side(home, bands.home, "bottom")}
      {side(away, bands.away, "top")}
      <span className="absolute top-1/2 left-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-[#0A1730] font-heading text-sm font-bold text-white ring-2 ring-white">
        VS
      </span>
    </div>
  );
}

const LABEL = { upset: "One To Watch 🔥", closest: "Closest call" } as const;

/** The Match of the Week on Home: the match, or the week's fallback. */
export function MotwCard({ w }: { w: Motw }) {
  if (w.kind === "match") {
    return (
      <section aria-labelledby="motw" className="overflow-hidden rounded-2xl bg-surface">
        <Link href={`/match/${w.match.id}`} className="block">
          <div className="relative">
            <TeamCodes home={w.home} away={w.away} />
            <p className="absolute top-3 left-3 flex flex-wrap gap-1.5">
              <span className="rounded-md bg-background/90 px-2 py-1 text-xs font-semibold">
                Match of the Week
              </span>
              {w.label && (
                <span className="rounded-md bg-away px-2 py-1 text-xs font-semibold text-[#001F55]">
                  {LABEL[w.label]}
                </span>
              )}
            </p>
          </div>
          <div className="px-4 pt-4">
            <h2 id="motw" className="text-2xl uppercase">
              {w.home.name} v {w.away.name}
            </h2>
            <p className="text-sm text-muted-foreground">
              Matchday {w.md} · {formatDay(w.match.kickoff)} · {formatKickoffTime(w.match)}
            </p>
            <div className="mt-3">
              <ProbabilityBar p={w.p} />
            </div>
          </div>
        </Link>
        <MotwShareButtons w={w} className="p-4" />
      </section>
    );
  }
  return (
    <section aria-labelledby="motw" className="overflow-hidden rounded-2xl bg-surface">
      <div className="flex items-center gap-4 bg-primary p-5 text-primary-foreground">
        {w.kind === "recap" ? (
          <>
            <span className="figure text-7xl leading-none">
              {w.right}/{w.total}
            </span>
            <span className="font-heading text-xl leading-tight font-extrabold uppercase">
              Matchday {w.md}
              <br />
              results called right
            </span>
          </>
        ) : (
          <span className="font-heading text-3xl leading-tight font-extrabold uppercase">
            Beat the Ballboy
          </span>
        )}
      </div>
      <div className="p-4">
        <h2 id="motw" className="text-2xl uppercase">
          {w.kind === "recap" ? "The Ballboy's week" : "Free to play"}
        </h2>
        <p className="text-sm text-muted-foreground">
          {w.kind === "recap"
            ? `No matches this week. ${w.top.map((t) => `${t.team.name} ${t.points} pts`).join(", ")} at the top.`
            : "Pick Home, Draw or Away for every NPFL match and score more for the results the Ballboy thought unlikely."}
        </p>
        <MotwShareButtons w={w} className="mt-3" />
      </div>
    </section>
  );
}

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true" fill="currentColor">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="size-4"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12 3v12m0 0l-5-5m5 5l5-5M4 21h16" />
    </svg>
  );
}
