import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkSession,
  clearBrowserSession,
  getBrowserToken,
  getCurrentUser,
} from "./browser-session";

const user = { id: "1", email: "a@example.com", name: "A" };
const signedIn = () => Response.json({ session: { id: "s" }, user: { ...user, image: null } });
const signedOut = () => Response.json(null);

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

function jwt(name: string) {
  const iat = Math.floor(Date.now() / 1000);
  const payload = { name, iat, exp: iat + 15 * 60 };
  return `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;
}

beforeEach(() => {
  fetchMock.mockReset();
  clearBrowserSession();
});

describe("checkSession", () => {
  it("renews with a POST that skips the cache", async () => {
    fetchMock.mockResolvedValue(signedIn());
    await checkSession();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/auth/get-session?disableCookieCache=true",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("reports the signed-in user", async () => {
    fetchMock.mockResolvedValue(signedIn());
    expect(await checkSession()).toEqual({ status: "signed-in", user });
  });

  it("treats only a successful empty answer as signed out", async () => {
    fetchMock.mockResolvedValue(signedOut());
    expect(await checkSession()).toEqual({ status: "signed-out" });
  });

  it.each([500, 401, 429])("treats a %i as unavailable", async (status) => {
    fetchMock.mockResolvedValue(Response.json(null, { status }));
    expect(await checkSession()).toEqual({ status: "unavailable" });
  });

  it("treats bad JSON and network errors as unavailable", async () => {
    fetchMock.mockResolvedValueOnce(new Response("<html>"));
    expect(await checkSession()).toEqual({ status: "unavailable" });
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await checkSession()).toEqual({ status: "unavailable" });
  });
});

describe("getCurrentUser", () => {
  it("remembers the user after the first successful check", async () => {
    fetchMock.mockImplementation(async () => signedIn());
    expect(await getCurrentUser()).toEqual(user);
    expect(await getCurrentUser()).toEqual(user);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("returns null without remembering it when signed out or unavailable", async () => {
    fetchMock.mockResolvedValueOnce(signedOut());
    expect(await getCurrentUser()).toBeNull();
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await getCurrentUser()).toBeNull();
    fetchMock.mockResolvedValueOnce(signedIn());
    expect(await getCurrentUser()).toEqual(user);
  });

  it("asks again after the session is cleared", async () => {
    fetchMock.mockImplementation(async () => signedIn());
    await getCurrentUser();
    clearBrowserSession();
    await getCurrentUser();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("doesn't remember a check that was in progress when the session was cleared", async () => {
    let answer!: (response: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));
    const pending = getCurrentUser();
    clearBrowserSession();
    answer(signedIn());
    await pending;
    fetchMock.mockResolvedValueOnce(signedOut());
    expect(await getCurrentUser()).toBeNull();
  });
});

describe("getBrowserToken", () => {
  it("fetches a token once and reuses it until cleared", async () => {
    const first = jwt("first");
    const second = jwt("second");
    fetchMock.mockResolvedValueOnce(Response.json({ token: first }));
    expect(await getBrowserToken()).toBe(first);
    expect(await getBrowserToken()).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    clearBrowserSession();
    fetchMock.mockResolvedValueOnce(Response.json({ token: second }));
    expect(await getBrowserToken()).toBe(second);
  });

  it("fails without signing out on a 401", async () => {
    fetchMock.mockResolvedValueOnce(Response.json(null, { status: 401 }));
    await expect(getBrowserToken()).rejects.toThrow("401");
  });
});
