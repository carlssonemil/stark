// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { toast, reply, requests, theme, signOut, revokeOtherSessions, subscribe, push } = vi.hoisted(() => ({
  toast: Object.assign(vi.fn(), { error: vi.fn() }),
  revokeOtherSessions: vi.fn(),
  push: { unsubscribeFromPush: vi.fn(), unsubscribeOtherDevices: vi.fn() },
  reply: { fail: false },
  requests: [] as { url: string; body: unknown }[],
  theme: { setTheme: vi.fn(), theme: "dark" },
  signOut: vi.fn(),
  subscribe: vi.fn(),
}));
vi.mock("sonner", () => ({ toast }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next-themes", () => ({ useTheme: () => theme }));
vi.mock("@/lib/auth/client", () => ({ authClient: { signOut, revokeOtherSessions } }));
vi.mock("@/lib/push-subscription", () => ({ subscribeToPush: subscribe, ...push }));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "me" }), clearBrowserSession: vi.fn() }));
vi.mock("@/lib/db/client", async () => {
  const { NeonPostgrestClient } = await import("@neon/postgrest-js");
  const fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(url), body: JSON.parse(init!.body as string) });
    return reply.fail ? Response.json({ message: "down" }, { status: 500 }) : Response.json([]);
  };
  return { createClient: () => new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch } } }) };
});

import { UserPreferencesProvider } from "@/contexts/user-preferences-context";
import { readPreferences } from "@/lib/preferences";
import { SettingsClient } from "./settings-client";

const show = (preferences: object = {}) =>
  render(
    <UserPreferencesProvider value={readPreferences({ preferences })}>
      <SettingsClient name="Alex" email="alex@example.com" />
    </UserPreferencesProvider>,
  );
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const click = (element: HTMLElement) => act(async () => void fireEvent.click(element));
const alerts = () => screen.getByRole("switch", { name: /Alert when rest is over/ });

const phone = (permission: NotificationPermission, answer = permission) => {
  const requestPermission = vi.fn(async () => {
    vi.stubGlobal("Notification", { permission: answer, requestPermission });
    return answer;
  });
  vi.stubGlobal("Notification", { permission, requestPermission });
  return requestPermission;
};

