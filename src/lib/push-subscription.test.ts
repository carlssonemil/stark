import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { requests, reply } = vi.hoisted(() => ({
  requests: [] as { method?: string; query: string }[],
  reply: { status: 204 },
}));
vi.mock("./auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "me" }) }));
vi.mock("./db/client", async () => {
  const { NeonPostgrestClient } = await import("@neon/postgrest-js");
  const fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ method: init?.method, query: decodeURIComponent(new URL(String(url)).search) });
    return new Response(null, { status: reply.status });
  };
  return { createClient: () => new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch } } }) };
});

import { unsubscribeFromPush, unsubscribeOtherDevices } from "./push-subscription";

const device = (subscription: object | null) =>
  vi.stubGlobal("navigator", {
    serviceWorker: { getRegistration: async () => ({ pushManager: { getSubscription: async () => subscription } }) },
  });

beforeEach(() => {
  requests.length = 0;
  reply.status = 204;
});
afterEach(() => vi.unstubAllGlobals());

it("keeps alerts on this device when the others are stopped", async () => {
  device({ endpoint: "https://push.example/here" });
  await unsubscribeOtherDevices();
  expect(requests).toEqual([{ method: "DELETE", query: "?user_id=eq.me&endpoint=neq.https://push.example/here" }]);
});

it("stops all the others when this device has no alerts", async () => {
  device(null);
  await unsubscribeOtherDevices();
  expect(requests).toEqual([{ method: "DELETE", query: "?user_id=eq.me" }]);
});

it("says when the others couldn't be stopped", async () => {
  device(null);
  reply.status = 500;
  await expect(unsubscribeOtherDevices()).rejects.toBeTruthy();
});

it("never stands in the way of signing out", async () => {
  const unsubscribe = vi.fn().mockRejectedValue(new Error("down"));
  device({ unsubscribe });
  await unsubscribeFromPush();
  expect(unsubscribe).toHaveBeenCalled();
  vi.stubGlobal("navigator", {});
  await unsubscribeFromPush();
});
