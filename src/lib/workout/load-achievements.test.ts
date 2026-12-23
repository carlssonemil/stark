import { NeonPostgrestClient } from "@neon/postgrest-js";
import { expect, it, vi } from "vitest";

import { loadAchievementWorkouts } from "./load-achievements";

const fetchMock = vi.fn();
const db = new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch: fetchMock } } });

it("boils workouts down to what achievements need", async () => {
  fetchMock.mockResolvedValue(Response.json([
    {
      id: "s1", started_at: "2026-12-21T23:30:00Z", ended_at: "2026-12-22T00:30:00Z", total_volume: 1200,
      session_exercises: [
        { exercise_id: "e1", exercises: { name: "Leg Press", tracking_type: "weight_reps" }, sets: [{ weight: 100, reps: 8 }, { weight: 120, reps: 0 }] },
        { exercise_id: "e2", exercises: { name: "Plank", tracking_type: "duration" }, sets: [{ weight: 0, reps: 0 }] },
      ],
    },
  ]));
  expect(await loadAchievementWorkouts(db, "u1", "Europe/Stockholm", ["e1", "e2"])).toEqual([
    { id: "s1", day: "2026-12-22", lifted: 1200, minutes: 60, lifts: [{ exerciseId: "e1", name: "Leg Press", weight: 100 }] },
  ]);

  const { searchParams } = new URL(String(fetchMock.mock.calls[0][0]));
  expect(searchParams.get("session_exercises.sets.is_warmup")).toBe("eq.false");
  expect(searchParams.get("session_exercises.sets.completed_at")).toBe("not.is.null");
  expect(searchParams.get("session_exercises.exercise_id")).toBe("in.(e1,e2)");
  // An inner join would drop the workouts without these exercises.
  expect(searchParams.get("select")).not.toContain("!inner");
});

it("rejects when it can't be loaded", async () => {
  fetchMock.mockResolvedValue(Response.json({ message: "down" }, { status: 500 }));
  await expect(loadAchievementWorkouts(db, "u1", "UTC")).rejects.toThrow();
});
