import { NeonPostgrestClient } from "@neon/postgrest-js";
import { beforeEach, expect, it, vi } from "vitest";
import { loadHistory } from "./load-history";

const fetchMock = vi.fn();
const db = new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch: fetchMock } } });
const row = (id: string, started_at: string, extra = {}) => ({
  id, started_at, ended_at: null, rating: null, workout_templates: null, session_exercises: [{ exercise_id: "bench" }], ...extra,
});
const record = (session_id: string, exercise_id: string) => ({ exercise_id, sets: { session_exercises: { session_id } } });
let pages: unknown[][];
let records: unknown[];

beforeEach(() => {
  pages = [];
  records = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string) =>
    Response.json(String(url).includes("personal_records") ? records : (pages.shift() ?? [])),
  );
});

it("puts a late workout on the right day", async () => {
  pages = [[row("a", "2026-12-22T23:30:00Z", { ended_at: "2026-12-23T00:22:00Z", workout_templates: { name: "Push" }, rating: 4 })]];
  expect(await loadHistory(db, "u1", "Europe/Stockholm")).toEqual([
    { id: "a", day: "2026-12-23", name: "Push", seconds: 3120, rating: 4, bests: 0 },
  ]);
});

it("goes back past 1,000 workouts", async () => {
  pages = [Array.from({ length: 1000 }, (_, i) => row(`${i}`, "2026-12-01T10:00:00Z")), [row("old", "2023-01-01T10:00:00Z")]];
  const all = await loadHistory(db, "u1", "UTC");
  expect(all).toHaveLength(1001);
  expect(all.at(-1)?.day).toBe("2023-01-01");
});

it("counts exercises with a best, but not the first time you did them", async () => {
  pages = [[
    row("b", "2026-12-08T10:00:00Z", { session_exercises: [{ exercise_id: "bench" }, { exercise_id: "squat" }] }),
    row("a", "2026-12-01T10:00:00Z"),
  ]];
  records = [record("b", "bench"), record("b", "bench"), record("b", "squat"), record("a", "bench")];
  expect((await loadHistory(db, "u1", "UTC")).map((w) => w.bests)).toEqual([1, 0]);
});
