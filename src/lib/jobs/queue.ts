import "server-only";
import { PgBoss, type Job } from "pg-boss";
import { failJob, finishJob, prepareJob, runJobPart, type JobKind, type JobPayload } from "./index";
import { supabaseAdmin } from "../supabase/admin";

/**
 * Background job queue on the app's own Postgres (pg-boss). Jobs survive restarts and
 * deploys: a job that was running when the server stopped is picked up again.
 * Enabled with JOBS_MODE=queue and DATABASE_URL (Supabase "session pooler" string, port 5432).
 */
const QUEUE = "ai-job";
const RETRY_LIMIT = 2;
type Msg = { kind: JobKind; payload: JobPayload };

const g = globalThis as unknown as { __boss?: Promise<PgBoss> };

export function queueEnabled() {
  return process.env.JOBS_MODE === "queue" && !!process.env.DATABASE_URL;
}

async function boss() {
  if (!g.__boss) {
    g.__boss = (async () => {
      const b = new PgBoss({ connectionString: process.env.DATABASE_URL!, schema: "pgboss", max: Number(process.env.JOBS_DB_POOL ?? 4) });
      b.on("error", (e) => console.error("[queue]", e));
      await b.start();
      await b.createQueue(QUEUE, { retryLimit: RETRY_LIMIT, retryDelay: 20, retryBackoff: true, expireInSeconds: 30 * 60 }).catch(() => {});
      return b;
    })();
    g.__boss.catch(() => { g.__boss = undefined; });
  }
  return g.__boss;
}

export async function enqueue(kind: JobKind, payload: JobPayload) {
  const b = await boss();
  await b.send(QUEUE, { kind, payload } satisfies Msg, { singletonKey: payload.jobId });
}

/** One attempt. Earlier attempts that fail are retried by the queue; only the last one marks the job failed. */
export async function runAttempt({ kind, payload }: Msg, attempt: number) {
  const started = Date.now();
  try {
    const parts = await prepareJob(kind, payload);
    for (let i = 0; i < parts; i++) await runJobPart(kind, payload, i, parts);
    await finishJob(kind, payload, started);
  } catch (e) {
    if (attempt >= RETRY_LIMIT) await failJob(payload, e, started);
    else await supabaseAdmin().from("ai_jobs").update({ message: "Hit a problem — retrying" }).eq("id", payload.jobId);
    throw e;
  }
}

/** Start the worker inside the web server process (called once at boot). */
export async function startWorker() {
  if (!queueEnabled()) return;
  const b = await boss();
  await b.work<Msg>(QUEUE, { localConcurrency: Number(process.env.JOBS_CONCURRENCY ?? 3) }, async (jobs: Job<Msg>[]) => {
    for (const job of jobs) await runAttempt(job.data, job.retryCount);
  });
  console.log("[queue] worker started");
}
