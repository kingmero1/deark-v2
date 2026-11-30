import * as Sentry from "@sentry/nextjs";

/** Server-side error tracking. Does nothing until SENTRY_DSN is set. */
export function register() {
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
