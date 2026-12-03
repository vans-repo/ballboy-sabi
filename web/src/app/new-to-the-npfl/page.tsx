import type { Metadata } from "next";
import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";

import { Trend } from "@/components/club-snapshot";
import { FormDots } from "@/components/form-dots";
import { Card, PageTitle, Section } from "@/components/section";
import { TeamBadge } from "@/components/team-badge";
import { DERBIES } from "@/config/rivalries";
import { FREE_SHORT, TABLE_ZONES } from "@/config/site";
import { CACHE_TAGS } from "@/lib/cache-tags";
import { resultSplit, seasonForm } from "@/lib/club-context";
import { getLeagueTable } from "@/lib/data";
import { getContext } from "@/lib/data/context";
import { currentMatchday } from "@/lib/football";
import { renderTime } from "@/lib/time";

export const metadata: Metadata = {
  title: "New to the NPFL? A beginner's guide",
  description:
    "The Nigeria Premier Football League in five minutes: how the season works, why home advantage matters, the big rivalries, every club this season and how to make your first picks.",
  alternates: { canonical: "/new-to-the-npfl" },
};

/**
 * A starting point for curious fans who don't follow the NPFL yet. Every
 * number on the page comes from the site's own results and table.
 */
export default async function NewToNpflPage() {
  "use cache";
  cacheLife("hours");
  cacheTag(CACHE_TAGS.matches);
  const ctx = await getContext();
  const table = await getLeagueTable(ctx.current.id);
  const season = ctx.matches.filter((m) => m.seasonId === ctx.current.id);
  const sf = seasonForm(season, table);
  const md = currentMatchday(season, renderTime());

  const clubIds = Object.keys(sf.clubs);
  const perClub = Math.max(
    0,
    ...clubIds.map((id) => season.filter((m) => m.homeId === id || m.awayId === id).length),
  );
  const days = Math.max(0, ...season.map((m) => m.matchday ?? 0));
  const thisSeason = resultSplit(sf.played);
  const allTime = resultSplit(ctx.matches);
  const clubs = clubIds
    .map((id) => ({ team: ctx.teams.get(id)!, club: sf.clubs[id] }))
    .sort((a, b) => (a.club.position ?? 99) - (b.club.position ?? 99));
  const inSeason = new Set(clubs.map((c) => c.team.slug));
  // Named derbies between clubs in this season, once each.
  const derbies = DERBIES.filter((d) => d.name !== "Rivalry")
    .map((d) => ({
      name: d.name,
      clubs: d.clubs.filter((s) => inSeason.has(s)).map((s) => ctx.bySlug.get(s)!.name),
    }))
    .filter((d, i, all) => d.clubs.length >= 2 && all.findIndex((x) => x.name === d.name) === i);

  return (
    <div className="max-w-prose">
      <PageTitle sub="Everything you need to start calling NPFL matches, in five minutes.">
        New to the NPFL?
      </PageTitle>

      <Section title="The league in a minute">
        <div className="grid gap-3">
          <p>
            The Nigeria Premier Football League (NPFL) is the top division of club football in
            Nigeria.
            {clubs.length > 0 && perClub > 0 && (
              <>
                {" "}
                In {ctx.current.label}, {clubs.length} clubs play {perClub} league matches each,
                home and away, over {days} matchdays.
              </>
            )}
          </p>
          <p>
            A win is worth 3 points and a draw 1. The club with the most points at the end is
            champion. The top {TABLE_ZONES.championsLeague} go to the CAF Champions League, the club
            in {ordinalWord(TABLE_ZONES.confederationCup)} place to the CAF Confederation Cup, and
            the bottom {TABLE_ZONES.relegation} are relegated to the division below.
          </p>
        </div>
      </Section>

      <Section title="Home advantage is real">
        <Card className="grid gap-2">
          {allTime.total > 0 && (
            <p>
              Since 2021/22, home sides have won{" "}
              <span className="figure text-xl text-ink">{allTime.home}%</span> of NPFL matches,{" "}
              <span className="figure">{allTime.draw}%</span> were draws and away sides won just{" "}
              <span className="figure">{allTime.away}%</span>.
            </p>
          )}
          {thisSeason.total >= 10 && (
            <p className="text-sm text-muted-foreground">
              This season so far: home {thisSeason.home}%, draw {thisSeason.draw}%, away{" "}
              {thisSeason.away}%.
            </p>
          )}
          <p className="text-sm">
            So an away win is a big result, and calling one right usually earns more points.
          </p>
        </Card>
      </Section>

      {derbies.length > 0 && (
        <Section title="Rivalries to know">
          <ul className="grid gap-2">
            {derbies.map((d) => (
              <li key={d.name} className="rounded-xl bg-surface p-3 text-sm">
                <span className="font-medium">{d.name}:</span> {d.clubs.join(", ")}
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="How to read a match">
        <Card className="grid gap-3 text-sm">
          <p>
            <span className="font-medium">Place and arrow.</span> 3rd ▲ means the club is third in
            the table and has climbed since the last matchday.
          </p>
          <p className="flex flex-wrap items-center gap-2">
            <span className="font-medium">Form.</span> <FormDots results="WDLWW" small /> is the
            last five results, newest on the right: W won, D drew, L lost.
          </p>
          <p>
            <span className="font-medium">Tap a club</span> on any match for its snapshot: points,
            home and away record, and current run.
          </p>
          <p>
            <span className="font-medium">The percentages</span> are the Ballboy&apos;s chances of a
            home win, a draw and an away win. The less likely a result, the more points you earn for
            calling it: from 1 to 10, plus 3 for the exact score.
          </p>
        </Card>
      </Section>

      {clubs.length > 0 && (
        <Section title={`The clubs, ${ctx.current.label}`}>
          <ul className="grid gap-2">
            {clubs.map(({ team, club }) => (
              <li key={team.id}>
                <Link
                  href={`/team/${team.slug}`}
                  className="flex items-center gap-3 rounded-xl bg-surface p-3 hover:bg-muted"
                >
                  <TeamBadge team={team} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{team.name}</span>
                    <span className="block text-xs text-muted-foreground">
                      {[team.city, club.place && `${club.place}, ${club.points} pts`, club.run]
                        .filter(Boolean)
                        .join(" · ")}{" "}
                      <Trend moved={club.moved} />
                    </span>
                  </span>
                  {club.form.length > 0 && <FormDots results={club.form} small />}
                </Link>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Section title="Make your first picks">
        <div className="grid gap-3">
          <p>
            Pick Home, Draw or Away for each match. No account needed to start; sign up after to
            keep your points. {FREE_SHORT}.
          </p>
          <Link
            href={md !== null ? `/pick-all?md=${md}` : "/fixtures"}
            className="inline-flex h-12 items-center self-start rounded-xl bg-primary px-6 font-bold text-primary-foreground hover:opacity-90"
          >
            Make your picks
          </Link>
          <p className="text-sm text-muted-foreground">
            More on points and recognition in{" "}
            <Link href="/about" className="text-ink hover:underline">
              How It Works
            </Link>
            .
          </p>
        </div>
      </Section>
    </div>
  );
}

function ordinalWord(n: number) {
  return ["first", "second", "third", "fourth", "fifth"][n - 1] ?? `${n}th`;
}
