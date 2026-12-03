// Publish batches and approvals (automation step 2), run by
// supabase/tests/run_e2e.sh after the other browser tests.
//
// After a model run the site makes batches of new cards with captions and
// sends them for approval by email and Telegram. Approve / Reject links are
// signed and work once; Telegram only listens to the owner's chat; an
// expired batch can't be approved; captions with a banned word fail the batch.
import { execFileSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { writeFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const { BASE, DB_URL, API } = process.env;
const SECRET = "e2e-approval"; // APPROVAL_SECRET in run_e2e.sh
const CHAT = 4242; // TELEGRAM_CHAT_ID in run_e2e.sh
let failures = 0;
function check(label, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${ok ? "" : `  (${detail})`}`);
  if (!ok) failures++;
}
const sql = (q) => execFileSync("psql", [DB_URL, "-Atq", "-c", q]).toString().trim();
const afterRun = (auth = "Bearer e2e-revalidate") =>
  fetch(`${BASE}/api/publish/after-run`, {
    method: "POST",
    headers: { ...(auth ? { Authorization: auth } : {}), "Content-Type": "application/json" },
    body: "{}",
  });
const revalidate = (tags) =>
  fetch(`${BASE}/api/revalidate`, {
    method: "POST",
    headers: { Authorization: "Bearer e2e-revalidate", "Content-Type": "application/json" },
    body: JSON.stringify({ tags }),
  });
const emails = async (md) =>
  (await (await fetch(`${API}/brevo/_sent`)).json()).filter(
    (e) => e.to?.[0]?.email === "owner@e2e.invalid" && e.subject.includes(`Matchday ${md} `),
  );
const tgCalls = async () => (await fetch(`${API}/telegram/_calls`)).json();
const hookSecret = createHmac("sha256", SECRET).update("telegram-webhook").digest("base64url");
const telegram = (update, secret = hookSecret) =>
  fetch(`${BASE}/api/telegram`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(secret ? { "X-Telegram-Bot-Api-Secret-Token": secret } : {}),
    },
    body: JSON.stringify(update),
  });
const press = (data, from = CHAT) =>
  telegram({
    callback_query: {
      id: `q${Math.random()}`,
      data,
      from: { id: from },
      message: { message_id: 1, chat: { id: from } },
    },
  });
const reply = (to, text, from = CHAT) =>
  telegram({
    message: { message_id: 9, chat: { id: from }, text, reply_to_message: { message_id: to } },
  });
const batch = (where) =>
  sql(`select id || '|' || status || '|' || coalesce(decided_via, '') from public.publish_batches
       where matchday_id = (select id from public.matchdays where number = ${md}) and ${where}
       order by created_at desc limit 1`).split("|");

// A matchday of two matches: Sunshine Stars v MFM played yesterday, Lobi Stars
// v Heartland tomorrow. Predictions made two days ago, so both count as frozen.
const md = Number(sql(`select coalesce(max(number), 0) + 1 from public.matchdays`));
sql(`
  with s as (select id from public.seasons where is_current),
  d as (insert into public.matchdays (season_id, number) select id, ${md} from s returning id),
  run as (insert into public.model_runs (trigger, status) values ('manual', 'done') returning id),
  fx(h, a, days, ph, pd, pa) as (values
    ('Sunshine Stars', 'MFM', -1, 0.52, 0.27, 0.21),
    ('Lobi Stars', 'Heartland', 1, 0.44, 0.24, 0.32)),
  m as (insert into public.matches (season_id, matchday_id, home_team_id, away_team_id, kickoff_at, kickoff_time_confirmed)
        select s.id, d.id, (select id from public.teams where name = fx.h), (select id from public.teams where name = fx.a),
               now() + fx.days * interval '1 day', true
        from s, d, fx returning id, home_team_id)
  insert into public.predictions (match_id, model_run_id, p_home, p_draw, p_away, xg_home, xg_away, top_scores, reasons, upset_alert, created_at)
  select m.id, run.id, fx.ph, fx.pd, fx.pa, 1.2, 1.0, '[{"home":1,"away":0,"p":0.12}]', '[]', false, now() - interval '2 days'
  from m join public.teams t on t.id = m.home_team_id join fx on fx.h = t.name, run`);
const matchId = (home) =>
  sql(`select m.id from public.matches m join public.teams t on t.id = m.home_team_id
       where t.name = '${home}' and m.matchday_id = (select id from public.matchdays where number = ${md})`);
const [played, upcoming] = [matchId("Sunshine Stars"), matchId("Lobi Stars")];
sql(
  `update public.matches set status = 'played', home_goals = 2, away_goals = 0 where id = '${played}'`,
);
await revalidate(["matches", "predictions"]);

const browser = await chromium.launch();
const page = await (await browser.newContext({ viewport: { width: 390, height: 844 } })).newPage();

try {
  // --- 1. After a model run: batches, captions, email and Telegram -------------
  check("after-run needs the secret", (await afterRun("Bearer nope")).status === 401);
  const r = await afterRun();
  check("after-run makes batches", r.status === 200, String(r.status));
  const [previewId, previewStatus] = batch("kind = 'preview'");
  const [resultsId, resultsStatus] = batch("kind = 'results'");
  check(
    "A preview batch and a results batch wait for approval",
    previewStatus === "pending" && resultsStatus === "pending",
    `${previewStatus} ${resultsStatus}`,
  );
  const captions = sql(`select caption_x || ' ' || caption_ig from public.publish_batches
                        where id in ('${previewId}', '${resultsId}')`);
  check(
    "Captions come from the templates, with no betting words and no links on X",
    /Matchday \d+ starts/.test(captions) &&
      /Sunshine Stars 2–0 MFM/.test(captions) &&
      !/\b(odds|bets?|betting|stake|banker|tips?|acca|slip)\b/i.test(captions) &&
      sql(`select count(*) from public.publish_batches where id in ('${previewId}', '${resultsId}')
           and (length(caption_x) > 280 or caption_x ~ 'https?://')`) === "0",
    captions,
  );
  const mails = await emails(md);
  const previewMail = mails.find((e) => e.subject.startsWith(`Approve? Matchday ${md} preview`));
  check(
    "Approval email: the cards, both captions, and Approve / Edit / Reject",
    !!previewMail &&
      previewMail.htmlContent.includes(`/api/cards/preview/${upcoming}?format=x&amp;v=`) &&
      previewMail.htmlContent.includes(`/admin/batches/${previewId}`) &&
      />Approve<\/a>/.test(previewMail.htmlContent) &&
      />Reject<\/a>/.test(previewMail.htmlContent) &&
      previewMail.htmlContent.includes("Instagram caption"),
    mails.map((m) => m.subject).join(", "),
  );
  const calls = await tgCalls();
  const tgBatch = calls.find(
    (c) =>
      c.method === "sendMessage" &&
      c.body.reply_markup?.inline_keyboard?.[0]?.[0]?.callback_data === `approve:${previewId}`,
  );
  check(
    "Telegram: the card photo, then the captions with Approve / Edit / Reject",
    calls.some(
      (c) => c.method === "sendPhoto" && c.body.photo.includes(`/api/cards/preview/${upcoming}`),
    ) &&
      !!tgBatch &&
      String(tgBatch.body.chat_id) === String(CHAT),
  );

  // --- 2. Approve from the email: opening the link changes nothing; once only --
  const link = (decision, html) =>
    html
      .match(new RegExp(`href="([^"]+/approve/[^"]+a=${decision}[^"]*)"`))[1]
      .replace(/&amp;/g, "&");
  const approveUrl = link("approve", previewMail.htmlContent);
  await page.goto(approveUrl);
  await page.getByRole("button", { name: "Approve" }).waitFor();
  check("Opening the Approve link only asks", batch(`id = '${previewId}'`)[1] === "pending");
  await page.getByRole("button", { name: "Approve" }).click();
  await page.getByText("Already handled: approved (by email).").waitFor();
  check("Approve from email marks it approved", batch(`id = '${previewId}'`)[1] === "approved");
  check(
    "Telegram buttons now say it was handled",
    (await tgCalls()).some(
      (c) =>
        c.method === "editMessageReplyMarkup" &&
        c.body.reply_markup.inline_keyboard[0][0].text === "Approved (email)",
    ),
  );
  await page.goto(approveUrl);
  check(
    "A used link does nothing",
    (await page.getByRole("button", { name: "Approve" }).count()) === 0 &&
      (await page.getByText("Already handled").count()) === 1,
  );
  await page.goto(link("reject", previewMail.htmlContent));
  check(
    "Reject after Approve: already handled",
    (await page.getByRole("button", { name: "Reject" }).count()) === 0,
  );
  await page.goto(approveUrl.replace(/t=[^&]+/, "t=forged"));
  check("A forged link is refused", (await page.getByText("Link not valid").count()) === 1);
  const press1 = await press(`approve:${previewId}`);
  check(
    "Telegram Approve after email: Already handled",
    press1.status === 200 &&
      (await tgCalls()).at(-1).method === "answerCallbackQuery" &&
      (await tgCalls()).at(-1).body.text === "Already handled.",
  );

  // --- 3. Telegram: only the owner's chat, caption replies, Reject -------------
  check("Webhook needs Telegram's secret", (await telegram({}, "wrong")).status === 401);
  await press(`reject:${resultsId}`, 777);
  check("Someone else's button press is ignored", batch(`id = '${resultsId}'`)[1] === "pending");
  const resultsMsg = (await tgCalls()).find(
    (c) =>
      c.method === "sendMessage" &&
      c.body.reply_markup?.inline_keyboard?.[0]?.[2]?.callback_data === `reject:${resultsId}`,
  );
  const msgId = Number(
    sql(`select telegram_message_ids[1] from public.publish_batches where id = '${resultsId}'`),
  );
  check("The captions message is remembered on the batch", !!resultsMsg && msgId > 0);
  await reply(msgId, "X: Sunshine Stars win it. The Ballboy called it. #NPFL");
  check(
    "Reply 'X: ...' changes the X caption and shows the batch again",
    sql(`select caption_x from public.publish_batches where id = '${resultsId}'`) ===
      "Sunshine Stars win it. The Ballboy called it. #NPFL" &&
      (await tgCalls()).at(-1).body.text?.startsWith("Updated:"),
  );
  await reply(msgId, "IG: free tips inside");
  check(
    "A caption with a banned word isn't saved",
    !sql(`select caption_ig from public.publish_batches where id = '${resultsId}'`).includes(
      "tips",
    ) && (await tgCalls()).at(-1).body.text?.startsWith("Not saved."),
  );
  await reply(msgId, "X: hijack", 777);
  check(
    "Someone else's reply is ignored",
    sql(`select caption_x from public.publish_batches where id = '${resultsId}'`) !== "hijack",
  );
  await press(`reject:${resultsId}`);
  check(
    "Reject from Telegram",
    batch(`id = '${resultsId}'`).slice(1).join(" ") === "rejected telegram",
  );
  const resultsMail = (await emails(md)).find((e) =>
    e.subject.startsWith(`Approve? Matchday ${md} results`),
  );
  await page.goto(link("approve", resultsMail.htmlContent));
  check(
    "The email's Approve after a Telegram Reject: already handled",
    (await page.getByText("Already handled: rejected (by telegram).").count()) === 1,
  );

  // --- 4. A banned word fails the batch; the summary is edited and approved in admin
  sql(`update public.teams set name = 'Banker Heartland' where name = 'Heartland'`);
  // The admin calls the draw (24%: worth 4 points, so a Called It) before it's played.
  sql(`insert into public.picks (user_id, match_id, outcome)
       select id, '${upcoming}', 'draw' from public.profiles where display_name = 'E2E Admin'`);
  sql(
    `update public.matches set status = 'played', home_goals = 1, away_goals = 1 where id = '${upcoming}'`,
  );
  await revalidate(["matches", "predictions"]);
  await afterRun();
  sql(`update public.teams set name = 'Heartland' where name = 'Banker Heartland'`);
  await revalidate(["matches"]);
  const [failedId, failedStatus] = batch("kind = 'results' and status <> 'rejected'");
  check(
    "A caption with a banned word fails the batch, and the email says so",
    failedStatus === "failed" &&
      /banned word: "Banker"/.test(
        sql(`select failure from public.publish_batches where id = '${failedId}'`),
      ) &&
      (await emails(md)).some((e) => e.subject.startsWith(`Batch failed: Matchday ${md} results`)),
  );
  const [summaryId, summaryStatus] = batch("kind = 'summary'");
  check("The finished matchday gets a summary batch", summaryStatus === "pending", summaryStatus);
  check(
    "The summary batch carries the Matchday Honours card",
    sql(`select cards::text from public.publish_batches where id = '${summaryId}'`).includes(
      "matchday-honours",
    ),
  );
  const mdId = sql(`select id from public.matchdays where number = ${md}`);
  for (const f of ["x", "ig"]) {
    const card = await fetch(`${BASE}/api/cards/matchday-honours/${mdId}?format=${f}`);
    check(
      `Matchday Honours card draws (${f})`,
      card.status === 200 && card.headers.get("content-type") === "image/png",
      `${card.status} ${card.headers.get("content-type")}`,
    );
    if (f === "x")
      writeFileSync(
        `${process.env.SHOTS ?? "/tmp"}/honours-x.png`,
        Buffer.from(await card.arrayBuffer()),
      );
  }

  const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Log in" }) });
  await page.goto(`${BASE}/login`);
  await form.getByLabel("Email", { exact: true }).fill("admin@e2e.invalid");
  await form.getByLabel("Password").fill("admin-password-1");
  await form.getByRole("button", { name: "Log in" }).click();
  await page.waitForURL(`${BASE}/`);
  await page.goto(`${BASE}/admin/batches`);
  await page.getByRole("heading", { name: "Publish batches" }).waitFor();
  await page
    .getByRole("link", { name: new RegExp(`Matchday ${md} summary`) })
    .waitFor({ timeout: 10000 })
    .catch(() => null);
  check(
    "Admin: Approvals lists the batches",
    (await page.getByRole("link", { name: new RegExp(`Matchday ${md} summary`) }).count()) === 1,
    (await page.getByRole("link").allTextContents()).join(" | ").slice(0, 600),
  );
  await page.goto(`${BASE}/admin/batches/${summaryId}`);
  await page.getByLabel(/X caption/).fill("Matchday done: the Ballboy called 1 of 2. #NPFL");
  await page.getByRole("button", { name: "Save and approve" }).click();
  await page.getByText("Approved. Nothing is posted yet.").waitFor();
  check(
    "Edit then approve in admin",
    batch(`id = '${summaryId}'`).slice(1).join(" ") === "approved admin" &&
      sql(`select caption_x from public.publish_batches where id = '${summaryId}'`).startsWith(
        "Matchday done",
      ),
  );

  // --- 5. Expiry: a day-old batch can't be approved anywhere ---------------------
  const oldId =
    sql(`insert into public.publish_batches (kind, matchday_id, cards, caption_x, caption_ig, expires_at)
    select 'preview', id, '[]', 'x', 'ig', now() + interval '1 hour' from public.matchdays where number = ${md}
    returning id`);
  const exp = sql(
    `select extract(epoch from expires_at)::bigint from public.publish_batches where id = '${oldId}'`,
  );
  const sig = createHmac("sha256", SECRET)
    .update(`batch:${oldId}:approve:${exp}`)
    .digest("base64url");
  sql(
    `update public.publish_batches set expires_at = now() - interval '1 minute' where id = '${oldId}'`,
  );
  await page.goto(`${BASE}/approve/${oldId}?a=approve&e=${exp}&t=${sig}`);
  check(
    "Expired batch: the email link does nothing",
    (await page.getByText("This batch has expired").count()) === 1 &&
      (await page.getByRole("button", { name: "Approve" }).count()) === 0,
  );
  await press(`approve:${oldId}`);
  check(
    "Expired batch: Telegram says so",
    (await tgCalls()).at(-1).body.text === "This batch has expired." &&
      batch(`id = '${oldId}'`)[1] === "expired",
  );
  check(
    "Nothing was ever posted",
    sql(`select count(*) from public.publish_batches where status = 'posted'`) === "0",
  );
} catch (e) {
  check("no unexpected errors", false, e.message);
} finally {
  await browser.close();
}
console.log(failures ? `${failures} check(s) failed` : "All publish batch checks passed");
process.exit(failures ? 1 : 0);
