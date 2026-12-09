import "server-only";
import { after } from "next/server";
import { supabaseAdmin } from "../supabase/admin";
import { inngest } from "@/inngest/client";
import { runJob, type JobKind } from "./index";
import { enqueue, queueEnabled } from "./queue";
import { creditStatus, currentMonth } from "../credits";

/** A job the user can't start right now; the message is safe to show them. */
export class JobRefused extends Error {}
export class CreditsExhausted extends JobRefused {}
export class RateLimited extends JobRefused {}

const PER_USER_PER_10_MIN = Number(process.env.AI_JOBS_PER_USER_PER_10_MIN ?? 20);
const MAX_ACTIVE_PER_WORKSPACE = Number(process.env.AI_MAX_ACTIVE_JOBS_PER_WORKSPACE ?? 4);

/** Stops one user or workspace from flooding the AI (and the bill). */
export async function checkRate(workspaceId: string, userId: string) {
  const db = supabaseAdmin();
  const since = new Date(Date.now() - 10 * 60_000).toISOString();
  const [{ count: recent }, { count: active }] = await Promise.all([
    db.from("ai_jobs").select("id", { count: "exact", head: true }).eq("created_by", userId).gte("created_at", since),
    db.from("ai_jobs").select("id", { count: "exact", head: true }).eq("workspace_id", workspaceId).in("status", ["queued", "running"]),
  ]);
  if ((recent ?? 0) >= PER_USER_PER_10_MIN) throw new RateLimited("You've started a lot of tasks in the last few minutes. Please wait a moment and try again.");
  if ((active ?? 0) >= MAX_ACTIVE_PER_WORKSPACE) throw new RateLimited("A few tasks are already running for this workspace. Try again when one finishes.");
}

/** Charge credits; throws CreditsExhausted when the plan's allowance is used up. */
export async function chargeCredits(workspaceId: string, cost: number) {
  if (cost <= 0) return;
  const db = supabaseAdmin();
  const { data: ws } = await db.from("workspaces").select("id, plan, monthly_ai_credits, trial_ends_at").eq("id", workspaceId).single();
  if (!ws) throw new JobRefused("Workspace not found.");
  const status = await creditStatus(db, ws);
  if (status.used + cost > status.total) {
    throw new CreditsExhausted(status.plan.creditsPeriod === "once"
      ? "You've used your free credits. Upgrade to keep drafting — see Settings → Plan."
      : "This workspace has used all its credits for the month. Upgrade for more — see Settings → Plan.");
  }
  const month = currentMonth();
  const { data: use } = await db.from("usage").select("ai_credits_used").eq("workspace_id", workspaceId).eq("month", month).maybeSingle();
  await db.from("usage").upsert({ workspace_id: workspaceId, month, ai_credits_used: (use?.ai_credits_used ?? 0) + cost });
}

export const CREDIT_COST: Record<JobKind, number> = { extract_facts: 1, draft_document: 1, extract_requirements: 2, import_boq: 0, research: 3 };

/**
 * Create the ai_jobs row, charge credits, then hand the work to Inngest
 * (or run it after the response in "inline" mode for simple deployments).
 */
export async function startJob(kind: JobKind, args: { workspaceId: string; userId: string; fileId?: string; documentId?: string; researchId?: string; credits?: number }) {
  const db = supabaseAdmin();
  await checkRate(args.workspaceId, args.userId);
  await chargeCredits(args.workspaceId, args.credits ?? CREDIT_COST[kind]);
  const { data: job, error } = await db.from("ai_jobs").insert({
    workspace_id: args.workspaceId, document_id: args.documentId ?? null, file_id: args.fileId ?? null, research_id: args.researchId ?? null,
    kind, status: "queued", message: "Queued", created_by: args.userId,
  }).select("id").single();
  if (error || !job) throw new Error(`Could not queue job: ${error?.message}`);

  const payload = { jobId: job.id as string, workspaceId: args.workspaceId, fileId: args.fileId, documentId: args.documentId, researchId: args.researchId };
  if (process.env.JOBS_MODE === "inngest") {
    await inngest.send({ name: `deark/${kind}`, data: payload });
  } else if (queueEnabled()) {
    await enqueue(kind, payload);
  } else {
    after(() => runJob(kind, payload).catch((e) => console.error(`[job ${kind}]`, e)));
  }
  return job.id as string;
}
