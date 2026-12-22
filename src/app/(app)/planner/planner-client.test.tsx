// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { toast, reply, requests } = vi.hoisted(() => ({
  toast: { error: vi.fn() },
  reply: { fail: false },
  requests: [] as { what: string; url: string; body: unknown }[],
}));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "me" }) }));
vi.mock("@/lib/db/client", async () => {
  const { NeonPostgrestClient } = await import("@neon/postgrest-js");
  const fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ what: init!.method!, url: decodeURIComponent(String(url)), body: init?.body ? JSON.parse(init.body as string) : null });
    return reply.fail ? Response.json({ message: "down" }, { status: 500 }) : Response.json([]);
  };
  return { createClient: () => new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch } } }) };
});

import { PlannerClient, type PlanTemplate } from "./planner-client";

const templates: PlanTemplate[] = [
  { id: "push", name: "Push", exercises: 5, muscles: ["chest", "triceps"] },
  { id: "pull", name: "Pull", exercises: 1, muscles: ["back"] },
];
const show = (list = templates) =>
  render(<PlannerClient templates={list} schedule={{ 1: "push" }} tired={{ 3: ["back", "legs"] }} today={2} />);
const day = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) });
const choose = async (name: string, choice: RegExp) => {
  await act(async () => void fireEvent.click(day(name)));
  await act(async () => void fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: choice })));
};

beforeEach(() => {
  reply.fail = false;
  requests.length = 0;
  vi.clearAllMocks();
});
afterEach(cleanup);

it("shows every day, and what's in each template", () => {
  show();
  expect(day("Monday").textContent).toContain("Push");
  expect(day("Tuesday").textContent).toBe("TuesdayRestToday");
  expect(screen.getByRole("link", { name: /^Push/ }).textContent).toBe("Push5\u00a0exercises, chest and triceps");
  expect(screen.getByRole("link", { name: /^Pull/ }).textContent).toBe("Pull1\u00a0exercise, back");
});

it("changes a day", async () => {
  show();
  await choose("Wednesday", /^Pull/);
  expect(day("Wednesday").textContent).toContain("Pull");
  expect(requests).toEqual([
    { what: "POST", url: expect.stringContaining("weekly_schedule"), body: { user_id: "me", day_of_week: 3, template_id: "pull" } },
  ]);
  await choose("Monday", /^Rest day/);
  expect(day("Monday").textContent).toContain("Rest");
  expect(requests[1]).toMatchObject({ what: "DELETE", url: expect.stringContaining("day_of_week=eq.1") });
});

it("puts the old workout back when changing a day fails", async () => {
  show();
  reply.fail = true;
  await choose("Monday", /^Pull/);
  await vi.waitFor(() => expect(day("Monday").textContent).toContain("Push"));
  expect(toast.error).toHaveBeenCalledWith("Couldn't change Monday. Check your connection and try again.");
});

it("says when a muscle may still be tired, only for the templates that train it", async () => {
  show();
  await act(async () => void fireEvent.click(day("Wednesday")));
  const dialog = within(screen.getByRole("dialog"));
  expect(dialog.getByRole("button", { name: /^Pull/ }).textContent).toContain("Back may still be tired");
  expect(dialog.getByRole("button", { name: /^Push/ }).textContent).toBe("Push");
});

it("leads with ready-made plans when there are no templates", () => {
  show([]);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Plan your week once");
  expect(screen.getByRole("link", { name: "Browse ready-made" }).getAttribute("href")).toBe("/planner/ready-made");
});
