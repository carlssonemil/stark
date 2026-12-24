import { betterAuth } from "better-auth";
import { nextCookies } from "better-auth/next-js";
import { jwt } from "better-auth/plugins";
import { PostgresDialect } from "kysely";
import { pool } from "../db/pool";
import { reportServerError } from "../monitoring/server";

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL,
  database: {
    dialect: new PostgresDialect({ pool }),
    type: "postgres",
    schemaName: "better_auth",
  },
  advanced: {
    database: {
      generateId: "uuid",
      // This check would query, and wake, the database on every cold start,
      // even when the login is cached. Migrations keep the tables in step.
      validateSchema: false,
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 365,
    updateAge: 60 * 60 * 24,
    // GET never renews; only POST /get-session does. Server-rendered pages
    // can't save cookies, so a renewal there would be lost.
    deferSessionRefresh: true,
    cookieCache: { enabled: true, maxAge: 5 * 60 },
  },
  socialProviders: {
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
    },
  },
  // Stark doesn't use it, and it would save a name or picture of any size.
  disabledPaths: ["/update-user"],
  // For expired or repeated login attempts, where the errorCallbackURL is unknown.
  onAPIError: { errorURL: "/auth/login" },
  logger: {
    // Better Auth answers most failures itself, so neither Next.js nor
    // `onAPIError.onError` sees them. It does log them all.
    log: (level, message, ...details) => {
      if (level !== "error") return console.warn("[auth]", message, ...details);
      reportServerError("auth", details.find((detail) => detail instanceof Error) ?? new Error(message));
    },
  },
  rateLimit: { storage: "database" }, // in-memory counts don't work on serverless
  plugins: [
    // The Data API reads the user from `sub` and the database role from `role`.
    jwt({
      jwt: { expirationTime: "15m", definePayload: () => ({ role: "authenticated" }) },
      // Otherwise every login check signs a token, which reads the database.
      disableSettingJwtHeader: true,
    }),
    nextCookies(), // must be last
  ],
});
