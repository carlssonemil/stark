// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { router, save } = vi.hoisted(() => ({ router: { replace: vi.fn(), refresh: vi.fn() }, save: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "me" }) }));
vi.mock("@/lib/db/client", () => ({ createClient: () => "db" }));
vi.mock("@/lib/workout/save-workout", () => ({ saveWorkout: save }));

import type { FinishedSetDetail, WorkoutDetail } from "@/lib/workout/fetch-workout";
import type { TrackingType } from "@/stores/workout-store";
import { EditClient } from "./edit-client";

const set = (id: string, extra: Partial<FinishedSetDetail> = {}): FinishedSetDetail => ({
  id, setNumber: 1, weight: 80, reps: 8, rir: 2, isWarmup: false, durationSeconds: null, distance: null, incline: null, ...extra,
});
const exercise = (id: string, name: string, sets: FinishedSetDetail[], trackingType: TrackingType = "weight_reps") => ({
  id, exerciseId: `ex-${id}`, name, muscleGroup: "chest", equipment: "barbell", trackingType, order: 0,
  supersetGroup: null, planned: sets.length, sets,
});
const workout: WorkoutDetail = {
  id: "w1", templateId: null, name: "Push", status: "completed", rating: null, note: null,
  startedAt: "2026-12-21T16:30:20.000Z", endedAt: "2026-12-21T17:22:20.000Z",
  exercises: [
    exercise("a", "Bench Press", [set("a1"), set("a2", { setNumber: 2 })]),
    exercise("p", "Plank", [set("p1", { weight: 0, reps: 0, durationSeconds: 65 })], "duration"),
    exercise("t", "Treadmill", [set("t1", { weight: 20.411656, reps: 0, durationSeconds: 600.4, distance: 1609.344, incline: 0 })], "cardio"),
  ],
};
const field = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(field(label), { target: { value } });
const tap = (name: string) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
/** Leaving first takes back a step in the browser's history, which isn't instant. */
const leaves = () => vi.waitFor(() => expect(router.replace).toHaveBeenCalledWith("/history/w1"));
const saved = () => save.mock.calls[0][1] as WorkoutDetail;

beforeEach(() => {
  vi.clearAllMocks();
  save.mockResolvedValue(undefined);
  render(<EditClient workout={workout} timeZone="Europe/Stockholm" now="2026-12-22T12:00" />);
});
afterEach(cleanup);

it("saves changed, added and removed sets", async () => {
  type("Bench press, set 1, kg", "82,5");
  await tap("Remove set 2 of bench press");
  await tap("Add set to bench press");
  type("Bench press, set 2, reps", "6");
  type("Plank, set 1, time", "1:20");
  await tap("Save changes");
  const [bench, plank] = saved().exercises;
  expect(bench.sets).toHaveLength(2);
  expect(bench.sets[0]).toMatchObject({ id: "a1", weight: 82.5, reps: 8, rir: 2 });
  // A new set starts from the one before it, but nobody said how many were left
  expect(bench.sets[1]).toMatchObject({ weight: 82.5, reps: 6, rir: null });
  expect(bench.sets[1].id).not.toBe("a2");
  expect(plank.sets[0].durationSeconds).toBe(80);
  expect(saved()).toMatchObject({ startedAt: workout.startedAt, endedAt: workout.endedAt });
  await leaves();
});

it("leaves values you didn't touch exactly as they were", async () => {
  type("Treadmill, set 1, time", "11:00");
  await tap("Save changes");
  expect(saved().exercises[2].sets[0]).toMatchObject({ weight: 20.411656, durationSeconds: 660, distance: 1609.344, incline: 0 });
});

it("moves the end along with the start, and changes how long it took", async () => {
  expect(field("Started").value).toBe("2026-12-21T17:30");
  type("Started", "2026-12-20T18:00");
  type("Minutes", "40");
  await tap("Save changes");
  expect(saved()).toMatchObject({ startedAt: "2026-12-20T17:00:00.000Z", endedAt: "2026-12-20T17:40:00.000Z" });
});

it("points out what's missing instead of saving it", async () => {
  type("Bench press, set 1, reps", "");
  type("Started", "2026-12-23T18:00");
  await tap("Save changes");
  expect(save).not.toHaveBeenCalled();
  expect(field("Bench press, set 1, reps").getAttribute("aria-invalid")).toBe("true");
  expect(field("Started").getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByRole("alert").textContent).toBe("Check the marked fields.");
});

it("asks before leaving with unsaved changes", async () => {
  type("Bench press, set 1, kg", "90");
  await tap("Cancel");
  expect(router.replace).not.toHaveBeenCalled();
  await tap("Keep editing");
  expect(field("Bench press, set 1, kg").value).toBe("90");
  await tap("Cancel");
  await tap("Leave without saving");
  await leaves();
});

it("leaves right away when nothing changed", async () => {
  type("Bench press, set 1, kg", "90");
  type("Bench press, set 1, kg", "80");
  await tap("Cancel");
  await leaves();
});

it("keeps your edits when saving fails", async () => {
  save.mockRejectedValueOnce(new Error("down"));
  type("Bench press, set 1, kg", "90");
  await tap("Save changes");
  expect(screen.getByRole("alert").textContent).toContain("Couldn't save");
  expect(field("Bench press, set 1, kg").value).toBe("90");
  expect(router.replace).not.toHaveBeenCalled();
  await tap("Save changes");
  expect(save).toHaveBeenCalledTimes(2);
});

it("asks before removing an exercise, and needs at least one set", async () => {
  await tap("Remove exercise bench press");
  await act(async () => void fireEvent.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Remove exercise" })));
  expect(screen.queryByText("Bench press")).toBeNull();
  await tap("Remove set 1 of plank");
  await tap("Remove set 1 of treadmill");
  await tap("Save changes");
  expect(save).not.toHaveBeenCalled();
  expect(screen.getByRole("alert").textContent).toContain("at least one set");
});
