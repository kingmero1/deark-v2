import "server-only";
import { after } from "next/server";
import { supabaseAdmin } from "../supabase/admin";
import { inngest } from "@/inngest/client";
import { runJob, type JobKind } from "./index";

export class CreditsExhausted extends Error {}

const CREDIT_COST: Record<JobKind, number> = { extract_facts: 1, draft_document: 1, extract_requirements: 2, import_boq: 0 };

/**
 * Create the ai_jobs row, charge credits, then hand the work to Inngest
 * (or run it after the response in "inline" mode for simple deployments).
 */
export async function startJob(kind: JobKind, args: { workspaceId: string; userId: string; fileId?: string; documentId?: string }) {
  const db = supabaseAdmin();
  const cost = CREDIT_COST[kind];
  if (cost > 0) {
    const month = new Date().toISOString().slice(0, 8) + "01";
    const [{ data: ws }, { data: use }] = await Promise.all([
      db.from("workspaces").select("monthly_ai_credits").eq("id", args.workspaceId).single(),
      db.from("usage").select("ai_credits_used").eq("workspace_id", args.workspaceId).eq("month", month).maybeSingle(),
    ]);
    const used = use?.ai_credits_used ?? 0;
    if (used + cost > (ws?.monthly_ai_credits ?? 0)) throw new CreditsExhausted("This workspace has used all its AI credits for the month.");
    await db.from("usage").upsert({ workspace_id: args.workspaceId, month, ai_credits_used: used + cost });
  }
  const { data: job, error } = await db.from("ai_jobs").insert({
    workspace_id: args.workspaceId, document_id: args.documentId ?? null, file_id: args.fileId ?? null,
    kind, status: "queued", message: "Queued", created_by: args.userId,
  }).select("id").single();
  if (error || !job) throw new Error(`Could not queue job: ${error?.message}`);

  const payload = { jobId: job.id as string, workspaceId: args.workspaceId, fileId: args.fileId, documentId: args.documentId };
  if (process.env.JOBS_MODE === "inngest") {
    await inngest.send({ name: `deark/${kind}`, data: payload });
  } else {
    after(() => runJob(kind, payload).catch((e) => console.error(`[job ${kind}]`, e)));
  }
  return job.id as string;
}
