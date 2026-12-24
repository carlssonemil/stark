import { describe, expect, it, vi } from "vitest";
import { pool } from "../db/pool";
import { auth } from "./server";

describe("getSession", () => {
  it("doesn't touch the database for someone without a login", async () => {
    const connect = vi.spyOn(pool, "connect").mockRejectedValue(new Error("no database") as never);
    expect(await auth.api.getSession({ headers: new Headers() })).toBeNull();
    expect(connect).not.toHaveBeenCalled();
  });
});

describe("a lost idle database connection", () => {
  it("doesn't crash the server", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => pool.emit("error", new Error("terminated"), {} as never)).not.toThrow();
  });
});

describe("an expired Google login", () => {
  it("returns to the login page", async () => {
    vi.spyOn(pool, "connect").mockRejectedValue(new Error("no database") as never);
    const response = await auth.handler(
      new Request("http://localhost:3000/api/auth/callback/google?error=access_denied"),
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toMatch(/^\/auth\/login\?error=/);
  });
});

describe("changing your name or picture", () => {
  it("isn't possible, because it has no size limit", async () => {
    const response = await auth.handler(
      new Request("http://localhost:3000/api/auth/update-user", { method: "POST", body: "{}" }),
    );
    expect(response.status).toBe(404);
  });
});

describe("auth options", () => {
  const { options } = auth;

  it("keeps people logged in for a year, renewed daily and only by POST", () => {
    expect(options.session?.expiresIn).toBe(31536000);
    expect(options.session?.updateAge).toBe(86400);
    expect(options.session?.deferSessionRefresh).toBe(true);
  });

  it("counts rate limits in the database", () => {
    expect(options.rateLimit?.storage).toBe("database");
  });

  it("only allows Google, without trusting it to link accounts", () => {
    expect(Object.keys(options.socialProviders ?? {})).toEqual(["google"]);
    expect("emailAndPassword" in options).toBe(false);
    expect("account" in options).toBe(false);
  });
});
