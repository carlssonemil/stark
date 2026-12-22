// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { router, requests } = vi.hoisted(() => ({
  router: { refresh: vi.fn(), replace: vi.fn() },
  requests: [] as { method: string; url: string }[],
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "me" }) }));
vi.mock("@/lib/db/client", async () => {
  const { NeonPostgrestClient } = await import("@neon/postgrest-js");
  const fetch = async (url: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ method: init?.method ?? "GET", url: String(url) });
    return Response.json([]);
  };
  return { createClient: () => new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch } } }) };
});

import type { ExerciseSession, ProgressSet } from "@/lib/workout/progress";
import { useProgressStore } from "@/stores/progress-store";
import { ExerciseClient, type ExerciseAbout } from "./exercise-client";

const set = (weight: number, reps: number): ProgressSet => ({
  weight, reps, durationSeconds: null, isWarmup: false, completed: true,
});
const bench: ExerciseAbout = {
  id: "bench", name: "Bench Press", muscle_group: "chest", equipment: "barbell", tracking_type: "weight_reps",
  secondaryMuscles: ["triceps", "shoulders"], own: false,
};
const history: ExerciseSession[] = [
  { exerciseId: "bench", day: "2026-12-01", sets: [set(80, 5), set(60, 12)] },
  { exerciseId: "bench", day: "2026-12-15", sets: [set(85, 5)] },
];
const show = (extra: Partial<React.ComponentProps<typeof ExerciseClient>> = {}) =>
  act(async () =>
    void render(<ExerciseClient exercise={bench} history={history} usedIn={{ workouts: 2, templates: [] }} today="2026-12-22" {...extra} />),
  );
const tap = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;

beforeEach(() => {
  requests.length = 0;
  vi.clearAllMocks();
  useProgressStore.setState({ period: "12w" });
});
afterEach(cleanup);

it("says how it's moving, and switches between measures", async () => {
  await show();
  expect(heading()).toBe("Bench press is up 5.9\u00a0kg in 12\u00a0weeks.");
  await tap("Heaviest");
  expect(heading()).toBe("Your heaviest bench press is up 5\u00a0kg in 12\u00a0weeks.");
  expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toContain("85\u00a0kg");
});

it("shows your bests and what it trains", async () => {
  await show();
  expect(screen.getByText("12 at 60 kg")).toBeTruthy();
  expect(screen.getByText("Chest, also triceps and shoulders")).toBeTruthy();
});

it("shows an exercise you've never done without empty charts", async () => {
  await show({ history: [], usedIn: { workouts: 0, templates: [] } });
  expect(heading()).toBe("You haven't done bench press yet.");
  expect(screen.queryByRole("slider")).toBeNull();
  expect(screen.queryByText("Your bests")).toBeNull();
  expect(screen.queryByText("Recent workouts")).toBeNull();
});

it("says so when it's been a while", async () => {
  await show({ today: "2027-12-22" });
  expect(heading()).toBe("No bench press in the last 12\u00a0weeks.");
  expect(screen.queryByRole("slider")).toBeNull();
  expect(screen.getByText("Your bests")).toBeTruthy();
});

it("still lets you edit and delete your own exercises, but not the built-in ones", async () => {
  await show();
  expect(screen.queryByRole("button", { name: "Edit exercise" })).toBeNull();
  expect(screen.queryByRole("button", { name: "Delete exercise" })).toBeNull();
  cleanup();

  await show({ exercise: { ...bench, own: true }, history: [], usedIn: { workouts: 0, templates: [] } });
  expect(screen.getByRole("button", { name: "Edit exercise" })).toBeTruthy();
  await tap("Delete exercise");
  await tap("Delete");
  expect(requests.filter((r) => r.method === "DELETE")).toEqual([
    { method: "DELETE", url: expect.stringContaining("exercises?id=eq.bench") },
  ]);
  expect(router.replace).toHaveBeenCalledWith("/exercises");
});

it("says why an exercise in use can't be deleted", async () => {
  await show({ exercise: { ...bench, own: true }, usedIn: { workouts: 2, templates: ["Push"] } });
  await tap("Delete exercise");
  expect(screen.getByRole("dialog").textContent).toContain("It's part of 2 workouts and your Push template");
  expect(screen.queryByRole("button", { name: "Delete" })).toBeNull();
});
