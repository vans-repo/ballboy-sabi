"use client";

import { useEffect } from "react";

import { type PicksState, readGuestPicks, setPicksState } from "@/lib/picks-store";

/** Hands the server's view of the fan and their picks to the pick buttons. Guests get the picks kept in this browser. */
export function PicksHydrator({ viewer, picks }: Omit<PicksState, "ready">) {
  useEffect(() => {
    setPicksState({ ready: true, viewer, picks: viewer ? picks : readGuestPicks() });
  }, [viewer, picks]);
  return null;
}
