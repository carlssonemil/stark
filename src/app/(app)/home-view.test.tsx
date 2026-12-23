// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { start, router, toast, session, rows } = vi.hoisted(() => ({
  start: { startEmpty: vi.fn(), startTemplate: vi.fn() },
  router: { push: vi.fn() },
  toast: { error: vi.fn() },
  session: { status: "signed-in" },
  rows: { fail: false },
}));
vi.mock("@/lib/workout/start", () => start);
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/auth/browser-session", () => ({ checkSession: async () => session }));
vi.mock("@/lib/db/client", async () => {
  const { NeonPostgrestClient } = await import("@neon/postgrest-js");
  const templates = [{ id: "legs", name: "Legs", template_exercises: [{ id: "1" }], workout_sessions: [] }];
  const fetch = async () =>
    rows.fail ? Response.json({ message: "down" }, { status: 500 }) : Response.json(templates);
  return { createClient: () => new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch } } }) };
});

import { homeState, type HomeInput } from "@/lib/home";
import { HomeView } from "./home-view";

const push = {
  weekday: 2,
  template: { id: "push", name: "Push", exercises: [{ exerciseId: "bench", name: "Bench Press", supersetGroup: null, sets: 4 }] },
};
const show = (extra: Partial<HomeInput> = {}) =>
  render(
    <HomeView
      detail="Tuesday 22 December"
      state={homeState({
        today: "2026-12-22", active: null, completedToday: null, schedule: [push], sessionDays: [], templateCount: 1, ...extra,
      })}
    />,
  );
const tap = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));

beforeEach(() => {
  vi.clearAllMocks();
  session.status = "signed-in";
  rows.fail = false;
});
afterEach(cleanup);

it("starts only one workout when tapped twice", async () => {
  start.startTemplate.mockResolvedValue("s1");
  show();
  const button = screen.getByRole("button", { name: "Start workout" });
  await act(async () => {
    fireEvent.click(button);
    fireEvent.click(button);
  });
  expect(start.startTemplate).toHaveBeenCalledTimes(1);
  expect(start.startTemplate).toHaveBeenCalledWith("push", { restSeconds: 120, repTarget: 8 });
  expect(router.push).toHaveBeenCalledWith("/workout/s1");
});

it("stays on Home and says so when starting fails", async () => {
  start.startTemplate.mockRejectedValue(new Error("down"));
  show();
  await tap("Start workout");
  expect(router.push).not.toHaveBeenCalled();
  expect(toast.error).toHaveBeenCalledWith("Couldn't start the workout. Check your connection and try again.");
  await tap("Start workout");
  expect(start.startTemplate).toHaveBeenCalledTimes(2);
});

it("only asks you to log in when you're logged out", async () => {
  session.status = "signed-out";
  start.startTemplate.mockRejectedValue(new Error("no login"));
  show();
  await tap("Start workout");
  expect(router.push).toHaveBeenCalledWith("/auth/login");
});

it("starts another template, or picks exercises for an empty workout", async () => {
  start.startTemplate.mockResolvedValue("s1");
  start.startEmpty.mockResolvedValue("s2");
  show();
  await tap("Do something else");
  await tap(/^Legs/);
  expect(start.startTemplate).toHaveBeenCalledWith("legs", expect.anything());
  cleanup();

  show({ schedule: [] });
  await tap("Start workout");
  await tap("Empty workout");
  expect(router.push).toHaveBeenLastCalledWith("/workout/s2?pick=1");
});

it("goes straight to picking exercises without templates", async () => {
  start.startEmpty.mockResolvedValue("s2");
  show({ schedule: [], templateCount: 0 });
  await tap("Start workout");
  expect(router.push).toHaveBeenCalledWith("/workout/s2?pick=1");
});

it("can still start an empty workout when the templates don't load", async () => {
  rows.fail = true;
  show();
  await tap("Do something else");
  expect(screen.getByText("Couldn't load your templates.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Empty workout" })).toBeTruthy();
  rows.fail = false;
  await tap("Try again");
  expect(screen.getByText("Legs")).toBeTruthy();
});
