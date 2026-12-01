# Telegram approvals: setup

Once this is set up, every new publish batch also arrives in Telegram: the
card images, both captions, and **Approve**, **Edit** and **Reject**
buttons. Email keeps working too. Whichever you use first decides, and the
other one then says "Already handled". Until both variables below are set,
Telegram is off and approvals go by email only.

## 1. Create the bot (about 2 minutes)

1. In Telegram, open a chat with **@BotFather** (check for the blue tick).
2. Send `/newbot`. Give it a name (for example "Ballboy Sabi Approvals") and a
   username that ends in `bot` (for example `ballboysabi_approvals_bot`).
3. BotFather replies with a **token** that looks like
   `123456789:AA...`. This is the bot's password: don't paste it into a chat
   or commit it anywhere. You'll put it straight into Vercel in step 3.

## 2. Find your chat ID

1. Open a chat with your new bot and press **Start** (or send it "hi").
2. In a browser, open
   `https://api.telegram.org/bot<YOUR TOKEN>/getUpdates`
   (put your token in place of `<YOUR TOKEN>`; keep the word `bot` in front).
3. Find `"chat":{"id":` in the page. The number after it (for example
   `51234567`) is your chat ID.

   If the page shows `"result":[]`, send the bot another message and reload.
   After step 4 this page stops showing messages, because they go to the site instead.

Use a private chat with the bot, not a group: the bot only listens to
this one chat and ignores everyone else.

## 3. Add the variables in Vercel

Vercel → the project → Settings → Environment Variables (Production):

| Variable | Value |
| --- | --- |
| `TELEGRAM_BOT_TOKEN` | the token from BotFather |
| `TELEGRAM_CHAT_ID` | your chat ID |

`APPROVAL_SECRET` must be set too (it's already needed for email approvals).
Then redeploy (Deployments → the latest one → Redeploy).

## 4. Connect the bot to the site

On the site, open **Admin → Approvals** and press **Connect Telegram**. This
tells Telegram to send button presses and replies to the site. Do it again
only if you change the token or the site's address.

## Using it

- **Approve** or **Reject**: press the button. Approving only marks the batch
  approved; nothing is posted until step 3 is built.
- **Edit**: press Edit, then reply to the bot's message with the new caption,
  starting with `X:` or `IG:` (for example `X: Matchday 15 is here...`). You
  can also reply straight to the batch message. The bot shows the batch again
  with the change. Captions with a banned word, or an X caption over 280
  characters or with a link, aren't saved, and the bot tells you why.
- A batch nobody approves expires after 24 hours.

To turn Telegram off, delete either variable in Vercel and redeploy.
