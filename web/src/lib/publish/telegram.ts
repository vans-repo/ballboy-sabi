import "server-only";

import { publicEnv } from "@/lib/env";
import { formatDay, formatTime } from "@/lib/format";
import type { Batch, CardRef } from "@/lib/publish/batches";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * Telegram approvals. Switched on when TELEGRAM_BOT_TOKEN and
 * TELEGRAM_CHAT_ID are set; otherwise every function here quietly does
 * nothing and approvals go by email only. See docs/telegram-setup.md.
 *
 * A batch is sent as its card photos, then one message with both captions
 * and Approve / Edit / Reject buttons. The webhook (api/telegram) handles
 * the buttons and caption replies, and only listens to TELEGRAM_CHAT_ID.
 */

export const telegramOn = () => !!(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID);

export const ownerChat = () => String(process.env.TELEGRAM_CHAT_ID ?? "");

type Message = { message_id: number };

/** One Telegram Bot API call. Throws with Telegram's own description on failure. */
export async function tg<T = unknown>(method: string, body: object): Promise<T> {
  const api = process.env.TELEGRAM_API_URL || "https://api.telegram.org";
  // The token is in the address; never log the address.
  const r = await fetch(`${api}/bot${process.env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const j = (await r.json().catch(() => ({}))) as {
    ok?: boolean;
    result?: T;
    description?: string;
  };
  if (!j.ok) throw new Error(`${method} failed: ${j.description ?? `HTTP ${r.status}`}`);
  return j.result as T;
}

const buttons = (id: string) => ({
  inline_keyboard: [
    [
      { text: "Approve", callback_data: `approve:${id}` },
      { text: "Edit", callback_data: `edit:${id}` },
      { text: "Reject", callback_data: `reject:${id}` },
    ],
  ],
});

/** The message with both captions and the three buttons. Returns its id. */
export async function sendBatchMessage(b: Batch, title: string): Promise<number> {
  const text = [
    `${title}`,
    `Nothing is posted until you approve. Expires ${formatDay(b.expires_at)}, ${formatTime(b.expires_at)} WAT.`,
    `X caption:\n${b.caption_x}`,
    `Instagram caption:\n${b.caption_ig}`,
    `To change a caption, tap Edit, or reply to this message starting with "X:" or "IG:".`,
  ].join("\n\n");
  const m = await tg<Message>("sendMessage", {
    chat_id: ownerChat(),
    text,
    reply_markup: buttons(b.id),
  });
  return m.message_id;
}

/** Photos (X size) in albums of up to 10, then the captions message. Returns the message ids to remember. */
export async function sendBatchToTelegram(b: Batch): Promise<number[]> {
  const { batchTitle, cardUrls } = await import("@/lib/publish/batches");
  const urls = await cardUrls(b.cards as CardRef[], "x");
  for (let i = 0; i < urls.length; i += 10) {
    const chunk = urls.slice(i, i + 10);
    if (chunk.length === 1) await tg("sendPhoto", { chat_id: ownerChat(), photo: chunk[0] });
    else
      await tg("sendMediaGroup", {
        chat_id: ownerChat(),
        media: chunk.map((u) => ({ type: "photo", media: u })),
      });
  }
  return [await sendBatchMessage(b, await batchTitle(b))];
}

/** After a decision anywhere, swap the batch's Telegram buttons for one that says what happened. */
export async function markHandledOnTelegram(b: Batch): Promise<void> {
  if (!telegramOn() || !b.telegram_message_ids.length) return;
  const label = `${b.status === "approved" ? "Approved" : "Rejected"} (${b.decided_via})`;
  await Promise.all(
    b.telegram_message_ids.map(
      (id) =>
        tg("editMessageReplyMarkup", {
          chat_id: ownerChat(),
          message_id: id,
          reply_markup: { inline_keyboard: [[{ text: label, callback_data: `done:${b.id}` }]] },
        }).catch(() => null), // a message deleted in Telegram is fine
    ),
  );
}

/** Remember another Telegram message as part of this batch (for replies and buttons). */
export async function rememberMessage(b: Batch, messageId: number): Promise<void> {
  await createAdminClient()
    .from("publish_batches")
    .update({ telegram_message_ids: [...b.telegram_message_ids, messageId] })
    .eq("id", b.id);
}

/** Point Telegram at this site's webhook, with the secret it must send back. */
export async function connectWebhook(secret: string): Promise<string> {
  const url = new URL("/api/telegram", publicEnv.siteUrl).toString();
  await tg("setWebhook", {
    url,
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
  });
  return url;
}
