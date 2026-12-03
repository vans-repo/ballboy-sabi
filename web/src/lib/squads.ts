import "server-only";

import { createAdminClient } from "@/lib/supabase/admin";

/*
 * Squads: a name, a share code and members (see the squads migration). Fans
 * create, join and leave through database functions that check who they are;
 * these reads use the service role because the tables have no API access.
 * Anyone with a squad's code may see its page, like a link to a group chat.
 */

export type Squad = { id: string; code: string; name: string; members: string[] };

const CODE = /^[0-9a-f]{8}$/;

/** A squad and its member ids, by share code, or null. */
export async function getSquad(code: string): Promise<Squad | null> {
  if (!CODE.test(code)) return null;
  const db = createAdminClient();
  const { data: s } = await db.from("squads").select("id,code,name").eq("code", code).maybeSingle();
  if (!s) return null;
  const { data: m, error } = await db.from("squad_members").select("user_id").eq("squad_id", s.id);
  if (error) throw new Error(error.message);
  return { ...s, members: m.map((r) => r.user_id) };
}

/** The squads a fan is in, newest first. */
export async function mySquads(userId: string): Promise<{ code: string; name: string }[]> {
  const db = createAdminClient();
  const { data, error } = await db
    .from("squad_members")
    .select("joined_at, squads(code,name)")
    .eq("user_id", userId)
    .order("joined_at", { ascending: false });
  if (error) throw new Error(error.message);
  return data.flatMap((r) => (r.squads ? [r.squads] : []));
}
