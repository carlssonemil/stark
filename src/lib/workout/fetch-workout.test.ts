import { NeonPostgrestClient } from "@neon/postgrest-js";
import { beforeEach, expect, it, vi } from "vitest";
import { fetchWorkout, workoutVolume } from "./fetch-workout";

const fetchMock = vi.fn();
const db = new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch: fetchMock } } });

const set = (id: string, set_number: number, completed_at: string | null, extra = {}) => ({
  id, set_number, weight: 100, reps: 5, rir: null, is_warmup: false, duration_seconds: null, distance: null,
  incline: null, completed_at, ...extra,
});
const DONE = "2026-12-22T10:00:00Z";

beforeEach(() => {
  fetchMock.mockReset();
});

it("doesn't count unfinished sets", async () => {
  fetchMock.mockResolvedValue(Response.json({
    id: "s1", template_id: "t1", workout_templates: { name: "Legs" }, started_at: DONE, ended_at: DONE,
    status: "completed", rating: 4, rating_comment: null,
    session_exercises: [
      { id: "b", exercise_id: "e2", order: 1, superset_group: null, sets: [set("x", 1, null)],
        exercises: { name: "Leg Press", muscle_group: "legs", equipment: "machine", tracking_type: "weight_reps" } },
      { id: "a", exercise_id: "e1", order: 0, superset_group: null,
        sets: [set("3", 3, null), set("2", 2, DONE), set("w", 0, DONE, { is_warmup: true }), set("1", 1, DONE)],
        exercises: { name: "Squat", muscle_group: "legs", equipment: "barbell", tracking_type: "weight_reps" } },
    ],
  }));
  const workout = (await fetchWorkout("s1", "u1", db))!;
  expect(workout).toMatchObject({ name: "Legs", templateId: "t1", rating: 4 });
  expect(workout.exercises.map((e) => e.name)).toEqual(["Squat"]);
  expect(workout.exercises[0]).toMatchObject({ planned: 3 });
  expect(workout.exercises[0].sets.map((s) => s.id)).toEqual(["w", "1", "2"]);
  expect(workoutVolume(workout)).toBe(1000);
});

it("is null for someone else's workout, and throws when it can't tell", async () => {
  fetchMock.mockResolvedValue(new Response("[]", { headers: { "content-type": "application/json" } }));
  fetchMock.mockResolvedValueOnce(Response.json([]));
  expect(await fetchWorkout("s1", "u1", db)).toBeNull();
  fetchMock.mockResolvedValue(Response.json({ message: "down" }, { status: 500 }));
  await expect(fetchWorkout("s1", "u1", db)).rejects.toBeTruthy();
});
