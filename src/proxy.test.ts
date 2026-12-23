import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "./proxy";

async function visit(path: string, cookie?: string) {
  const request = new NextRequest(`https://stark.emca.app${path}`, {
    headers: cookie ? { cookie } : {},
  });
  const location = (await proxy(request)).headers.get("location");
  return location && new URL(location).pathname;
}

describe("proxy", () => {
  it("sends people without a session cookie to login", async () => {
    expect(await visit("/")).toBe("/auth/login");
    expect(await visit("/workout/1")).toBe("/auth/login");
  });

  it.each(["/auth/login", "/about", "/privacy", "/terms", "/api/push/send", "/api/auth/jwks"])("lets anyone reach %s", async (path) => {
    expect(await visit(path)).toBeNull();
  });

  // Browsers ask for the manifest without cookies, and can't install the app without it.
  it.each(["/manifest.webmanifest", "/sw.js", "/offline.html", "/icon.svg"])("never sees %s", (path) => {
    expect(path).not.toMatch(new RegExp(`^${config.matcher[0]}$`));
    expect("/history").toMatch(new RegExp(`^${config.matcher[0]}$`));
  });

  it.each(["better-auth.session_token", "__Secure-better-auth.session_token"])(
    "lets %s through everywhere, including login",
    async (name) => {
      expect(await visit("/", `${name}=x`)).toBeNull();
      expect(await visit("/auth/login", `${name}=x`)).toBeNull();
    },
  );
});
