import { NeonPostgrestClient } from "@neon/postgrest-js";
import { beforeEach, expect, it, vi } from "vitest";
import type { FinishedSetDetail, WorkoutDetail, WorkoutDetailExercise } from "./fetch-workout";
import { deleteWorkout, saveWorkout } from "./save-workout";

const fetchMock = vi.fn();
const db = new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch: fetchMock } } });
/** "POST sets", in the order they were sent. */
const requests = () =>
  fetchMock.mock.calls.map(([url, init]) => ({
    what: `${init.method} ${new URL(url).pathname.split("/").pop()}`,
    query: decodeURIComponent(new URL(url).search),
    body: init.body ? JSON.parse(init.body) : null,
  }));
const sent = (what: string) => requests().filter((r) => r.what === what);

const set = (id: string, setNumber: number, extra: Partial<FinishedSetDetail> = {}): FinishedSetDetail => ({
  id, setNumber, weight: 100, reps: 5, rir: null, isWarmup: false, durationSeconds: null, distance: null, incline: null, ...extra,
});
const exercise = (id: string, sets: FinishedSetDetail[], order = 0): WorkoutDetailExercise => ({
  id, exerciseId: `ex-${id}`, name: id, muscleGroup: "legs", equipment: "barbell", trackingType: "weight_reps",
  order, supersetGroup: null, planned: sets.length, sets,
});
const before: WorkoutDetail = {
  id: "w1", templateId: null, name: null, status: "completed", rating: null, note: null,
  startedAt: "2026-12-21T17:00:00.000Z", endedAt: "2026-12-21T18:00:00.000Z",
  exercises: [exercise("a", [set("a1", 1), set("a2", 2), set("a3", 3)]), exercise("b", [set("b1", 1)], 1)],
};

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => Response.json([]));
});

const edited: WorkoutDetail = {
  ...before,
  exercises: [
    exercise("a", [set("a1", 1, { weight: 110 }), set("a3", 3), set("a4", 4)]),
    exercise("c", [set("c1", 1)], 2),
  ],
};

it("adds and updates before it deletes", async () => {
  await saveWorkout(before, edited, "u1", db);
  const writes = requests().map((r) => r.what).filter((w) => !w.startsWith("GET") && !w.endsWith("personal_records"));
  expect(writes.filter((w) => w.startsWith("DELETE")).length).toBe(2);
  expect(writes.slice(-2).every((w) => w.startsWith("DELETE"))).toBe(true);
  expect(writes.indexOf("POST session_exercises")).toBeLessThan(writes.indexOf("POST sets"));
  expect(sent("DELETE sets")[0].query).toContain("id=in.(a2)");
  expect(sent("DELETE session_exercises")[0].query).toContain("id=in.(b)");
});

it("marks added sets as finished, and numbers the rest again", async () => {
  await saveWorkout(before, edited, "u1", db);
  expect(sent("POST sets")[0].body).toEqual([
    expect.objectContaining({ id: "a4", session_exercise_id: "a", set_number: 3, completed_at: before.endedAt }),
    expect.objectContaining({ id: "c1", session_exercise_id: "c", set_number: 1 }),
  ]);
  expect(sent("PATCH sets").map((r) => [r.query, r.body])).toEqual([
    ["?id=eq.a1", expect.objectContaining({ weight: 110, set_number: 1 })],
    ["?id=eq.a3", expect.objectContaining({ set_number: 2 })],
  ]);
});

it("deletes nothing when something before that fails", async () => {
  fetchMock.mockImplementation(async (_, init) =>
    init.method === "PATCH" ? Response.json({ message: "down" }, { status: 500 }) : Response.json([]),
  );
  await expect(saveWorkout(before, edited, "u1", db)).rejects.toBeTruthy();
  expect(requests().filter((r) => r.what.startsWith("DELETE"))).toEqual([]);
});

it("updates the total and the records after an edit", async () => {
  await saveWorkout(before, edited, "u1", db);
  expect(sent("PATCH workout_sessions")[0].body).toMatchObject({ total_volume: 550 + 500 + 500 + 500 });
  const checked = sent("GET sets").map((r) => r.query.match(/exercise_id=eq\.([\w-]+)/)![1]);
  expect(checked.toSorted()).toEqual(["ex-a", "ex-b", "ex-c"]);
  expect(requests().findLastIndex((r) => r.what === "DELETE session_exercises")).toBeLessThan(
    requests().findIndex((r) => r.what === "GET sets"),
  );
});

it("updates records after a workout is deleted", async () => {
  await deleteWorkout(before, "u1", db);
  expect(requests()[0]).toMatchObject({ what: "DELETE workout_sessions", query: expect.stringContaining("id=eq.w1") });
  expect(sent("GET sets")).toHaveLength(2);
});

it("rejects an end before the start", async () => {
  await expect(saveWorkout(before, { ...before, endedAt: "2026-12-21T16:00:00.000Z" }, "u1", db)).rejects.toThrow();
  expect(fetchMock).not.toHaveBeenCalled();
});
