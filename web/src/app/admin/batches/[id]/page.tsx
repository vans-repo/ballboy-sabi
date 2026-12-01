import { renderTime } from "@/lib/time";
import { notFound } from "next/navigation";

import { BatchEditor } from "@/components/admin/forms";
import { Card, PageTitle, Section } from "@/components/section";
import { requireAdmin } from "@/lib/admin/guard";
import { formatDay, formatTime } from "@/lib/format";
import { batchTitle, cardUrls, getBatch, type CardRef } from "@/lib/publish/batches";

/** One batch: its cards, and its captions to edit before approving. */
export default async function AdminBatchPage({ params }: PageProps<"/admin/batches/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const b = await getBatch(id);
  if (!b) notFound();
  const cards = b.cards as CardRef[];
  const [title, x, ig] = await Promise.all([
    batchTitle(b),
    cardUrls(cards, "x"),
    cardUrls(cards, "ig"),
  ]);
  const open = b.status === "pending" && Date.parse(b.expires_at) > renderTime();
  const status = open
    ? `Waiting for approval until ${formatDay(b.expires_at)}, ${formatTime(b.expires_at)} WAT`
    : `${b.status === "pending" ? "expired" : b.status}${b.decided_via ? ` (by ${b.decided_via})` : ""}`;

  return (
    <>
      <PageTitle sub={status}>{title}</PageTitle>
      {b.failure && <Card className="mb-4 text-sm text-danger">Failed: {b.failure}</Card>}
      {b.notify_errors && (
        <Card className="mb-4 text-sm whitespace-pre-wrap text-muted-foreground">
          {b.notify_errors}
        </Card>
      )}
      <Section title="Captions">
        <Card>
          <BatchEditor id={b.id} captionX={b.caption_x} captionIg={b.caption_ig} open={open} />
        </Card>
      </Section>
      <Section title={`Cards (${x.length})`}>
        <ul className="grid gap-3 sm:grid-cols-2">
          {x.map((src, i) => (
            <li key={src}>
              <a href={ig[i] ?? src} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={src}
                  alt={`Card ${i + 1}`}
                  width={1600}
                  height={900}
                  loading="lazy"
                  className="h-auto w-full rounded-lg border border-border"
                />
                <span className="text-xs text-muted-foreground">Tap for the Instagram size</span>
              </a>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
