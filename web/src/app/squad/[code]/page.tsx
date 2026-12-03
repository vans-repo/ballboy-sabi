import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { joinSquad, leaveSquad } from "@/app/squad/actions";
import { Card, PageTitle, Section } from "@/components/section";
import { ShareMenu } from "@/components/share-menu";
import { Button } from "@/components/ui/button";
import { levelFor } from "@/config/recognition";
import { FREE_SHORT } from "@/config/site";
import { getViewer } from "@/lib/auth/user";
import { getLeaderboard, getPlayerStats } from "@/lib/data";
import { getContext } from "@/lib/data/context";
import { getSquad } from "@/lib/squads";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Squad", robots: { index: false } };

type Params = { code: string };
type Search = { error?: string };

/** A squad's table: its members' season points, with The Ballboy as the benchmark. */
export default function SquadPage({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}) {
  return (
    <Suspense fallback={<PageTitle>Squad</PageTitle>}>
      <SquadTable params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function SquadTable({
  params,
  searchParams,
}: {
  params: Promise<Params>;
  searchParams: Promise<Search>;
}) {
  await connection();
  const [{ code }, { error }] = await Promise.all([params, searchParams]);
  const squad = await getSquad(code);
  if (!squad) notFound();
  const [viewer, ctx] = await Promise.all([getViewer(), getContext()]);
  const [season, stats] = await Promise.all([
    getLeaderboard("season", ctx.current.id),
    getPlayerStats(ctx.current.id),
  ]);
  const inSquad = new Set(squad.members);
  // Members who haven't scored yet aren't on the season leaderboard: they sit at the bottom on 0.
  const scored = season.filter((r) => inSquad.has(r.userId) || r.isBallboy);
  const missing = squad.members.filter((id) => !season.some((r) => r.userId === id)).length;
  const member = viewer ? inSquad.has(viewer.id) : false;
  let rank = 0;

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle sub={`Squad · ${ctx.current.label} season · ${squad.members.length} members`}>
        {squad.name}
      </PageTitle>

      {error && (
        <p role="alert" className="mb-4 rounded-xl bg-surface p-3 text-sm text-danger">
          {error}
        </p>
      )}

      {!member && (
        <Card className="mb-6 grid gap-3">
          <p>
            You&apos;ve been invited to {squad.name}. Pick every NPFL match and see who in the squad
            knows their football. {FREE_SHORT}.
          </p>
          {viewer ? (
            <form action={joinSquad.bind(null, squad.code)}>
              <Button type="submit">Join {squad.name}</Button>
            </form>
          ) : (
            <Button asChild className="justify-self-start">
              <Link href={`/signup?next=${encodeURIComponent(`/squad/${squad.code}`)}`}>
                Sign up to join
              </Link>
            </Button>
          )}
        </Card>
      )}

      <Section title="Squad table">
        <div className="overflow-hidden rounded-xl bg-surface">
          <table className="w-full text-sm">
            <caption className="sr-only">{squad.name}, season points</caption>
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b">
                <th scope="col" className="w-12 py-2 pl-3 text-left font-medium">
                  Rank
                </th>
                <th scope="col" className="py-2 text-left font-medium">
                  Name
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Pts
                </th>
              </tr>
            </thead>
            <tbody>
              {scored.map((r) => {
                if (!r.isBallboy) rank++;
                const s = stats[r.userId];
                return (
                  <tr
                    key={r.userId}
                    className={cn(
                      "border-b last:border-0",
                      r.isBallboy && "bg-primary/10",
                      viewer?.id === r.userId && "bg-away/15",
                    )}
                  >
                    <td className="figure py-2 pl-3 text-base">{r.isBallboy ? "" : rank}</td>
                    <td className="py-2">
                      <span className="font-medium">{r.name}</span>
                      {r.isBallboy ? (
                        <span className="ml-2 text-xs text-ink">Benchmark</span>
                      ) : (
                        s && (
                          <span className="block text-xs text-muted-foreground">
                            {levelFor(s.totalPoints).name}
                          </span>
                        )
                      )}
                    </td>
                    <td className="figure py-2 pr-3 text-right text-base">{r.points}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {missing > 0 && (
          <p className="mt-2 text-xs text-muted-foreground">
            {missing} {missing === 1 ? "member hasn't" : "members haven't"} scored yet this season.
          </p>
        )}
      </Section>

      {member && (
        <div className="flex flex-wrap items-center gap-3">
          <ShareMenu
            label="Invite to the squad"
            message={`Join my squad ${squad.name} on Call It: pick every NPFL match and see who knows their football.`}
            path={`/squad/${squad.code}`}
          />
          <form action={leaveSquad.bind(null, squad.code)}>
            <Button type="submit" variant="ghost">
              Leave squad
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
