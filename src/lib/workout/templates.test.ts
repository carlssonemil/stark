import { NeonPostgrestClient } from "@neon/postgrest-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }));
vi.mock("@/lib/db/client", () => ({
  createClient: () =>
    new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch: fetchMock } } }),
}));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "u1" }) }));

import { createTemplate, deleteTemplate, syncFromSession, updateTemplate, type Template, type TemplateExercise } from "./templates";

/** Answers each request by "METHOD table"; anything unlisted succeeds with no rows. */
function answer(replies: Record<string, unknown> = {}) {
  fetchMock.mockImplementation(async (url: string | URL, init: RequestInit) => {
    const reply = replies[`${init.method} ${new URL(url).pathname.split("/").pop()}`];
    return reply === "fail" ? Response.json({ message: "down" }, { status: 500 }) : Response.json(reply ?? []);
  });
}
const requests = () =>
  fetchMock.mock.calls.map(([url, init]) => ({
    what: `${init.method} ${new URL(url).pathname.split("/").pop()}`,
    query: decodeURIComponent(new URL(url).search),
    body: init.body ? JSON.parse(init.body) : null,
  }));
const sent = (what: string) => requests().filter((r) => r.what === what);

const exercise = (id: string, extra: Partial<TemplateExercise> = {}): TemplateExercise => ({
  id, exerciseId: `ex-${id}`, name: id, supersetGroup: null, sets: 3, ...extra,
});
const before: Template = { id: "t1", name: "Push", shuffle: false, exercises: [exercise("bench"), exercise("fly"), exercise("plank")] };
const plan = { reps: "8-12", restSeconds: 90 };

beforeEach(() => {
  fetchMock.mockReset();
  answer();
});

describe("updating", () => {
  const after: Template = {
    ...before,
    name: "Push day",
    exercises: [exercise("fly", { supersetGroup: 1, sets: 4 }), exercise("dips", { supersetGroup: 1, sets: 4 }), exercise("bench")],
  };

  it("keeps rest length, weight steps and supersets when a template is edited", async () => {
    await updateTemplate(before, after, plan);
    // Only these are written, so everything else about them stays
    expect(sent("PATCH template_exercises").map((r) => [r.query, r.body])).toEqual([
      ["?id=eq.fly", { order: 0, superset_group: 1, target_sets: 4 }],
      ["?id=eq.bench", { order: 2, superset_group: null, target_sets: 3 }],
    ]);
    expect(sent("POST template_exercises")[0].body).toEqual([
      { id: "dips", template_id: "t1", exercise_id: "ex-dips", order: 1, superset_group: 1, target_sets: 4, target_reps: "8-12", rest_seconds: 90 },
    ]);
  });

  it("removes exercises only after the rest is saved", async () => {
    await updateTemplate(before, after, plan);
    expect(requests().at(-1)).toMatchObject({ what: "DELETE template_exercises", query: "?id=in.(plank)" });
    answer({ "POST template_exercises": "fail" });
    fetchMock.mockClear();
    await expect(updateTemplate(before, after, plan)).rejects.toBeTruthy();
    expect(sent("DELETE template_exercises")).toEqual([]);
  });
});

it("leaves nothing behind when creating fails halfway", async () => {
  answer({ "POST workout_templates": { id: "new" }, "POST template_exercises": "fail" });
  await expect(createTemplate(before, () => plan)).rejects.toBeTruthy();
  expect(sent("DELETE workout_templates")[0].query).toBe("?id=eq.new");
});

it("rejects when deleting fails", async () => {
  await deleteTemplate("t1");
  expect(requests().map((r) => r.what)).toEqual(["DELETE workout_templates"]);
  answer({ "DELETE workout_templates": "fail" });
  await expect(deleteTemplate("t1")).rejects.toBeTruthy();
});

it("changes only what you changed in the workout", async () => {
  const planned = (exercise_id: string, order: number) => ({
    id: `old-${exercise_id}`, exercise_id, order, superset_group: null, target_sets: 4, target_reps: "5",
    rest_seconds: 180, progression_increment: 5, is_maxed_out: true,
  });
  const done = (exercise_id: string, order: number, sets: number) => ({
    exercise_id, order, superset_group: null, rest_seconds: 90, progression_increment: 2.5, is_maxed_out: false,
    sets: [{ is_warmup: true }, ...Array.from({ length: sets }, () => ({ is_warmup: false }))],
  });
  answer({
    "GET template_exercises": [planned("bench", 0), planned("fly", 1), planned("plank", 2)],
    "GET session_exercises": [done("bench", 0, 3), done("machine", 1, 2)],
  });
  await syncFromSession("t1", "s1", ["plank"]);
  expect(sent("POST template_exercises")[0].body).toEqual([
    // Your plan for an exercise that stays is left alone
    expect.objectContaining({ exercise_id: "bench", order: 0, target_sets: 4, target_reps: "5", rest_seconds: 180, progression_increment: 5, is_maxed_out: true }),
    // A new one gets what you did today
    expect.objectContaining({ exercise_id: "machine", order: 1, target_sets: 2, rest_seconds: 90, progression_increment: 2.5 }),
    // Skipping an exercise once doesn't remove it
    expect.objectContaining({ exercise_id: "plank", order: 2, target_sets: 4 }),
  ]);
});
