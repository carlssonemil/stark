import * as Sentry from "@sentry/nextjs";
import { PRIVATE, SENTRY_DSN } from "@/lib/monitoring/options";

// Only what's needed to report an error. The rest follows requests and
// databases for performance numbers, which slows down every cold start.
const USED = [
  "EventFilters",
  "LinkedErrors",
  "Dedupe",
  "ContextLines",
  "OnUncaughtException",
  "OnUnhandledRejection",
  "DistDirRewriteFrames",
];

export function register() {
  if (!SENTRY_DSN || process.env.NEXT_RUNTIME !== "nodejs") return;
  Sentry.init({
    dsn: SENTRY_DSN,
    dataCollection: PRIVATE,
    enableOpenTelemetrySetup: false,
    integrations: (defaults) => defaults.filter(({ name }) => USED.includes(name)),
    // Steps from different people's requests would end up in the same list.
    maxBreadcrumbs: 0,
  });
}

/** Errors that nothing caught, in pages and routes. */
export const onRequestError = Sentry.captureRequestError;
