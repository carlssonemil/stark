// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { store, router, toast } = vi.hoisted(() => ({
  store: { syncFromSession: vi.fn(), createFromSession: vi.fn() },
  router: { replace: vi.fn(), refresh: vi.fn() },
  toast: { error: vi.fn() },
}));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("sonner", () => ({ toast }));
vi.mock("@/lib/workout/templates", () => store);

import { UserPreferencesProvider } from "@/contexts/user-preferences-context";
import { readPreferences } from "@/lib/preferences";
import type { WorkoutDetail } from "@/lib/workout/fetch-workout";
import type { Best } from "@/lib/workout/summary";
import { SummaryClient } from "./summary-client";

const set = (id: string, n: number, weight: number, reps: number) => ({
  id, setNumber: n, weight, reps, rir: n === 1 ? 2 : null, isWarmup: false, durationSeconds: null, distance: null,
  incline: null,
});
const exercise = (id: string, name: string, weight: number) => ({
  id, exerciseId: `e-${id}`, name, muscleGroup: "chest", equipment: "barbell", trackingType: "weight_reps",
  order: 0, supersetGroup: null, planned: 2, sets: [set(`${id}1`, 1, weight, 8), set(`${id}2`, 2, weight, 7)],
});
const workout = {
  id: "s1", templateId: "t1", name: "Push", status: "completed", startedAt: "2026-12-22T10:00:00Z",
  endedAt: "2026-12-22T10:52:00Z", rating: 4, note: "Slept well",
  exercises: [exercise("bench", "Bench Press", 82.5), exercise("fly", "Machine Fly", 45)],
} as WorkoutDetail;
const best = (name: string, value: number, before: number): Best => ({
  exerciseId: name, exerciseName: name, recordType: "max_weight", value, before, setId: "x",
  set: set("x", 1, value, 8),
});
const BESTS = [best("Bench Press", 82.5, 80), best("Machine Fly", 45, 40)];

beforeEach(() => {
  vi.clearAllMocks();
  // jsdom has no matchMedia. This is someone who asked for less motion.
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  store.syncFromSession.mockResolvedValue(undefined);
  store.createFromSession.mockResolvedValue(undefined);
});
afterEach(cleanup);

const open = (props: object = {}, unit = "kg") =>
  render(
    <UserPreferencesProvider value={readPreferences({ preferred_unit: unit })}>
      <SummaryClient
        workout={workout} date="Tuesday 22 December" bests={BESTS} isFirst={false} previousVolume={null}
        change={null} skipped={[]} earned={null} {...props}
      />
    </UserPreferencesProvider>,
  );
const button = (name: string | RegExp) => screen.getByRole("button", { name });
const QUESTION = "Change your Push template too?";

it("shows what you did", () => {
  open();
  expect(screen.getByRole("heading", { level: 1, name: "Heaviest bench press yet" })).toBeTruthy();
  expect(screen.getByText("52 min")).toBeTruthy();
  expect(screen.getByRole("heading", { name: "2 new bests" })).toBeTruthy();
  expect(screen.getByText("+2.5 kg")).toBeTruthy();
  expect(screen.queryByText(/2 left/)).toBeNull();
  fireEvent.click(button(/^Bench press.*2\ssets, best 82\.5\skg/));
  expect(screen.getByText(/2 left/)).toBeTruthy();
  expect(screen.getByText("Slept well")).toBeTruthy();
});

it("shows a new achievement before the summary, once", () => {
  window.history.replaceState(null, "", "/workout/summary/s1?new=1&changed=1");
  const achievement = { key: "workouts-400", kind: "workouts", value: 400, day: "2026-12-22", workoutId: "s1", story: "" };
  open({ earned: { achievement, text: "Next up is 500." } });
  expect(screen.getByRole("dialog", { name: "400 workouts" })).toBeTruthy();
  expect(screen.getByText("New achievement")).toBeTruthy();
  expect(screen.queryByText("52 min")).toBeNull();
  fireEvent.click(button("Continue"));
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.getByText("52 min")).toBeTruthy();
  expect(window.location.search).toBe("?changed=1");
});

it("says so when the image to share can't be made", async () => {
  // jsdom can't draw
  const achievement = { key: "workouts-400", kind: "workouts", value: 400, day: "2026-12-22", workoutId: "s1", story: "" };
  open({ earned: { achievement, text: "Next up is 500." } });
  fireEvent.click(button("Share"));
  await waitFor(() => expect(toast.error).toHaveBeenCalled());
  expect((button("Share") as HTMLButtonElement).disabled).toBe(false);
});

it("lists no records after the first workout", () => {
  open({ isFirst: true });
  expect(screen.queryByRole("heading", { name: /new best/i })).toBeNull();
});

it("shows lbs when you use lbs", () => {
  const { container } = open({}, "lbs");
  fireEvent.click(button(/^Bench press/));
  expect(container.textContent).not.toMatch(/kg/);
});

it("asks about the template only when the exercises changed", () => {
  open();
  expect(screen.queryByRole("heading", { name: QUESTION })).toBeNull();
  cleanup();
  open({ change: "You swapped cable fly for machine fly." });
  expect(screen.getByRole("heading", { name: QUESTION })).toBeTruthy();
  expect(screen.getByText("You swapped cable fly for machine fly.")).toBeTruthy();
});

it("leaves the template alone when you press Done", () => {
  open({ change: "You added squat." });
  fireEvent.click(button("Done"));
  expect(router.replace).toHaveBeenCalledWith("/");
  expect(store.syncFromSession).not.toHaveBeenCalled();
  expect(store.createFromSession).not.toHaveBeenCalled();
});

it("updates the template, keeping exercises you only skipped", async () => {
  open({ change: "You added squat.", skipped: ["e-plank"] });
  fireEvent.click(button("Update Push"));
  await waitFor(() => expect(screen.getByText("Push is updated")).toBeTruthy());
  expect(store.syncFromSession).toHaveBeenCalledWith("t1", "s1", ["e-plank"]);
  expect(screen.queryByRole("button", { name: "Update Push" })).toBeNull();
});

it("keeps the question open when updating the template fails", async () => {
  store.syncFromSession.mockRejectedValue(new Error("down"));
  open({ change: "You added squat." });
  fireEvent.click(button("Update Push"));
  await waitFor(() => expect(toast.error).toHaveBeenCalled());
  expect(button("Update Push")).toBeTruthy();
});

it("saves a new template under the name you give it", async () => {
  open({ change: "You added squat." });
  fireEvent.click(button("Save as a new template"));
  const save = button("Save template") as HTMLButtonElement;
  expect(save.disabled).toBe(true);
  fireEvent.change(screen.getByRole("textbox", { name: "Template name" }), { target: { value: " Push B " } });
  store.createFromSession.mockRejectedValueOnce(new Error("down"));
  fireEvent.click(save);
  await waitFor(() => expect(toast.error).toHaveBeenCalled());
  fireEvent.click(save);
  await waitFor(() => expect(screen.getByText("Saved as Push B")).toBeTruthy());
  expect(store.createFromSession).toHaveBeenCalledWith("Push B", "s1");
});
