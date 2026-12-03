"use client";

import Link from "next/link";

import { usePicks } from "@/lib/picks-store";

/**
 * The home page's first word to a new visitor: what Call It is, the
 * Ballboy's live record as the number to measure against, and one button.
 * Hidden for anyone signed in.
 */
export function WelcomeBanner({
  record,
  href,
}: {
  record: { right: number; total: number };
  href: string;
}) {
  const { ready, viewer } = usePicks();
  if (!ready || viewer) return null;
  return (
    <section
      aria-labelledby="welcome"
      className="mb-6 rounded-2xl border border-primary bg-surface p-5"
    >
      <h2 id="welcome" className="font-heading text-4xl uppercase">
        Call It
      </h2>
      <p className="mt-2 max-w-prose">
        Pick every NPFL match and show what you know. Every result you call earns points, and the
        ones nobody saw coming earn the most. Free to play, two minutes a matchday.
      </p>
      {record.total >= 5 && (
        <p className="mt-3 text-sm">
          <span className="figure text-2xl text-ink">
            {record.right} of {record.total}
          </span>{" "}
          <span className="text-muted-foreground">
            The Ballboy&apos;s calls in the last {record.total} results. How many would you get?
          </span>
        </p>
      )}
      <Link
        href={href}
        className="mt-4 inline-flex h-12 items-center rounded-xl bg-primary px-6 font-bold text-primary-foreground hover:opacity-90"
      >
        Make your picks
      </Link>
      <p className="mt-2 text-xs text-muted-foreground">No account needed to start.</p>
      <p className="mt-3 text-sm">
        New to the NPFL?{" "}
        <Link href="/new-to-the-npfl" className="font-semibold text-ink hover:underline">
          Start with the five-minute guide
        </Link>
      </p>
    </section>
  );
}
