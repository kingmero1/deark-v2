import * as Sentry from "@sentry/nextjs";

/** Server-side error tracking. Does nothing until SENTRY_DSN is set. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.NEXT_PHASE !== "phase-production-build") {
    // Background jobs: start the queue worker, and clear jobs a restart interrupted.
    const [{ startWorker, queueEnabled }, { recoverInterruptedJobs }] = await Promise.all([import("./lib/jobs/queue"), import("./lib/jobs/recover")]);
    recoverInterruptedJobs(queueEnabled() ? 180 : 15).catch((e) => console.error("[recover]", e));
    startWorker().catch((e) => console.error("[queue] failed to start", e));
    // Trial reminder emails (3 days before a card trial's first charge): check every hour.
    if (process.env.PAYSTACK_SECRET_KEY) {
      const { sendTrialReminders } = await import("./lib/billing/reminders");
      const run = () => sendTrialReminders().catch((e) => console.error("[billing] reminders", e));
      setTimeout(run, 60_000);
      setInterval(run, 3_600_000).unref();
    }
  }
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV,
    tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
    // Document text never goes to Sentry: errors carry ids, not contents.
  });
}

export const onRequestError = Sentry.captureRequestError;
