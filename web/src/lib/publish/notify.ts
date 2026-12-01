import "server-only";

import { publicEnv } from "@/lib/env";
import { sendEmail } from "@/lib/email/brevo";
import { formatDay, formatTime } from "@/lib/format";
import { batchTitle, cardUrls, decisionUrl, type Batch, type CardRef } from "@/lib/publish/batches";
import { sendBatchToTelegram, telegramOn } from "@/lib/publish/telegram";
import { createAdminClient } from "@/lib/supabase/admin";

/*
 * Sends a new batch to the owner: by email (APPROVAL_EMAIL, through Brevo)
 * and by Telegram when TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID are set.
 * A failed batch gets an email saying why, and no buttons.
 * Problems sending are saved on the batch; it still waits in /admin/batches.
 */

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** "Wed 2 Dec, 19:30 WAT" */
const whenWat = (iso: string) => `${formatDay(iso)}, ${formatTime(iso)} WAT`;

export async function notifyBatch(b: Batch): Promise<void> {
  const errors: string[] = [];
  const to = process.env.APPROVAL_EMAIL;
  if (!to) errors.push("Email not sent: APPROVAL_EMAIL is not set.");
  else {
    const err = await sendEmail({ to: { email: to }, ...(await approvalEmail(b)) });
    if (err) errors.push(`Email: ${err}`);
  }
  if (b.status === "pending" && telegramOn()) {
    try {
      const ids = await sendBatchToTelegram(b);
      await createAdminClient()
        .from("publish_batches")
        .update({ telegram_message_ids: ids })
        .eq("id", b.id);
    } catch (e) {
      errors.push(`Telegram: ${(e as Error).message}`);
    }
  }
  if (errors.length)
    await createAdminClient()
      .from("publish_batches")
      .update({ notify_errors: errors.join("\n") })
      .eq("id", b.id);
}

/** The approval email: the X-size cards, both captions, and Approve / Edit / Reject. */
export async function approvalEmail(b: Batch) {
  const title = await batchTitle(b);
  const edit = new URL(`/admin/batches/${b.id}`, publicEnv.siteUrl).toString();
  const cards = b.cards as CardRef[];
  const [x, ig] = await Promise.all([cardUrls(cards, "x"), cardUrls(cards, "ig")]);
  const failed = b.status === "failed";
  const subject = failed ? `Batch failed: ${title}` : `Approve? ${title}`;

  const button = (href: string, label: string, bg: string, fg: string) =>
    `<a href="${esc(href)}" style="display:inline-block;padding:12px 22px;margin:0 8px 8px 0;border-radius:8px;background:${bg};color:${fg};font-weight:700;text-decoration:none">${label}</a>`;
  const caption = (name: string, text: string) =>
    `<p style="margin:20px 0 6px;font-weight:700">${name}</p><div style="white-space:pre-wrap;padding:12px;border-radius:8px;background:#062664">${esc(text)}</div>`;

  const html = `<div style="background:#001F55;color:#FFFFFF;font-family:Inter,Arial,sans-serif;padding:24px;max-width:640px">
<h1 style="margin:0 0 4px;color:#FED700;font-size:24px">${esc(subject)}</h1>
${
  failed
    ? `<p>This batch was not sent for approval: ${esc(b.failure ?? "")}</p><p>Change the template in <code>web/src/config/captions.ts</code>, or fix the captions and approve it here: <a style="color:#FED700" href="${esc(edit)}">${esc(edit)}</a></p>`
    : `<p style="margin:0 0 16px">Nothing is posted until you approve. This batch expires ${esc(whenWat(b.expires_at))}.</p>
${button(decisionUrl(b, "approve"), "Approve", "#FED700", "#001F55")}${button(edit, "Edit", "#FFFFFF", "#001F55")}${button(decisionUrl(b, "reject"), "Reject", "#062664", "#FFFFFF")}`
}
${caption("X caption", b.caption_x)}
${caption("Instagram caption", b.caption_ig)}
<p style="margin:20px 0 6px;font-weight:700">Cards (X size; Instagram size linked under each)</p>
${x
  .map(
    (src, i) =>
      `<img src="${esc(src)}" width="592" alt="Card ${i + 1}" style="display:block;width:100%;height:auto;border-radius:8px;margin-top:12px"><a style="color:#FED700;font-size:13px" href="${esc(ig[i] ?? src)}">Instagram size</a>`,
  )
  .join("\n")}
</div>`;

  const text = [
    subject,
    failed
      ? `Not sent for approval: ${b.failure}\nEdit: ${edit}`
      : `Approve: ${decisionUrl(b, "approve")}\nEdit: ${edit}\nReject: ${decisionUrl(b, "reject")}\nExpires ${whenWat(b.expires_at)}.`,
    `X caption:\n${b.caption_x}`,
    `Instagram caption:\n${b.caption_ig}`,
    `Cards:\n${x.join("\n")}`,
  ].join("\n\n");
  return { subject, html, text };
}
