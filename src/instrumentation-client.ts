import * as Sentry from "@sentry/nextjs";

/** Browser-side error tracking. Does nothing until NEXT_PUBLIC_SENTRY_DSN is set at build time. */
const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
if (dsn) {
  Sentry.init({ dsn, environment: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT || process.env.NODE_ENV, tracesSampleRate: 0.05 });
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
