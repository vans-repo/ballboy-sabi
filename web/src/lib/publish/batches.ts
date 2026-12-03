import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";

import { CAPTIONS, X_MAX } from "@/config/captions";
import { getFrozenPredictions, getLatestPredictions, getLeaderboard, type Match } from "@/lib/data";
import { getContext, type Context } from "@/lib/data/context";
import { publicEnv } from "@/lib/env";
import { hasResult, likeliest, outcomeOf } from "@/lib/football";
import { formatDay } from "@/lib/format";
import { cardData, cardVersion, type CardType, type Format } from "@/lib/match-cards";
import { bannedWord } from "@/lib/publish/banned";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Tables } from "@/lib/supabase/database.types";

/*
 * Publish batches (automation step 2). After every model run the site looks
 * for cards that haven't been sent for approval yet and groups them:
 *
 *   preview  the next matchday's preview cards, once its first kick-off is
 *            under 3 days away (the daily model run picks it up)
 *   results  result cards for matches played in the last 4 days
 *   summary  the matchday summary, once every match of the matchday is done
 *
 * Each batch gets its captions from config/captions.ts, is checked for
 * banned words and length, and goes to the owner for approval (lib/publish/
 * notify.ts). Approving only marks it approved: posting is step 3.
 */

export type Batch = Tables<"publish_batches">;
export type BatchKind = "preview" | "results" | "summary";
export type CardRef = { type: CardType; id: string };

const DAY = 86_400_000;
const PREVIEW_AHEAD = 3 * DAY;
const RECENT = 4 * DAY;
/** Matches that are finished without a score: they don't hold up the summary. */
const OFF = new Set(["postponed", "abandoned", "cancelled"]);

type Plan = {
  kind: BatchKind;
  matchdayId: string;
  cards: CardRef[];
  caption_x: string;
  caption_ig: string;
};

