"use client";

import Link from "next/link";
import { useState } from "react";

import { Trend } from "@/components/club-snapshot";
import { FormDots } from "@/components/form-dots";
import { PickButtons, type PickTarget } from "@/components/picks/pick-buttons";
import { ShareMenu } from "@/components/share-menu";
import { Button } from "@/components/ui/button";
import type { Outcome, Result } from "@/lib/football";
import { type MyPick, usePicks } from "@/lib/picks-store";

type SheetTeam = {
  name: string;
  code: string;
  bg: string;
  fg: string;
  crest: string | null;
  /** Table place ("3rd"), places moved since the last matchday, last five. */
  place: string | null;
  moved: number;
  form: Result[];
};

export type SheetItem = PickTarget & {
  home: SheetTeam;
  away: SheetTeam;
  when: string;
  pcts: [number, number, number];
  /** One plain sentence about the fixture, or null. */
  fact: string | null;
};

type Split = { [o in Outcome]: number } & { total: number };

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * After the last match: what the fan backed, set against how NPFL results
 * have actually gone this season, and how many picks go against the
 * Ballboy's favourite (those earn the most). A small lesson each matchday.
 */
function Summary({
  items,
  picks,
  split,
}: {
  items: SheetItem[];
  picks: Record<string, MyPick>;
  split: Split;
}) {
  const mine = items.filter((m) => picks[m.matchId]);
  if (!mine.length) return null;
  const n = { home: 0, draw: 0, away: 0 };
  let against = 0;
  for (const m of mine) {
    const o = picks[m.matchId].outcome;
    n[o]++;
    const fav = (["home", "draw", "away"] as const)[m.pcts.indexOf(Math.max(...m.pcts))];
    if (o !== fav) against++;
  }
  return (
    <div className="mt-3 grid gap-2 border-t pt-3 text-sm">
      <p>
        You backed {plural(n.home, "home win", "home wins")}, {plural(n.draw, "draw", "draws")} and{" "}
        {plural(n.away, "away win", "away wins")}.
      </p>
      {split.total >= 10 && (
        <p className="text-muted-foreground">
          This season, home sides have won <span className="figure">{split.home}%</span> of NPFL
          matches, <span className="figure">{split.draw}%</span> were draws and away sides won{" "}
          <span className="figure">{split.away}%</span>.
        </p>
      )}
      <p className="text-muted-foreground">
        {against
          ? `${plural(against, "pick goes", "picks go")} against the Ballboy's favourite. Call those right and they earn the most points.`
          : "You've sided with the Ballboy's favourite every time. A surprise call earns more points."}
      </p>
    </div>
  );
}

function Badge({ t }: { t: SheetItem["home"] }) {
  if (t.crest)
    return (
      // eslint-disable-next-line @next/next/no-img-element -- small public crest image
      <img src={t.crest} alt="" aria-hidden="true" className="size-12 object-contain" />
    );
  return (
    <span
      aria-hidden="true"
      className="figure inline-flex size-12 items-center justify-center rounded-full text-sm"
      style={{ backgroundColor: t.bg, color: t.fg }}
    >
      {t.code}
    </span>
  );
}

/** Steps through the matchday's open matches one at a time. */
export function PickAllSheet({
  items,
  md,
  split,
}: {
  items: SheetItem[];
  md: number;
  split: Split;
}) {
  const { picks } = usePicks();
  const [i, setI] = useState(0);
  const done = items.filter((m) => picks[m.matchId]).length;

  if (items.length === 0)
    return (
      <p className="rounded-xl bg-surface p-4 text-sm text-muted-foreground">
        No matches are open for picks on this matchday.
      </p>
    );
  if (i >= items.length) {
    return (
      <div className="rounded-xl bg-surface p-4">
        <p className="font-medium">
          {done} of {items.length} picked.
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          You can change any pick until its match kicks off.
        </p>
        <Summary items={items} picks={picks} split={split} />
        {done > 0 && (
          <ShareMenu
            label="Challenge a friend"
            className="mt-3"
            message={`I've made my Matchday ${md} picks on Call It. Think you know the NPFL better? Make yours, it's free.`}
            path={`/pick-all?md=${md}`}
          />
        )}
        <div className="mt-4 flex gap-2">
          <Button variant="secondary" onClick={() => setI(0)}>
            Review picks
          </Button>
          <Button asChild>
            <Link href={`/fixtures?md=${md}`}>Done</Link>
          </Button>
        </div>
      </div>
    );
  }

  const m = items[i];
  return (
    <div className="rounded-xl bg-surface p-4">
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>
          Match {i + 1} of {items.length}
        </span>
        <span>
          {done}/{items.length} picked
        </span>
      </div>
      <div className="mt-1 h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div
          className="h-full bg-primary"
          style={{ width: `${((i + 1) / items.length) * 100}%` }}
        />
      </div>
      <p className="mt-4 text-center text-sm text-muted-foreground">{m.when}</p>
      <div className="mt-3 grid grid-cols-2 gap-4 text-center">
        {[m.home, m.away].map((t) => (
          <div key={t.code} className="flex flex-col items-center gap-2">
            <Badge t={t} />
            <span className="font-medium">{t.name}</span>
            {t.place && (
              <span className="figure text-xs text-muted-foreground">
                {t.place} in the table <Trend moved={t.moved} />
              </span>
            )}
            {t.form.length > 0 && <FormDots results={t.form} small />}
          </div>
        ))}
      </div>
      {m.fact && <p className="mt-3 text-center text-sm text-muted-foreground">{m.fact}</p>}
      <p className="mt-3 text-center text-sm">
        Ballboy: Home <span className="figure">{m.pcts[0]}%</span> · Draw{" "}
        <span className="figure">{m.pcts[1]}%</span> · Away{" "}
        <span className="figure">{m.pcts[2]}%</span>
      </p>
      <div className="mt-4">
        <PickButtons
          key={m.matchId}
          target={{ ...m, labels: { home: m.home.name, away: m.away.name } }}
          size="lg"
          onSaved={() => setTimeout(() => setI((x) => x + 1), 250)}
        />
      </div>
      <div className="mt-4 flex justify-between">
        <Button variant="ghost" onClick={() => setI((x) => Math.max(0, x - 1))} disabled={i === 0}>
          Back
        </Button>
        <Button variant="ghost" onClick={() => setI((x) => x + 1)}>
          {picks[m.matchId] ? "Next" : "Skip"}
        </Button>
      </div>
    </div>
  );
}
