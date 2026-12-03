"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { claimGuestPicks } from "@/app/picks/actions";
import { clearGuestPicks, readGuestPicks, usePicks } from "@/lib/picks-store";
import { useSignedIn } from "@/lib/use-signed-in";

/**
 * Guests pick first and sign up after. This sits in the layout:
 *  - for a guest with picks kept in the browser, a bar asking them to sign up;
 *  - once they're signed in, it saves those picks to the account (once),
 *    clears them from the browser and refreshes the page to show them.
 */
export function GuestPicks() {
  const path = usePathname();
  const router = useRouter();
  const signedIn = useSignedIn(path);
  const { picks } = usePicks(); // re-render when a guest picks
  const [count, setCount] = useState(0);
  const [saved, setSaved] = useState<number | null>(null);
  const claiming = useRef(false);

  useEffect(() => {
    const guest = readGuestPicks();
    // Reading browser storage after mount is the point here.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCount(Object.keys(guest).length);
    if (signedIn !== true || !Object.keys(guest).length || claiming.current) return;
    claiming.current = true;
    claimGuestPicks(
      Object.entries(guest).map(([matchId, p]) => ({
        matchId,
        outcome: p.outcome,
        homeGoals: p.homeGoals,
        awayGoals: p.awayGoals,
      })),
    )
      .then((n) => {
        clearGuestPicks();
        setCount(0);
        setSaved(n);
        router.refresh();
      })
      .finally(() => {
        claiming.current = false;
      });
  }, [signedIn, picks, path, router]);

  if (saved)
    return (
      <p role="status" className="mb-4 rounded-xl bg-surface p-3 text-sm">
        Your {saved} {saved === 1 ? "pick is" : "picks are"} saved to your account.
      </p>
    );
  if (signedIn !== false || !count || path === "/signup" || path === "/login") return null;
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary bg-surface p-3 text-sm">
      <p>
        {count} {count === 1 ? "pick" : "picks"} kept on this device. Sign up free to keep{" "}
        {count === 1 ? "it" : "them"} and score points.
      </p>
      <Link
        href={`/signup?next=${encodeURIComponent(path)}`}
        className="inline-flex h-11 items-center rounded-lg bg-primary px-4 font-medium text-primary-foreground"
      >
        Sign up
      </Link>
    </div>
  );
}
