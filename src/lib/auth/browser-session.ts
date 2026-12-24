import { setReportedUser } from "../monitoring/browser";
import type { AuthUser } from "./session";
import { createTokenCache } from "./token-cache";

export type SessionCheck =
  | { status: "signed-in"; user: AuthUser }
  | { status: "signed-out" }
  | { status: "unavailable" };

let currentUser: AuthUser | null = null;
let generation = 0;

const tokens = createTokenCache(async () => {
  const response = await fetch("/api/auth/token");
  // Better Auth also answers 401 when its database is down, so this only
  // fails the query. It never means logged out.
  if (!response.ok) throw new Error(`Couldn't get a database token (${response.status})`);
  return (await response.json()).token;
});

// Asks the server and renews the login if it's due. Only POST renews.
export async function checkSession(): Promise<SessionCheck> {
  try {
    const response = await fetch("/api/auth/get-session?disableCookieCache=true", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    });
    if (response.status !== 200) return { status: "unavailable" };
    const session = await response.json();
    if (session === null) return { status: "signed-out" };
    const { id, email, name } = session.user;
    setReportedUser(id);
    return { status: "signed-in", user: { id, email, name } };
  } catch {
    return { status: "unavailable" };
  }
}

export async function getCurrentUser(): Promise<AuthUser | null> {
  if (currentUser) return currentUser;
  const startedIn = generation;
  const check = await checkSession();
  if (check.status !== "signed-in") return null;
  if (startedIn === generation) currentUser = check.user;
  return check.user;
}

export function getBrowserToken(): Promise<string> {
  return tokens.getToken();
}

export function clearBrowserSession() {
  generation++;
  currentUser = null;
  setReportedUser(undefined);
  tokens.clear();
}
