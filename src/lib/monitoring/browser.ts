import { describeRefusal, SENTRY_DSN } from "./options";

export type ReportDetails = { fingerprint?: string[]; mechanism?: { type: string; handled: boolean } };

let userId: string | undefined;

/** Only the id, to tell one person's trouble from everyone's. */
export function setReportedUser(id: string | undefined) {
  userId = id;
}

/**
 * Sends an error to Sentry. Sentry is only loaded at the first error, because
 * it would make every page a quarter bigger. Never throws.
 */
export function reportError(error: unknown, details?: ReportDetails) {
  if (!SENTRY_DSN) return;
  const reportedUser = userId;
  import("./sentry-browser").then(
    ({ send }) => send(error, reportedUser, details),
    () => {}, // no connection, so the report couldn't be sent either
  );
}

/**
 * Reports every request the database refuses. Most of them only show the user
 * a message, so nobody would hear about them otherwise. A lost connection
 * throws instead, and isn't reported.
 */
export function reportRefusals(send: typeof fetch): typeof fetch {
  return async (input, init) => {
    const response = await send(input, init);
    if (!response.ok) void reportRefusal(response.clone(), input, init);
    return response;
  };
}

async function reportRefusal(response: Response, input: RequestInfo | URL, init?: RequestInit) {
  const request = input instanceof Request ? input : undefined;
  const reason = await response.json().catch(() => ({}));
  const { message, fingerprint } = describeRefusal(
    init?.method ?? request?.method ?? "GET",
    request?.url ?? String(input),
    response.status,
    reason ?? {},
  );
  reportError(new Error(message), { fingerprint });
}
