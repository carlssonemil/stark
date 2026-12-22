import { NeonPostgrestClient } from "@neon/postgrest-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }));

// The real client, so a query that is built but never sent fails the test.
const client = () =>
  new NeonPostgrestClient({
    dataApiUrl: "https://db.example",
    options: { global: { fetch: fetchMock } },
  });
vi.mock("@/lib/db/client", () => ({ createClient: () => client() }));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "u1" }) }));

import { detectAndSavePRs } from "@/lib/workout/detect-prs";
import { useTemplateStore } from "./template-store";
import { useWorkoutStore } from "./workout-store";

/** Answers each request by "METHOD table"; anything unlisted succeeds with no rows. */
function answer(replies: Record<string, unknown>) {
  fetchMock.mockImplementation(async (url: string | URL, init: RequestInit) => {
    const key = `${init.method} ${new URL(url).pathname.split("/").pop()}`;
    if (replies[key] === "fail") return Response.json({ message: "down" }, { status: 500 });
    return Response.json(replies[key] ?? []);
  });
}
const sent = () =>
  fetchMock.mock.calls.map(
    ([url, init]) => `${init.method} ${new URL(url).pathname.split("/").pop()}`,
  );

const template = { id: "t1", name: "Legs", randomizeOrder: false, exercises: [] };
const squat = {
  exerciseId: "e1", name: "Squat", muscleGroup: "legs", equipment: "barbell", order: 0,
  supersetGroup: null, targetSets: 3, targetReps: "5", restSeconds: 60,
};

beforeEach(() => {
  fetchMock.mockReset();
  useTemplateStore.setState({ templates: [template], loaded: true });
  useWorkoutStore.getState().reset();
});

describe("templates", () => {
  it("deletes a template in the database", async () => {
    answer({});
    await useTemplateStore.getState().deleteTemplate("t1");
    expect(sent()).toEqual(["DELETE workout_templates"]);
    expect(useTemplateStore.getState().templates).toEqual([]);
  });

  it("keeps the template when deleting fails", async () => {
    answer({ "DELETE workout_templates": "fail" });
    await expect(useTemplateStore.getState().deleteTemplate("t1")).rejects.toBeTruthy();
    expect(useTemplateStore.getState().templates).toEqual([template]);
  });

  it("removes old exercises only after the new ones are saved", async () => {
    answer({ "GET template_exercises": [{ id: "old" }] });
    await useTemplateStore.getState().updateTemplate("t1", "Legs", [squat]);
    expect(sent().filter((s) => s.includes("template_exercises"))).toEqual([
      "GET template_exercises",
      "POST template_exercises",
      "DELETE template_exercises",
    ]);
  });

  it("keeps the old exercises when saving the new ones fails", async () => {
    answer({ "GET template_exercises": [{ id: "old" }], "POST template_exercises": "fail" });
    await expect(
      useTemplateStore.getState().updateTemplate("t1", "Legs", [squat]),
    ).rejects.toBeTruthy();
    expect(sent()).not.toContain("DELETE template_exercises");
  });
});

describe("workouts", () => {
  const exercise = { sessionExerciseId: "se1", exerciseId: "e1", sets: [] };

  it("removes an exercise in the database, and puts it back when that fails", async () => {
    useWorkoutStore.setState({ sessionId: "s1", exercises: [exercise] as never });
    answer({ "DELETE session_exercises": "fail" });
    await expect(useWorkoutStore.getState().removeExercise("se1")).rejects.toBeTruthy();
    expect(sent()).toEqual(["DELETE session_exercises"]);
    expect(useWorkoutStore.getState().exercises).toHaveLength(1);

    answer({});
    await useWorkoutStore.getState().removeExercise("se1");
    expect(useWorkoutStore.getState().exercises).toHaveLength(0);
  });

  it("stays in the workout when discarding it fails", async () => {
    useWorkoutStore.setState({ sessionId: "s1", exercises: [exercise] as never });
    answer({ "DELETE workout_sessions": "fail" });
    await expect(useWorkoutStore.getState().cancelWorkout()).rejects.toBeTruthy();
    expect(useWorkoutStore.getState()).toMatchObject({ sessionId: "s1", exercises: [exercise] });
  });

  it("stays in the workout when finishing it fails", async () => {
    useWorkoutStore.setState({ sessionId: "s1", exercises: [] });
    answer({ "PATCH workout_sessions": "fail" });
    await expect(useWorkoutStore.getState().endWorkout()).rejects.toBeTruthy();
    expect(useWorkoutStore.getState().sessionId).toBe("s1");
    // Nothing may be cleaned up while the user can still go back.
    expect(sent()).not.toContain("DELETE session_exercises");
  });

  const finished = {
    "GET session_exercises": [
      {
        id: "se1",
        exercise_id: "e1",
        exercises: { id: "e1", name: "Squat" },
        sets: [{ id: "x", weight: 50, reps: 5, is_warmup: false, completed_at: "2026-12-22T10:00:00Z" }],
      },
    ],
  };

  it("saves records as part of ending the workout", async () => {
    useWorkoutStore.setState({ sessionId: "s1", exercises: [exercise] as never });
    answer(finished);
    expect(await useWorkoutStore.getState().endWorkout()).toBe("s1");
    expect(sent()).toContain("POST personal_records");
    expect(sent().indexOf("PATCH workout_sessions")).toBeLessThan(sent().indexOf("POST personal_records"));
  });

  it("ends the workout even if saving records fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    useWorkoutStore.setState({ sessionId: "s1", exercises: [exercise] as never });
    answer({ ...finished, "GET personal_records": "fail" });
    expect(await useWorkoutStore.getState().endWorkout()).toBe("s1");
    expect(useWorkoutStore.getState().sessionId).toBeNull();
  });
});

describe("records", () => {
  it("never writes a record when the current ones can't be read", async () => {
    answer({
      "GET session_exercises": [
        {
          id: "se1",
          exercise_id: "e1",
          exercises: { id: "e1", name: "Squat" },
          sets: [{ id: "x", weight: 50, reps: 5, is_warmup: false, completed_at: "2026-12-22T10:00:00Z" }],
        },
      ],
      "GET personal_records": "fail",
    });
    await expect(detectAndSavePRs("s1", "u1", client())).rejects.toBeTruthy();
    expect(sent()).not.toContain("POST personal_records");
  });
});
