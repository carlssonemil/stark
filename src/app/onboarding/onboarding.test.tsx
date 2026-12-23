// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { router, reply, requests, session, subscribe } = vi.hoisted(() => ({
  router: { replace: vi.fn() },
  reply: { fail: "" },
  requests: [] as { table: string; body: Record<string, unknown> }[],
  session: { check: {} as object },
  subscribe: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/push-subscription", () => ({ subscribeToPush: subscribe }));
vi.mock("@/lib/auth/browser-session", () => ({ checkSession: async () => session.check }));
vi.mock("@/lib/db/client", async () => {
  const { NeonPostgrestClient } = await import("@neon/postgrest-js");
  const fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
    const table = new URL(String(url)).pathname.split("/").pop()!;
    requests.push({ table, body: JSON.parse(init!.body as string) });
    return reply.fail === table ? Response.json({ message: "down" }, { status: 500 }) : Response.json([]);
  };
  return { createClient: () => new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch } } }) };
});

import { defaultName, Setup } from "./setup";

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const press = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const heading = () => screen.getByRole("heading", { level: 1 }).textContent!.replaceAll("\u00a0", " ");
const phone = (userAgent: string, permission?: NotificationPermission) => {
  vi.stubGlobal("Notification", permission && { permission, requestPermission: vi.fn(async () => "granted") });
  vi.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
};

beforeEach(() => {
  reply.fail = "";
  requests.length = 0;
  vi.clearAllMocks();
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  session.check = { status: "signed-in", user: { id: "me", email: "alex.berg@example.com", name: "Alex Berg" } };
  phone("Mozilla/5.0 (Macintosh) Chrome/143.0.0.0 Safari/537.36");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it("uses the name from Google", () => {
  expect(defaultName({ name: "Alex Berg", email: "a@example.com" })).toBe("Alex Berg");
  expect(defaultName({ name: "", email: "alex.berg@example.com" })).toBe("Alex Berg");
});

it("saves your units and weight", async () => {
  render(<Setup />);
  await press("lbs");
  await press("mi");
  await press("Continue");
  fireEvent.change(screen.getByRole("textbox", { name: "body weight" }), { target: { value: "181.5" } });
  await press("Continue");
  expect(requests).toEqual([
    { table: "profiles", body: { id: "me", display_name: "Alex Berg", preferred_unit: "lbs", preferred_distance_unit: "mi", onboarded: true } },
    { table: "body_weight_logs", body: { user_id: "me", weight: 181.5 } },
  ]);
});

it("says what you agree to before anything is saved", () => {
  render(<Setup />);
  expect(screen.getByText(/^By continuing, you agree/)).toBeTruthy();
  expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/terms", "/privacy"]);
  expect(requests).toEqual([]);
});

it("doesn't lose answers when saving fails", async () => {
  render(<Setup />);
  await press("lbs");
  await press("Continue");
  fireEvent.change(screen.getByRole("textbox", { name: "body weight" }), { target: { value: "181.5" } });
  reply.fail = "profiles";
  await press("Continue");
  expect(screen.getByRole("alert").textContent).toContain("Couldn't save");
  expect((screen.getByRole("textbox", { name: "body weight" }) as HTMLInputElement).value).toBe("181.5");
  expect(router.replace).not.toHaveBeenCalled();
  reply.fail = "";
  await press("Continue");
  expect(requests.at(-2)!.body.preferred_unit).toBe("lbs");
  expect(router.replace).toHaveBeenCalledWith("/");
});

it("moves on without a weight", async () => {
  render(<Setup />);
  await press("Continue");
  await press("Skip");
  expect(requests.map((r) => r.table)).toEqual(["profiles"]);
  expect(router.replace).toHaveBeenCalledWith("/");
});

it("never sends you to login during an outage", async () => {
  session.check = { status: "unavailable" };
  render(<Setup />);
  await press("Continue");
  await press("Skip");
  expect(router.replace).not.toHaveBeenCalled();
  expect(screen.getByRole("alert")).toBeTruthy();

  session.check = { status: "signed-out" };
  await press("Skip");
  expect(router.replace).toHaveBeenCalledWith("/auth/login");
});

it("shows the Home Screen steps, then asks about alerts", async () => {
  phone(IPHONE, "default");
  render(<Setup />);
  await press("Continue");
  await press("Skip");
  expect(heading()).toBe("Put Stark on your Home Screen");
  expect(screen.getByText("Tap the dots by the address")).toBeTruthy();
  await press("Not now");
  expect(heading()).toBe("Know when rest is over");
  await press("Turn on alerts");
  expect(subscribe).toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith("/");
});

it.each([["already allowed", "granted"], ["blocked", "denied"], ["not supported", undefined]] as const)(
  "skips alerts when they're %s",
  async (_, permission) => {
    phone(IPHONE, permission);
    render(<Setup />);
    await press("Continue");
    await press("Skip");
    await press("Not now");
    expect(router.replace).toHaveBeenCalledWith("/");
  },
);

it("uses the browser's own question when there is one", async () => {
  phone("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36");
  const prompt = vi.fn(async () => {});
  window.__installPrompt = Object.assign(new Event("beforeinstallprompt"), { prompt, userChoice: Promise.resolve({ outcome: "accepted" as const }) });
  render(<Setup />);
  await press("Continue");
  await press("Skip");
  await press("Install");
  expect(prompt).toHaveBeenCalled();
  expect(router.replace).toHaveBeenCalledWith("/");
});
