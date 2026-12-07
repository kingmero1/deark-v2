import "server-only";
import { supabaseAdmin } from "../supabase/admin";

/**
 * Jobs run inside the web process (inline mode) are lost if the server restarts mid-job.
 * At boot, mark jobs that have been stuck for a while as interrupted, so users can retry
 * instead of watching a spinner forever. In queue mode the queue re-runs them itself,
 * so only very old ones are cleaned up.
 */
export async function recoverInterruptedJobs(olderThanMinutes: number) {
  const db = supabaseAdmin();
  const before = new Date(Date.now() - olderThanMinutes * 60_000).toISOString();
  const { data: stuck } = await db.from("ai_jobs").select("id, document_id, file_id, research_id")
    .in("status", ["queued", "running"]).lt("created_at", before).limit(500);
  if (!stuck?.length) return 0;
  const msg = "Interrupted by a server restart. Please try again.";
  await db.from("ai_jobs").update({ status: "failed", progress: 100, message: "Failed", error: msg, finished_at: new Date().toISOString() }).in("id", stuck.map((j) => j.id));
  const docs = stuck.flatMap((j) => (j.document_id ? [j.document_id] : []));
  const files = stuck.flatMap((j) => (j.file_id ? [j.file_id] : []));
  const research = stuck.flatMap((j) => (j.research_id ? [j.research_id] : []));
  if (docs.length) await db.from("documents").update({ status: "draft" }).in("id", docs).eq("status", "generating");
  if (files.length) await db.from("files").update({ parse_status: "failed" }).in("id", files).eq("parse_status", "parsing");
  if (research.length) await db.from("research_briefs").update({ status: "failed", error: msg }).in("id", research).in("status", ["queued", "running"]);
  return stuck.length;
}
