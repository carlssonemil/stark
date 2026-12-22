import { NeonPostgrestClient } from "@neon/postgrest-js";
import { beforeEach, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }));
vi.mock("@/lib/db/client", () => ({
  createClient: () =>
    new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch: fetchMock } } }),
}));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "u1" }) }));

import { useTemplateStore } from "./template-store";

const planned = (exercise_id: string, order: number, extra = {}) => ({
  id: `old-${exercise_id}`, exercise_id, order, superset_group: null, target_sets: 4, target_reps: "5",
  rest_seconds: 180, progression_increment: 5, is_maxed_out: true, ...extra,
});
const done = (exercise_id: string, order: number, sets: number) => ({
  exercise_id, order, superset_group: null, rest_seconds: 90, progression_increment: 2.5, is_maxed_out: false,
  sets: [{ is_warmup: true }, ...Array.from({ length: sets }, () => ({ is_warmup: false }))],
});

let inserted: Record<string, unknown>[] = [];
beforeEach(() => {
  inserted = [];
  fetchMock.mockImplementation(async (url: string | URL, init: RequestInit) => {
    const key = `${init.method} ${new URL(url).pathname.split("/").pop()}`;
    if (key === "GET template_exercises")
      return Response.json([planned("bench", 0), planned("fly", 1), planned("plank", 2)]);
    if (key === "GET session_exercises") return Response.json([done("bench", 0, 3), done("machine", 1, 2)]);
    if (key === "POST template_exercises") inserted = JSON.parse(init.body as string);
    return Response.json([]);
  });
});

it("changes only what you changed in the workout", async () => {
  await useTemplateStore.getState().syncFromSession("t1", "s1", ["plank"]);
  expect(inserted).toEqual([
    // Your plan for an exercise that stays is left alone
    expect.objectContaining({ exercise_id: "bench", order: 0, target_sets: 4, target_reps: "5", rest_seconds: 180, progression_increment: 5, is_maxed_out: true }),
    // A new one gets what you did today
    expect.objectContaining({ exercise_id: "machine", order: 1, target_sets: 2, rest_seconds: 90, progression_increment: 2.5 }),
    // Skipping an exercise once doesn't remove it
    expect.objectContaining({ exercise_id: "plank", order: 2, target_sets: 4 }),
  ]);
});
