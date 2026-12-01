import { timingSafeEqual } from "node:crypto";

import { publicEnv } from "@/lib/env";
import {
  batchTitle,
  captionProblem,
  decide,
  getBatch,
  telegramWebhookSecret,
  type Batch,
} from "@/lib/publish/batches";
import {
  ownerChat,
  rememberMessage,
  sendBatchMessage,
  telegramOn,
  tg,
} from "@/lib/publish/telegram";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Telegram webhook: Approve / Edit / Reject presses and caption replies.
 *  - Telegram sends our secret in X-Telegram-Bot-Api-Secret-Token; anything
 *    without it is refused.
 *  - Only TELEGRAM_CHAT_ID is listened to. Everyone else is ignored (still
 *    answered 200, so Telegram doesn't keep retrying).
 */

type Update = {
  callback_query?: {
    id: string;
    data?: string;
    from: { id: number };
    message?: { message_id: number; chat: { id: number } };
  };
  message?: {
    message_id: number;
    chat: { id: number };
    text?: string;
    reply_to_message?: { message_id: number };
  };
};

const UUID = /^[0-9a-f-]{36}$/;
const ok = () => Response.json({ ok: true });

function authorised(req: Request): boolean {
  if (!telegramOn() || !process.env.APPROVAL_SECRET) return false;
  const given = Buffer.from(req.headers.get("x-telegram-bot-api-secret-token") ?? "");
  const want = Buffer.from(telegramWebhookSecret());
  return given.length === want.length && timingSafeEqual(given, want);
}

const say = (text: string, extra: object = {}) =>
  tg<{ message_id: number }>("sendMessage", { chat_id: ownerChat(), text, ...extra });

export async function POST(req: Request) {
  if (!authorised(req)) return new Response("Unauthorized", { status: 401 });
  const u = (await req.json().catch(() => ({}))) as Update;

  // --- Button presses --------------------------------------------------------
  const q = u.callback_query;
  if (q) {
    if (String(q.message?.chat.id) !== ownerChat() || String(q.from.id) !== ownerChat())
      return ok();
    const [action, id] = (q.data ?? "").split(":");
    const answer = (text: string) => tg("answerCallbackQuery", { callback_query_id: q.id, text });
    if (!UUID.test(id ?? "")) return ok();
    if (action === "approve" || action === "reject") {
      const r = await decide(id, action, "telegram");
      await answer(
        r.ok
          ? action === "approve"
            ? "Approved. Nothing is posted yet (posting comes in step 3)."
            : "Rejected."
          : r.reason === "expired"
            ? "This batch has expired."
            : "Already handled.",
      );
    } else if (action === "edit") {
      const b = await getBatch(id);
      if (!b || b.status !== "pending" || Date.parse(b.expires_at) < Date.now()) {
        await answer("Already handled.");
        return ok();
      }
      const site = new URL(`/admin/batches/${id}`, publicEnv.siteUrl).toString();
      const m = await say(
        `Reply to this message with the new caption, starting with "X:" or "IG:".\nOr edit both on the site: ${site}`,
        { reply_markup: { force_reply: true } },
      );
      await rememberMessage(b, m.message_id);
      await answer("Reply with the new caption.");
    } else {
      await answer("Already handled.");
    }
    return ok();
  }

  // --- Caption replies ---------------------------------------------------------
  const msg = u.message;
  if (!msg || String(msg.chat.id) !== ownerChat()) return ok();
  const replyTo = msg.reply_to_message?.message_id;
  if (!replyTo || !msg.text) return ok();
  const { data } = await createAdminClient()
    .from("publish_batches")
    .select()
    .contains("telegram_message_ids", [replyTo])
    .limit(1);
  const b: Batch | undefined = data?.[0];
  if (!b) return ok();
  if (b.status !== "pending" || Date.parse(b.expires_at) < Date.now()) {
    await say("Already handled: that batch can't be changed now.");
    return ok();
  }
  const m = /^\s*(x|ig|instagram)\s*:\s*([\s\S]+)$/i.exec(msg.text);
  if (!m) {
    await say('Start the reply with "X:" or "IG:" so I know which caption to change.');
    return ok();
  }
  const isX = m[1].toLowerCase() === "x";
  const next = {
    caption_x: isX ? m[2].trim() : b.caption_x,
    caption_ig: isX ? b.caption_ig : m[2].trim(),
  };
  const problem = captionProblem(next.caption_x, next.caption_ig);
  if (problem) {
    await say(`Not saved. ${problem}`);
    return ok();
  }
  const { data: saved } = await createAdminClient()
    .from("publish_batches")
    .update({ ...next, updated_at: new Date().toISOString() })
    .eq("id", b.id)
    .eq("status", "pending")
    .select()
    .single();
  if (!saved) return ok();
  // Show the batch again with the new caption and fresh buttons.
  await rememberMessage(
    saved,
    await sendBatchMessage(saved, `Updated: ${await batchTitle(saved)}`),
  );
  return ok();
}