/** Fill a template's {placeholders}, then tidy the gaps an empty one leaves. */
export function fill(template: string, vars: Record<string, string | number>): string {
  return template
    .replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""))
    .replace(/ {2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Why a pair of captions can't go out, or null when they're fine. */
export function captionProblem(x: string, ig: string): string | null {
  for (const [name, text] of [
    ["X", x],
    ["Instagram", ig],
  ] as const) {
    const word = bannedWord(text);
    if (word) return `The ${name} caption uses a banned word: "${word}".`;
    if (!text.trim()) return `The ${name} caption is empty.`;
  }
  if (x.length > X_MAX) return `The X caption is ${x.length} characters; X allows ${X_MAX}.`;
  if (/https?:\/\/|www\.|\b[a-z0-9-]+\.(com|app|ng|net|org)\b/i.test(x))
    return "The X caption has a link; X posts go out without links.";
  return null;
}

const vs = (ctx: Context, m: Match) =>
  `${ctx.teams.get(m.homeId)!.name} v ${ctx.teams.get(m.awayId)!.name}`;
const score = (ctx: Context, m: Match) =>
  `${ctx.teams.get(m.homeId)!.name} ${m.homeGoals}–${m.awayGoals} ${ctx.teams.get(m.awayId)!.name}`;
const byKickoff = (a: Match, b: Match) => a.kickoff.localeCompare(b.kickoff);

/** The batches that are due now, from the site's data and the batches already made. */
export async function planBatches(now: number, used: Set<string>): Promise<Plan[]> {
  const ctx = await getContext();
  const [latest, frozen] = await Promise.all([getLatestPredictions(), getFrozenPredictions()]);
  const season = ctx.matches.filter((m) => m.seasonId === ctx.current.id && m.matchdayId);
  const days = new Map<string, Match[]>();
  for (const m of season) days.set(m.matchdayId!, [...(days.get(m.matchdayId!) ?? []), m]);
  const plans: Plan[] = [];
  const key = (c: CardRef) => `${c.type}:${c.id}`;

  for (const [mdId, ms] of days) {
    const md = ms[0].matchday ?? 0;

    // Preview: upcoming matches with a prediction, the first one under 3 days away.
    const upcoming = ms
      .filter((m) => m.status === "scheduled" && Date.parse(m.kickoff) > now && latest[m.id])
      .sort(byKickoff)
      .filter((m) => !used.has(key({ type: "preview", id: m.id })));
    if (upcoming.length && Date.parse(upcoming[0].kickoff) - now < PREVIEW_AHEAD) {
      const vars = {
        md,
        day: formatDay(upcoming[0].kickoff),
        count: upcoming.length,
        fixtures: upcoming.map((m) => vs(ctx, m)).join("\n"),
      };
      plans.push({
        kind: "preview",
        matchdayId: mdId,
        cards: upcoming.map((m) => ({ type: "preview", id: m.id })),
        caption_x: fill(CAPTIONS.preview.x, vars),
        caption_ig: fill(CAPTIONS.preview.ig, vars),
      });
    }

    // Results: played in the last 4 days, judged on the prediction frozen at kick-off.
    const scored = ms.filter((m) => hasResult(m) && frozen[m.id]).sort(byKickoff);
    const called = (list: Match[]) =>
      list.filter((m) => likeliest(frozen[m.id]) === outcomeOf(m)).length;
    const fresh = scored.filter(
      (m) => now - Date.parse(m.kickoff) < RECENT && !used.has(key({ type: "result", id: m.id })),
    );
    if (fresh.length) {
      const vars = {
        md,
        count: fresh.length,
        called: called(fresh),
        results: fresh.map((m) => score(ctx, m)).join("\n"),
      };
      plans.push({
        kind: "results",
        matchdayId: mdId,
        cards: fresh.map((m) => ({ type: "result", id: m.id })),
        caption_x: fill(CAPTIONS.results.x, vars),
        caption_ig: fill(CAPTIONS.results.ig, vars),
      });
    }

    // Summary: every match done (or off), at least one scored, the last one recent.
    const done = ms.every((m) => hasResult(m) || OFF.has(m.status));
    const last = Math.max(...scored.map((m) => Date.parse(m.kickoff)));
    if (
      done &&
      scored.length &&
      now - last < RECENT &&
      !used.has(key({ type: "matchday-summary", id: mdId }))
    ) {
      const fan = (await getLeaderboard("matchday", mdId)).find(
        (r) => !r.isBallboy && r.points > 0,
      );
      const vars = {
        md,
        called: called(scored),
        total: scored.length,
        topFan: fan ? `Top fan: ${fan.name} with ${fan.points} points.` : "",
      };
      plans.push({
        kind: "summary",
        matchdayId: mdId,
        // The honours card drops out by itself when no fan scored (cardUrls skips it).
        cards: [
          { type: "matchday-summary", id: mdId },
          { type: "matchday-honours", id: mdId },
        ],
        caption_x: fill(CAPTIONS.summary.x, vars),
        caption_ig: fill(CAPTIONS.summary.ig, vars),
      });
    }
  }
  return plans;
}

/**
 * Make the batches that are due and send each for approval. Called after
 * every model run (and from the admin page). Returns the new batch ids.
 */
export async function createBatches(modelRunId: string | null = null): Promise<string[]> {
  const db = createAdminClient();
  const now = Date.now();
  // Old unapproved batches expire first (nothing is ever posted from them).
  await db
    .from("publish_batches")
    .update({ status: "expired", updated_at: new Date(now).toISOString() })
    .eq("status", "pending")
    .lt("expires_at", new Date(now).toISOString());

  const { data: existing, error } = await db.from("publish_batches").select("cards");
  if (error) throw new Error(error.message);
  // A card goes into one batch only, whatever happened to it (a rejected card isn't re-sent).
  const used = new Set(
    existing.flatMap((b) => (b.cards as CardRef[]).map((c) => `${c.type}:${c.id}`)),
  );

  const { notifyBatch } = await import("@/lib/publish/notify");
  const ids: string[] = [];
  for (const p of await planBatches(now, used)) {
    const failure = captionProblem(p.caption_x, p.caption_ig);
    const { data: batch, error: e } = await db
      .from("publish_batches")
      .insert({
        kind: p.kind,
        matchday_id: p.matchdayId,
        model_run_id: modelRunId,
        cards: p.cards,
        caption_x: p.caption_x,
        caption_ig: p.caption_ig,
        status: failure ? "failed" : "pending",
        failure,
      })
      .select()
      .single();
    if (e) throw new Error(e.message);
    ids.push(batch.id);
    await notifyBatch(batch);
  }
  return ids;
}

/** Card image addresses for a batch, with ?v= so mail apps and Telegram fetch the latest. */
export async function cardUrls(cards: CardRef[], format: Format): Promise<string[]> {
  const urls = await Promise.all(
    cards.map(async (c) => {
      const d = await cardData(c.type, c.id);
      if (!d) return null; // e.g. a match that has since been postponed
      const u = new URL(`/api/cards/${c.type}/${c.id}`, publicEnv.siteUrl);
      u.searchParams.set("format", format);
      u.searchParams.set("v", cardVersion(d));
      return u.toString();
    }),
  );
  return urls.filter((u): u is string => !!u);
}

export async function getBatch(id: string): Promise<Batch | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data } = await createAdminClient()
    .from("publish_batches")
    .select()
    .eq("id", id)
    .maybeSingle();
  return data;
}

