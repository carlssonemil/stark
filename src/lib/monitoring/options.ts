import type { ErrorEvent } from "@sentry/browser";

/** Only set in production, so nothing is sent from development, tests or previews. */
export const SENTRY_DSN = process.env.NEXT_PUBLIC_SENTRY_DSN;

// The privacy page promises that reports hold no name, email address, IP
// address or training. Keep these off.
export const PRIVATE = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  databaseQueryData: false,
  stackFrameVariables: false,
};

// Postgres repeats the value it refused in messages with these codes.
const REPEATS_VALUES = /^22/;

type Refusal = { code?: string; message?: string };

/** What the database said no to, without anything the user typed. */
export function describeRefusal(method: string, url: string, status: number, { code, message }: Refusal) {
  const table = new URL(url).pathname.split("/").pop();
  const reason = code && REPEATS_VALUES.test(code) ? undefined : message;
  return {
    message: [`Database refused ${method} ${table} (${status})`, code, reason].filter(Boolean).join(": "),
    fingerprint: ["database", method, String(table), code ?? String(status)],
  };
}

// What browsers say when the connection drops, which isn't a bug.
const NO_CONNECTION = /failed to fetch|load failed|networkerror|network connection was lost|appears to be offline|aborted/i;

export function isLostConnection(event: ErrorEvent, online: boolean): boolean {
  return !online || (event.exception?.values ?? []).some(({ value }) => NO_CONNECTION.test(value ?? ""));
}
