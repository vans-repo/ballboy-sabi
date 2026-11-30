import { cacheLife, cacheTag } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";

import { Countdown } from "@/components/countdown";
import { LeagueTable } from "@/components/league-table";
import { AdirePattern } from "@/components/adire";
import { MatchCard } from "@/components/match-card";
import { MotwCard } from "@/components/motw-card";
import { MyPicks } from "@/components/picks/my-picks";
import { MyPoints, PickProgress } from "@/components/picks/progress";
import { Empty, Section } from "@/components/section";
import { TeamBadge } from "@/components/team-badge";
import { SUBSTACK_URL } from "@/config/site";
import { CACHE_TAGS } from "@/lib/cache-tags";
import {
  getFrozenPredictions,
  getLatestPredictions,
  getLeaderboard,
  getLeagueTable,
  getNewsImages,
} from "@/lib/data";
import { getContext } from "@/lib/data/context";
import { NewsImageFrame } from "@/components/news-image";
import { getLeagueNews } from "@/lib/news";
import { categorise, categoryLabel, pickFor } from "@/lib/news-category";
import { getLatestPosts } from "@/lib/substack";
import { weekNumbers } from "@/lib/week-numbers";
import { renderTime } from "@/lib/time";
import { bigMatchTags } from "@/lib/big-match";
import { currentMatchday, hasResult, isUpcoming, likeliest } from "@/lib/football";
import type { Match, Prediction, Team } from "@/lib/data";
import { formatDay, formatShortDate, formatTime, pct } from "@/lib/format";
import { currentMotw } from "@/lib/motw";

export default function HomePage() {
  return (
    <>
      <HomeContent />
      <Suspense>
        <MyPicks />
      </Suspense>
    </>
  );
}

