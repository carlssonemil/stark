import { beforeEach, describe, expect, it, vi } from "vitest";

const { getSession, getToken } = vi.hoisted(() => ({
  getSession: vi.fn(),
  getToken: vi.fn(),
}));

vi.mock("./server", () => ({ auth: { api: { getSession, getToken } } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ cookie: "a=b" }) }));

import { getCurrentUser, getDataToken } from "./session";

beforeEach(() => {
  getSession.mockReset();
  getToken.mockReset();
});

describe("getCurrentUser", () => {
  it("returns null when there is no session", async () => {
    getSession.mockResolvedValue(null);
    expect(await getCurrentUser()).toBeNull();
  });

  it("throws instead of returning null when the check fails", async () => {
    getSession.mockRejectedValue(new Error("database unavailable"));
    await expect(getCurrentUser()).rejects.toThrow("database unavailable");
  });

  it("returns only the id, email and name", async () => {
    getSession.mockResolvedValue({
      session: { token: "secret" },
      user: { id: "1", email: "a@example.com", name: "A", emailVerified: true },
    });
    expect(await getCurrentUser()).toEqual({ id: "1", email: "a@example.com", name: "A" });
  });
});

describe("getDataToken", () => {
  it("returns the token for the current request", async () => {
    getToken.mockResolvedValue({ token: "jwt" });
    expect(await getDataToken()).toBe("jwt");
    expect(getToken.mock.calls[0][0].headers.get("cookie")).toBe("a=b");
  });
});
