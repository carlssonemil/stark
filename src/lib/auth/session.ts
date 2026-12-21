import { cache } from "react";
import { headers } from "next/headers";
import { auth } from "./server";

export type AuthUser = { id: string; email: string; name: string };

// Null means logged out. A failed check throws, so that an outage never looks
// like a logout.
export const getCurrentUser = cache(async (): Promise<AuthUser | null> => {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;
  const { id, email, name } = session.user;
  return { id, email, name };
});

export const getDataToken = cache(async (): Promise<string> => {
  const { token } = await auth.api.getToken({ headers: await headers() });
  return token;
});
