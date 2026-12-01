import { timingSafeEqual } from "node:crypto";

import { serverEnv } from "@/lib/env.server";
import { createBatches } from "@/lib/publish/batches";

/**
 * Called by the model workflow after every run (right after it refreshes the
 * site's caches). Makes the publish batches that are now due and sends each
 * for approval. Auth: `Authorization: Bearer <REVALIDATE_SECRET>`.
 * Body (optional): { "model_run_id": uuid }.
 */
export async function POST(request: Request) {
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${serverEnv.revalidateSecret}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected))
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  const body = (await request.json().catch(() => null)) as { model_run_id?: unknown } | null;
  const runId =
    typeof body?.model_run_id === "string" && /^[0-9a-f-]{36}$/.test(body.model_run_id)
      ? body.model_run_id
      : null;
  const ids = await createBatches(runId);
  return Response.json({ batches: ids });
}
