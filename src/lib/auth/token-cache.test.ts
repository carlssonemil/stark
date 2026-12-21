import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createTokenCache } from "./token-cache";

const MINUTE = 60_000;

let issued = 0;
function newToken(serverAhead = 0) {
  const iat = Math.floor((Date.now() + serverAhead) / 1000);
  const payload = { n: ++issued, iat, exp: iat + 15 * 60 };
  return `h.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.s`;
}

const fetchToken = vi.fn(async () => newToken());

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-21T12:00:00Z") });
  fetchToken.mockReset();
  fetchToken.mockImplementation(async () => newToken());
});
afterEach(() => vi.useRealTimers());

describe("createTokenCache", () => {
  it("shares one fetch between simultaneous callers", async () => {
    const cache = createTokenCache(fetchToken);
    const tokens = await Promise.all([cache.getToken(), cache.getToken(), cache.getToken()]);
    expect(new Set(tokens).size).toBe(1);
    expect(fetchToken).toHaveBeenCalledTimes(1);
  });

  it("reuses the token until 60 seconds before it expires", async () => {
    const cache = createTokenCache(fetchToken);
    const first = await cache.getToken();
    vi.advanceTimersByTime(13 * MINUTE);
    expect(await cache.getToken()).toBe(first);
    vi.advanceTimersByTime(MINUTE + 1000);
    expect(await cache.getToken()).not.toBe(first);
    expect(fetchToken).toHaveBeenCalledTimes(2);
  });

  it("renews on time when the phone's clock is slow", async () => {
    fetchToken.mockImplementation(async () => newToken(5 * MINUTE));
    const cache = createTokenCache(fetchToken);
    const first = await cache.getToken();
    vi.advanceTimersByTime(14 * MINUTE + 1000);
    expect(await cache.getToken()).not.toBe(first);
  });

  it("tries again after a failed fetch", async () => {
    const cache = createTokenCache(fetchToken);
    fetchToken.mockRejectedValueOnce(new Error("offline"));
    await expect(cache.getToken()).rejects.toThrow("offline");
    await expect(cache.getToken()).resolves.toBeTruthy();
  });

  it("doesn't store a fetch that was in progress when cleared", async () => {
    const cache = createTokenCache(fetchToken);
    let answer!: (token: string) => void;
    fetchToken.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
    const pending = cache.getToken();
    cache.clear();
    const old = newToken();
    const next = await cache.getToken();
    answer(old);
    await pending;
    expect(next).not.toBe(old);
    expect(await cache.getToken()).toBe(next);
  });
});