async function HomeContent() {
  "use cache";
  cacheLife("minutes");
  cacheTag(CACHE_TAGS.matches, CACHE_TAGS.predictions, CACHE_TAGS.settings);
  const now = renderTime();

  const ctx = await getContext();
  const [motw, latest, frozen, table, posts, news, week, newsImages] = await Promise.all([
    currentMotw(now),
    getLatestPredictions(),
    getFrozenPredictions(),
    getLeagueTable(ctx.current.id),
    getLatestPosts(3),
    getLeagueNews(),
    weekNumbers(),
    getNewsImages(),
  ]);
  // Each headline's category and a steady pick from that category's images.
  const imageFor = (h: { title: string; url: string }) => {
    const cat = categorise(h.title);
    const own = newsImages.filter((i) => i.category === cat);
    const pool = own.length ? own : newsImages.filter((i) => i.category === "general");
    return { cat, img: pickFor(h.url, pool) };
  };
  const season = ctx.matches.filter((m) => m.seasonId === ctx.current.id);
  const md = currentMatchday(season, now);
  const fixtures = season.filter((m) => m.matchday === md);
  const nextKickoff = fixtures
    .filter((m) => isUpcoming(m, now))
    .map((m) => m.kickoff)
    .sort()[0];
  const motwId = motw.kind === "match" ? motw.match.id : null;
  const upsets = fixtures
    .filter((m) => m.id !== motwId && isUpcoming(m, now) && latest[m.id]?.upset_alert)
    .sort((a, b) => Number(latest[b.id].p_away) - Number(latest[a.id].p_away))
    .slice(0, 2);
  // Top five and bottom three; a short table (eight or fewer) is shown whole, without repeats.
  const mini = table.length <= 8 ? table : [...table.slice(0, 5), ...table.slice(-3)];
  const open = fixtures.filter((m) => isUpcoming(m, now) && latest[m.id]).map((m) => m.id);

  // Beat the Ballboy: the latest matchday with scored picks.
  const pastDays = [
    ...new Set(
      season
        .filter((m) => m.matchday !== null && m.matchdayId && Date.parse(m.kickoff) < now)
        .map((m) => m.matchday!),
    ),
  ].sort((a, b) => b - a);
  let strip: {
    md: number;
    ids: string[];
    ballboy: number;
    average: number;
    top: { name: string; points: number } | null;
  } | null = null;
  for (const d of pastDays.slice(0, 3)) {
    const dayMatches = season.filter((m) => m.matchday === d);
    const rows = await getLeaderboard("matchday", dayMatches[0].matchdayId!);
    const fans = rows.filter((r) => !r.isBallboy);
    if (!fans.length) continue;
    strip = {
      md: d,
      ids: dayMatches.map((m) => m.id),
      ballboy: rows.find((r) => r.isBallboy)?.points ?? 0,
      average: fans.reduce((a, r) => a + r.points, 0) / fans.length,
      top: { name: fans[0].name, points: fans[0].points },
    };
    break;
  }

  return (
    <>
      <div className="mb-8 grid gap-4 lg:grid-cols-2">
        {md !== null && (
          <section
            aria-labelledby="matchday"
            className="relative flex flex-col justify-between gap-3 overflow-hidden rounded-2xl bg-primary p-5 text-primary-foreground"
          >
            <AdirePattern className="opacity-15" />
            <p className="relative text-sm font-semibold">NPFL {ctx.current.label}</p>
            <h1
              id="matchday"
              className="relative font-heading text-6xl leading-[0.88] font-extrabold uppercase md:text-7xl"
            >
              <span className="sr-only">NPFL predictions, </span>Matchday {md}
            </h1>
            <p className="relative text-sm font-semibold">
              {nextKickoff ? (
                <>
                  {fixtures.length} matches
                  <br />
                  First kick-off {formatDay(nextKickoff)}, {formatTime(nextKickoff)} WAT
                  <br />
                  <Countdown to={nextKickoff} prefix="Next picks lock in" />
                </>
              ) : (
                "Picks locked"
              )}
              <PickProgress matchIds={open} />
            </p>
            <Link
              href={`/pick-all?md=${md}`}
              className="relative inline-flex h-12 items-center self-start rounded-xl bg-primary-foreground px-6 font-bold text-primary hover:opacity-90"
            >
              Make your picks
            </Link>
          </section>
        )}
        <MotwCard w={motw} />
      </div>

      <div className="grid gap-x-8 md:grid-cols-[3fr_2fr]">
        <div>
          <Section
            title={md ? `Matchday ${md} fixtures` : "Fixtures"}
            more={{ href: "/fixtures", label: "All fixtures" }}
          >
            {fixtures.length ? (
              <ul className="grid gap-3">
                {fixtures.map((m) => {
                  const home = ctx.teams.get(m.homeId)!;
                  const away = ctx.teams.get(m.awayId)!;
                  // Full cards for the games worth a look; short rows for the rest.
                  const full =
                    m.id === motwId ||
                    !!latest[m.id]?.upset_alert ||
                    bigMatchTags(home, away, table).length > 0;
                  return full ? (
                    <li key={m.id}>
                      <MatchCard
                        seasonLabel={ctx.current.label}
                        match={m}
                        home={ctx.teams.get(m.homeId)!}
                        away={ctx.teams.get(m.awayId)!}
                        latest={latest[m.id]}
                        frozen={frozen[m.id]}
                        now={now}
                        pickable
                        table={table}
                      />
                    </li>
                  ) : (
                    <li key={m.id}>
                      <MatchRow m={m} home={home} away={away} p={latest[m.id]} now={now} />
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Empty>No matches this matchday yet.</Empty>
            )}
          </Section>
        </div>

        <div>
          <Section title={motwId ? "Other matches" : "Ones To Watch 🔥"}>
            {upsets.length ? (
              <ul className="grid gap-3">
                {upsets.map((m) => {
                  const home = ctx.teams.get(m.homeId)!;
                  const away = ctx.teams.get(m.awayId)!;
                  const p = latest[m.id];
                  return (
                    <li key={m.id}>
                      <Link
                        href={`/match/${m.id}`}
                        className="block rounded-xl border border-away/50 bg-surface p-4 hover:border-away"
                      >
                        <p className="flex items-center gap-2 font-medium">
                          <TeamBadge team={away} size="sm" />
                          {away.name} at {home.name}
                        </p>
                        <p className="mt-2">
                          <span className="figure text-3xl text-away">{pct(p.p_away)}</span>{" "}
                          <span className="text-sm text-muted-foreground">
                            chance of an away win
                          </span>
                        </p>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <Empty>{motwId ? "No others this matchday." : "None this matchday."}</Empty>
            )}
          </Section>

          <Section title="Beat the Ballboy">
            {strip ? (
              <Link
                href="/leaderboard?tab=matchday"
                className="block rounded-xl bg-surface p-4 hover:bg-muted"
              >
                <p className="mb-3 text-xs text-muted-foreground">Matchday {strip.md} points</p>
                <dl className="grid grid-cols-4 gap-2 text-center text-xs">
                  <div>
                    <dt className="text-muted-foreground">The Ballboy</dt>
                    <dd className="figure text-2xl text-ink">{strip.ballboy}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Average fan</dt>
                    <dd className="figure text-2xl">{strip.average.toFixed(1)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Top fan</dt>
                    <dd className="figure text-2xl">{strip.top?.points}</dd>
                    <dd className="truncate text-muted-foreground">{strip.top?.name}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">You</dt>
                    <dd>
                      <MyPoints matchIds={strip.ids} />
                    </dd>
                  </div>
                </dl>
              </Link>
            ) : (
              <Empty>
                Pick before kick-off and score more for the results the Ballboy thought unlikely.
                Scores appear here after the first matchday with fan picks.
              </Empty>
            )}
          </Section>

          {week && (
            <Section title={`Matchday ${week.md} in numbers`}>
              <dl className="grid grid-cols-2 gap-2">
                {week.ballboy && (
                  <Stat label="The Ballboy called">
                    <span className="figure text-3xl">
                      {week.ballboy.right}/{week.ballboy.total}
                    </span>
                  </Stat>
                )}
                <Stat label="Goals">
                  <span className="figure text-3xl">{week.goals}</span>{" "}
                  <span className="text-xs text-muted-foreground">
                    in {week.played} {week.played === 1 ? "match" : "matches"}
                  </span>
                </Stat>
                {week.biggestWin && (
                  <Stat label="Biggest win">
                    <Link href={`/match/${week.biggestWin.match.id}`} className="hover:underline">
                      {week.biggestWin.home.name}{" "}
                      <span className="figure">
                        {week.biggestWin.match.homeGoals}–{week.biggestWin.match.awayGoals}
                      </span>{" "}
                      {week.biggestWin.away.name}
                    </Link>
                  </Stat>
                )}
                {week.upset && (
                  <Stat label="Biggest upset">
                    <Link href={`/match/${week.upset.match.id}`} className="hover:underline">
                      {week.upset.home.name}{" "}
                      <span className="figure">
                        {week.upset.match.homeGoals}–{week.upset.match.awayGoals}
                      </span>{" "}
                      {week.upset.away.name}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      The Ballboy gave it {pct(week.upset.chance)}
                    </span>
                  </Stat>
                )}
                {week.unbeaten && (
                  <Stat label="Longest unbeaten run">
                    <Link href={`/team/${week.unbeaten.team.slug}`} className="hover:underline">
                      {week.unbeaten.team.name}
                    </Link>
                    <span className="block text-xs text-muted-foreground">
                      {week.unbeaten.games} league games
                    </span>
                  </Stat>
                )}
              </dl>
            </Section>
          )}

          {news.headlines.length > 0 && (
            <Section title="NPFL news this week">
              <ul className="grid gap-2">
                {news.headlines.slice(0, 6).map((h) => {
                  const { cat, img } = imageFor(h);
                  return (
                    <li key={h.url}>
                      <a
                        href={h.url}
                        target="_blank"
                        rel="noopener"
                        className="flex gap-3 rounded-xl bg-surface p-3 hover:bg-muted"
                      >
                        {img && (
                          <NewsImageFrame
                            src={img.url}
                            className="aspect-[3/2] w-24 shrink-0 self-start rounded-lg"
                          />
                        )}
                        <span className="min-w-0">
                          <span className="block text-xs font-semibold text-ink">
                            {categoryLabel(cat)}
                          </span>
                          <span className="block font-medium">{h.title}</span>
                          <span className="mt-1 block text-xs text-muted-foreground">
                            {h.source} · {formatShortDate(h.date)} <span aria-hidden="true">↗</span>
                          </span>
                        </span>
                      </a>
                    </li>
                  );
                })}
              </ul>
              <p className="mt-2 text-xs text-muted-foreground">
                Headlines from Nigerian news sites. Each links to the full story on their site.
              </p>
            </Section>
          )}

          <Section title="Table" more={{ href: "/table", label: "Full table" }}>
            {table.length ? (
              <LeagueTable
                rows={mini}
                teams={ctx.teams}
                size={table.length}
                compact
                caption={`${ctx.current.label} table, top five and bottom three`}
              />
            ) : (
              <Empty>The table fills in after the first result.</Empty>
            )}
          </Section>

          {posts.length > 0 && (
            <Section title="From the Substack" more={{ href: SUBSTACK_URL, label: "All articles" }}>
              <ul className="grid gap-2">
                {posts.map((p) => (
                  <li key={p.url}>
                    <a
                      href={p.url}
                      target="_blank"
                      rel="noopener"
                      className="block rounded-xl bg-surface p-4 hover:bg-muted"
                    >
                      <span className="block font-medium">{p.title}</span>
                      <span className="mt-1 block text-sm text-muted-foreground">{p.excerpt}</span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {formatShortDate(p.date)}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>
      </div>
    </>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-surface p-3">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="mt-1 text-sm font-medium">{children}</dd>
    </div>
  );
}

const OUTCOME_KEY = { home: "p_home", draw: "p_draw", away: "p_away" } as const;

/** A short fixture row on Home: teams, then the score or the kick-off and the Ballboy's call. */
function MatchRow({
  m,
  home,
  away,
  p,
  now,
}: {
  m: Match;
  home: Team;
  away: Team;
  p?: Prediction;
  now: number;
}) {
  const call = p && likeliest(p);
  return (
    <Link
      href={`/match/${m.id}`}
      className="flex min-h-11 items-center justify-between gap-3 rounded-xl bg-surface px-4 py-3 hover:bg-muted"
    >
      <span className="grid min-w-0 gap-1 text-sm">
        {[home, away].map((t) => (
          <span key={t.id} className="flex min-w-0 items-center gap-2">
            <TeamBadge team={t} size="sm" />
            <span className="truncate font-medium">{t.name}</span>
          </span>
        ))}
      </span>
      <span className="shrink-0 text-right text-xs text-muted-foreground">
        {hasResult(m) ? (
          <span className="figure text-2xl text-foreground">
            {m.homeGoals}–{m.awayGoals}
          </span>
        ) : (
          <>
            {formatDay(m.kickoff)}
            {m.timeConfirmed && `, ${formatTime(m.kickoff)}`}
            {isUpcoming(m, now) && call && (
              <span className="mt-1 block text-foreground">
                {call === "draw" ? "Draw" : (call === "home" ? home : away).name}{" "}
                <span className="figure text-base text-ink">{pct(p![OUTCOME_KEY[call]])}</span>
              </span>
            )}
          </>
        )}
      </span>
    </Link>
  );
}