beforeEach(() => {
  reply.fail = false;
  requests.length = 0;
  vi.clearAllMocks();
  phone("granted");
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

it("keeps a rest length that isn't a preset", async () => {
  show({ default_rest_seconds: 75 });
  expect(button(/^Rest between sets/).textContent).toContain("1:15");
  await click(button(/^Rest between sets/));
  const choices = within(screen.getByRole("dialog")).getAllByRole("button", { pressed: false });
  expect(choices.map((c) => c.textContent)).toEqual(["0:45", "1:00", "1:30", "2:00", "3:00", "5:00"]);
  expect(requests).toEqual([]);
});

it("saves a new value", async () => {
  show();
  await click(button(/^Rest between sets/));
  await click(button("1:30"));
  expect(button(/^Rest between sets/).textContent).toContain("1:30");
  expect(requests).toEqual([
    { url: expect.stringContaining("set_profile_preference"), body: { p_key: "default_rest_seconds", p_value: 90 } },
  ]);
  await click(button("lbs"));
  expect(requests[1]).toEqual({ url: expect.stringContaining("profiles"), body: { preferred_unit: "lbs" } });
});

it("puts the old value back when saving fails", async () => {
  show();
  reply.fail = true;
  await click(button("lbs"));
  await vi.waitFor(() => expect(button("kg").getAttribute("aria-pressed")).toBe("true"));
  expect(toast.error).toHaveBeenCalled();
});

it("follows the phone with Auto", async () => {
  show();
  expect(button("Dark").getAttribute("aria-pressed")).toBe("true");
  await click(button("Auto"));
  expect(theme.setTheme).toHaveBeenCalledWith("system");
});

it("explains the rule with your number", () => {
  show({ progression_rep_target: 12 });
  expect(screen.getByText("Reach 12 reps on your last set and the weight goes up next time.")).toBeTruthy();
});

it("says how to turn alerts on when they're blocked", () => {
  phone("denied");
  show();
  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.getByText(/^Blocked\. Allow notifications/)).toBeTruthy();
});

it("says what's needed when alerts aren't supported", () => {
  vi.stubGlobal("Notification", undefined);
  show();
  expect(screen.queryByRole("switch")).toBeNull();
  expect(screen.getByText(/Home Screen/)).toBeTruthy();
});

it("asks for permission when alerts are turned on", async () => {
  const requestPermission = phone("default", "granted");
  show();
  expect(alerts().getAttribute("aria-checked")).toBe("false");
  await click(alerts());
  expect(requestPermission).toHaveBeenCalled();
  expect(subscribe).toHaveBeenCalled();
  expect(alerts().getAttribute("aria-checked")).toBe("true");
});

it("turns alerts off without touching the permission", async () => {
  show();
  await click(alerts());
  expect(alerts().getAttribute("aria-checked")).toBe("false");
  expect(requests).toEqual([
    { url: expect.stringContaining("set_profile_preference"), body: { p_key: "rest_alerts", p_value: false } },
  ]);
});

it("changes your name", async () => {
  show();
  await click(button(/^Name/));
  fireEvent.change(screen.getByRole("textbox", { name: "Name" }), { target: { value: " Kim " } });
  await click(button("Save name"));
  expect(requests).toEqual([{ url: expect.stringContaining("profiles"), body: { display_name: "Kim" } }]);
  expect(button(/^Name/).textContent).toContain("Kim");
});

it.each([
  [200, "/auth/login?deleted"],
  [401, "/auth/login"], // already gone, or signed out elsewhere
])("deletes the account only after you confirm (%i)", async (status, address) => {
  const request = vi.fn(async () => Response.json({}, { status }));
  const assign = vi.fn();
  vi.stubGlobal("fetch", request);
  vi.stubGlobal("location", { assign });
  show();
  await click(button("Delete account"));
  expect(request).not.toHaveBeenCalled();
  await click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete account" }));
  expect(request).toHaveBeenCalledWith("/api/account", { method: "DELETE" });
  expect(assign).toHaveBeenCalledWith(address);
});

it("says so when the account couldn't be deleted", async () => {
  const assign = vi.fn();
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({}, { status: 500 })));
  vi.stubGlobal("location", { assign });
  show();
  await click(button("Delete account"));
  await click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete account" }));
  expect(screen.getByRole("alert").textContent).toContain("That didn't work");
  expect(assign).not.toHaveBeenCalled();
});

it("signs out only after you confirm", async () => {
  signOut.mockResolvedValue({ error: { message: "down" } });
  show();
  await click(button("Sign out"));
  expect(signOut).not.toHaveBeenCalled();
  await click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sign out" }));
  expect(signOut).toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toContain("Couldn't sign out");
  expect(push.unsubscribeFromPush).not.toHaveBeenCalled();
});

it("stops alerts on this device when you sign out", async () => {
  const assign = vi.fn();
  vi.stubGlobal("location", { assign });
  signOut.mockResolvedValue({ error: null });
  show();
  await click(button("Sign out"));
  await click(within(screen.getByRole("dialog")).getByRole("button", { name: "Sign out" }));
  expect(push.unsubscribeFromPush).toHaveBeenCalled();
  expect(assign).toHaveBeenCalledWith("/auth/login");
});

it("signs out other devices, and can try again after a failure", async () => {
  revokeOtherSessions.mockResolvedValueOnce({ error: { message: "down" } }).mockResolvedValue({ error: null });
  show();
  await click(button("Sign out other devices"));
  expect(revokeOtherSessions).not.toHaveBeenCalled();
  await click(button("Sign out others"));
  expect(screen.getByRole("alert").textContent).toContain("Couldn't sign out");
  expect(push.unsubscribeOtherDevices).not.toHaveBeenCalled();
  await click(button("Sign out others"));
  expect(push.unsubscribeOtherDevices).toHaveBeenCalled();
  expect(toast).toHaveBeenCalledWith("Your other devices are signed out");
  expect(signOut).not.toHaveBeenCalled();
});