/** "Matchday 15 preview · 10 cards" */
export async function batchTitle(b: Batch): Promise<string> {
  const ctx = await getContext();
  const md = ctx.matches.find((m) => m.matchdayId === b.matchday_id)?.matchday;
  const n = (b.cards as CardRef[]).length;
  return `Matchday ${md ?? "?"} ${b.kind} · ${n} card${n === 1 ? "" : "s"}`;
}

/* ------------------------------------------------------- decisions */

export type Decision = "approve" | "reject";
export type Via = "email" | "telegram" | "admin";
export type DecideResult =
  | { ok: true; batch: Batch }
  | { ok: false; reason: "handled" | "expired" | "missing"; batch: Batch | null };

/**
 * Approve or reject a batch, once. Whichever channel gets here first wins:
 * the update only matches a pending batch that hasn't expired, so a second
 * press (or an old link) changes nothing. `captions` saves edits first.
 */
export async function decide(
  id: string,
  decision: Decision,
  via: Via,
  captions?: { caption_x: string; caption_ig: string },
): Promise<DecideResult> {
  const db = createAdminClient();
  const now = new Date().toISOString();
  const { data } = await db
    .from("publish_batches")
    .update({
      ...captions,
      status: decision === "approve" ? "approved" : "rejected",
      decided_via: via,
      decided_at: now,
      updated_at: now,
    })
    .eq("id", id)
    .eq("status", "pending")
    .gt("expires_at", now)
    .select()
    .maybeSingle();
  if (data) {
    const { markHandledOnTelegram } = await import("@/lib/publish/telegram");
    await markHandledOnTelegram(data);
    return { ok: true, batch: data };
  }
  const batch = await getBatch(id);
  if (!batch) return { ok: false, reason: "missing", batch: null };
  if (batch.status === "pending") {
    await db.from("publish_batches").update({ status: "expired", updated_at: now }).eq("id", id);
    return { ok: false, reason: "expired", batch: { ...batch, status: "expired" } };
  }
  return { ok: false, reason: batch.status === "expired" ? "expired" : "handled", batch };
}

/** Save edited captions on a pending batch. Returns an error message, or null. */
export async function saveCaptions(id: string, x: string, ig: string): Promise<string | null> {
  const problem = captionProblem(x, ig);
  if (problem) return problem;
  const now = new Date().toISOString();
  const { data } = await createAdminClient()
    .from("publish_batches")
    .update({ caption_x: x, caption_ig: ig, updated_at: now })
    .eq("id", id)
    .eq("status", "pending")
    .gt("expires_at", now)
    .select("id");
  return data?.length ? null : "This batch was already handled or has expired.";
}

/* ------------------------------------------------- signed email links */

function secret(): string {
  const s = process.env.APPROVAL_SECRET;
  if (!s) throw new Error("Missing environment variable APPROVAL_SECRET. See .env.example.");
  return s;
}

const expiry = (b: Batch) => Math.floor(Date.parse(b.expires_at) / 1000);
const sign = (id: string, decision: Decision, exp: number) =>
  createHmac("sha256", secret()).update(`batch:${id}:${decision}:${exp}`).digest("base64url");

/** The Approve or Reject link in the email: signed, and only good until the batch expires. */
export function decisionUrl(b: Batch, decision: Decision): string {
  const u = new URL(`/approve/${b.id}`, publicEnv.siteUrl);
  u.searchParams.set("a", decision);
  u.searchParams.set("e", String(expiry(b)));
  u.searchParams.set("t", sign(b.id, decision, expiry(b)));
  return u.toString();
}

/** True when the link was made by this site for this batch and decision, and hasn't run out. */
export function verifyDecision(id: string, decision: string, exp: string, token: string): boolean {
  if (decision !== "approve" && decision !== "reject") return false;
  const e = Number(exp);
  if (!Number.isInteger(e) || e * 1000 < Date.now()) return false;
  const want = Buffer.from(sign(id, decision, e));
  const got = Buffer.from(token);
  return want.length === got.length && timingSafeEqual(want, got);
}

/** The secret Telegram sends with every webhook call, so nobody else can call it. */
export function telegramWebhookSecret(): string {
  return createHmac("sha256", secret()).update("telegram-webhook").digest("base64url");
}
