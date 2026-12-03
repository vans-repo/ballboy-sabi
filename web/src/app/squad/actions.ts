"use server";

import { redirect } from "next/navigation";

import { createClient } from "@/lib/supabase/server";

export type SquadState = { error?: string } | undefined;

/** The database's own message for a refusal we raised, or a plain fallback. */
function problem(e: { code?: string; message: string }): string {
  if (e.code === "23514") return "Choose a squad name of 2 to 30 characters.";
  if (e.code === "P0001" || e.code === "42501") return e.message;
  return "That didn't work. Please try again.";
}

/** Start a squad, then go to its page to share the link. */
export async function createSquad(_: SquadState, form: FormData): Promise<SquadState> {
  const name = String(form.get("name") ?? "").trim();
  if (name.length < 2 || name.length > 30)
    return { error: "Choose a squad name of 2 to 30 characters." };
  const supabase = await createClient();
  const { data: code, error } = await supabase.rpc("create_squad", { p_name: name });
  if (error) return { error: problem(error) };
  redirect(`/squad/${code}`);
}

export async function joinSquad(code: string): Promise<void> {
  const supabase = await createClient();
  const { error } = await supabase.rpc("join_squad", { p_code: code });
  redirect(`/squad/${code}${error ? `?error=${encodeURIComponent(problem(error))}` : ""}`);
}

export async function leaveSquad(code: string): Promise<void> {
  const supabase = await createClient();
  await supabase.rpc("leave_squad", { p_code: code });
  redirect("/me");
}
