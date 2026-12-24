import {
  captureException,
  dedupeIntegration,
  eventFiltersIntegration,
  httpContextIntegration,
  init,
  linkedErrorsIntegration,
} from "@sentry/browser";
import type { ReportDetails } from "./browser";
import { isLostConnection, PRIVATE, SENTRY_DSN } from "./options";

// Only import this file from browser.ts, which loads it at the first error.
init({
  dsn: SENTRY_DSN,
  environment: process.env.NODE_ENV,
  // Which browser it was, as many bugs only happen in one of them
  dataCollection: { ...PRIVATE, httpHeaders: { request: { allow: ["user-agent"] }, response: false } },
  // Without the defaults, which also count visits and follow clicks.
  defaultIntegrations: false,
  integrations: [eventFiltersIntegration(), linkedErrorsIntegration(), dedupeIntegration(), httpContextIntegration()],
  denyUrls: [/^[a-z-]+-extension:/],
  beforeSend: (event) => (isLostConnection(event, navigator.onLine) ? null : event),
});

export function send(error: unknown, userId?: string, { fingerprint, mechanism }: ReportDetails = {}) {
  captureException(error, { mechanism, captureContext: { fingerprint, user: userId ? { id: userId } : undefined } });
}
