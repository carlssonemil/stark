import { describe, expect, it } from "vitest";
import { auth } from "./server";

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
