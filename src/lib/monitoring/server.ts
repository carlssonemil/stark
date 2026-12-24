import * as Sentry from "@sentry/nextjs";
import { after } from "next/server";

/** For errors a route handles itself. Next.js reports the ones that aren't caught. Never throws. */
export function reportServerError(where: string, error: unknown) {
  console.error(`[${where}]`, error);
  Sentry.captureException(error, { tags: { where } });
  try {
    // The server may be paused as soon as it has answered.
    after(() => Sentry.flush(2000));
  } catch {
    // Not inside a request, so nothing is about to be paused
  }
}
