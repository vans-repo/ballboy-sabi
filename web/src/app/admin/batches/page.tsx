import Link from "next/link";

import { BatchTools } from "@/components/admin/forms";
import { Card, Empty, PageTitle } from "@/components/section";
import { requireAdmin } from "@/lib/admin/guard";
import { formatDay, formatTime } from "@/lib/format";
import { batchTitle } from "@/lib/publish/batches";
import { telegramOn } from "@/lib/publish/telegram";
import { createClient } from "@/lib/supabase/server";

/** Publish batches waiting for approval, and the last few decided. */
export default async function AdminBatchesPage() {
  await requireAdmin();
  const supabase = await createClient();
  const { data: batches } = await supabase
    .from("publish_batches")
    .select()
    .order("created_at", { ascending: false })
    .limit(30);
  const rows = await Promise.all(
    (batches ?? []).map(async (b) => ({ b, title: await batchTitle(b) })),
  );
  const telegram = telegramOn();

  return (
    <>
      <PageTitle sub="After every model run, new match cards are put in a batch with their captions and sent to you for approval by email (and Telegram once it's set up). Nothing is posted without your approval, and a batch expires after 24 hours.">
        Publish batches
      </PageTitle>
      <Card className="mb-6 grid gap-2 text-sm">
        <p>
          Email: {process.env.APPROVAL_EMAIL ? "on" : "off (set APPROVAL_EMAIL)"} · Telegram:{" "}
          {telegram ? "on" : "off (see docs/telegram-setup.md)"}
        </p>
        <BatchTools telegram={telegram} />
      </Card>
      {rows.length ? (
        <ul className="grid gap-3">
          {rows.map(({ b, title }) => (
            <li key={b.id}>
              <Link
                href={`/admin/batches/${b.id}`}
                className="block rounded-xl bg-surface p-4 hover:bg-muted"
              >
                <span className="font-medium">{title}</span>
                <span className="block text-sm text-muted-foreground">
                  {b.status}
                  {b.decided_via ? ` (by ${b.decided_via})` : ""} · made {formatDay(b.created_at)},{" "}
                  {formatTime(b.created_at)} WAT
                  {b.failure ? ` · ${b.failure}` : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Empty>No batches yet. They appear after the next model run.</Empty>
      )}
    </>
  );
}
