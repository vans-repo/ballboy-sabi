"use server";

import { type PickInput, savePickAs } from "@/lib/picks";
import { createClient } from "@/lib/supabase/server";

/** Save the signed-in fan's pick. Returns an error message, or null when saved. */
export async function savePick(input: PickInput): Promise<string | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return "Log in to make picks.";
  return savePickAs(supabase, user.id, input);
}

/**
 * Save the picks a guest made before signing up. Picks the account already
 * has are left alone, and closed matches are skipped. Returns how many were
 * saved.
 */
export async function claimGuestPicks(list: PickInput[]): Promise<number> {
  if (!Array.isArray(list) || list.length > 100) return 0;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return 0;
  const picks = list.filter((p) => typeof p?.matchId === "string" && UUID.test(p.matchId));
  const { data: have } = await supabase
    .from("picks")
    .select("match_id")
    .eq("user_id", user.id)
    .in(
      "match_id",
      picks.map((p) => p.matchId),
    );
  const taken = new Set((have ?? []).map((r) => r.match_id));
  let saved = 0;
  for (const p of picks) {
    if (taken.has(p.matchId)) continue;
    const err = await savePickAs(supabase, user.id, {
      matchId: p.matchId,
      outcome: p.outcome,
      homeGoals: p.homeGoals ?? null,
      awayGoals: p.awayGoals ?? null,
    });
    if (!err) saved++;
  }
  return saved;
}

const UUID = /^[0-9a-f-]{36}$/;
