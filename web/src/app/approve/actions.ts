"use server";

import { redirect } from "next/navigation";

import { decide, verifyDecision } from "@/lib/publish/batches";

/** The confirm button on /approve/[id]: checks the signed link again, then decides once. */
export async function decideFromEmail(form: FormData): Promise<void> {
  const [id, a, e, t] = ["id", "a", "e", "t"].map((k) => String(form.get(k) ?? ""));
  if (!verifyDecision(id, a, e, t)) redirect(`/approve/${id}`);
  await decide(id, a as "approve" | "reject", "email");
  redirect(`/approve/${id}?${new URLSearchParams({ a, e, t })}`);
}
