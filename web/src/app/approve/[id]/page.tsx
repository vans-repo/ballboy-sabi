import { renderTime } from "@/lib/time";
import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { decideFromEmail } from "@/app/approve/actions";
import { Card, PageTitle } from "@/components/section";
import { Button } from "@/components/ui/button";
import { batchTitle, getBatch, verifyDecision } from "@/lib/publish/batches";

export const metadata: Metadata = {
  title: "Approve a batch",
  robots: { index: false, follow: false },
};

/**
 * Where the Approve and Reject links in the approval email land. Opening the
 * link changes nothing (mail apps open links to scan them): it shows the
 * batch and one button, and only pressing it decides. The link is signed,
 * and a batch can only be decided once.
 */
export default function ApprovePage(props: PageProps<"/approve/[id]">) {
  return (
    <Suspense>
      <Approve {...props} />
    </Suspense>
  );
}

async function Approve({ params, searchParams }: PageProps<"/approve/[id]">) {
  await connection(); // checks the time: never prerendered
  const { id } = await params;
  const q = await searchParams;
  const [a, e, t] = ["a", "e", "t"].map((k) => (typeof q[k] === "string" ? (q[k] as string) : ""));
  const valid = verifyDecision(id, a, e, t);
  const b = valid ? await getBatch(id) : null;

  if (!b)
    return (
      <>
        <PageTitle>Link not valid</PageTitle>
        <Card>This link has expired or isn&apos;t right. Nothing was changed.</Card>
      </>
    );

  const title = await batchTitle(b);
  const expired =
    b.status === "expired" || (b.status === "pending" && Date.parse(b.expires_at) < renderTime());
  return (
    <>
      <PageTitle sub={title}>
        {a === "approve" ? "Approve this batch?" : "Reject this batch?"}
      </PageTitle>
      <Card className="grid gap-3">
        {b.status === "pending" && !expired ? (
          <form action={decideFromEmail} className="grid gap-3">
            {Object.entries({ id, a, e, t }).map(([k, v]) => (
              <input key={k} type="hidden" name={k} value={v} />
            ))}
            <p className="text-sm text-muted-foreground">
              {a === "approve"
                ? "Approving marks the batch approved. Nothing is posted yet."
                : "Rejecting means these cards won't be sent again."}
            </p>
            <Button type="submit" variant={a === "approve" ? "default" : "secondary"}>
              {a === "approve" ? "Approve" : "Reject"}
            </Button>
          </form>
        ) : (
          <p role="status">
            {expired
              ? "This batch has expired. Nothing was changed."
              : `Already handled: ${b.status}${b.decided_via ? ` (by ${b.decided_via})` : ""}.`}
          </p>
        )}
      </Card>
    </>
  );
}
