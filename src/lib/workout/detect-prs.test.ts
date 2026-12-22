import { NeonPostgrestClient } from "@neon/postgrest-js";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { detectAndSavePRs, getSessionRecords, recalculateRecords } from "./detect-prs";

const fetchMock = vi.fn();
// The real client, so a query that is built but never sent fails the test.
const db = new NeonPostgrestClient({
  dataApiUrl: "https://db.example",
  options: { global: { fetch: fetchMock } },
});

type Reply = unknown | "fail" | ((url: URL) => unknown);
function answer(replies: Record<string, Reply>) {
  fetchMock.mockImplementation(async (url: string | URL, init: RequestInit) => {
    const parsed = new URL(url);
    const reply = replies[`${init.method} ${parsed.pathname.split("/").pop()}`];
    if (reply === "fail") return Response.json({ message: "down" }, { status: 500 });
    return Response.json(typeof reply === "function" ? reply(parsed) : (reply ?? []));
  });
}
const calls = (key: string) =>
  fetchMock.mock.calls
    .filter(([url, init]) => `${init.method} ${new URL(url).pathname.split("/").pop()}` === key)
    .map(([url, init]) => ({
      query: decodeURIComponent(new URL(url).search),
      body: init.body ? JSON.parse(init.body) : null,
    }));

beforeEach(() => {
  fetchMock.mockReset();
});

const DONE = "2026-12-22T10:00:00Z";
const finished = (id: string, weight: number, reps: number, date = "2026-11-01T10:00:00Z") => ({
  id, weight, reps, session_exercises: { workout_sessions: { started_at: date } },
});
const session = (sets: object[]) => [
  { id: "se1", exercise_id: "e1", exercises: { id: "e1", name: "Squat" }, sets },
];

describe("detectAndSavePRs", () => {
  it("ignores sets that were never finished", async () => {
    answer({
      "GET session_exercises": session([{ id: "a", weight: 200, reps: 5, is_warmup: false, completed_at: null }]),
    });
    await detectAndSavePRs("s1", "u1", db);
    expect(calls("POST personal_records")).toEqual([]);
  });

  it("saves what beats the current records", async () => {
    answer({
      "GET session_exercises": session([
        { id: "a", weight: 100, reps: 5, is_warmup: false, completed_at: DONE },
        { id: "b", weight: 200, reps: 1, is_warmup: true, completed_at: DONE },
      ]),
      "GET personal_records": [{ record_type: "max_weight", value: 90 }],
      "GET sets": [finished("a", 100, 5)],
    });
    await detectAndSavePRs("s1", "u1", db);
    const saved = calls("POST personal_records")[0].body as { record_type: string; value: number }[];
    expect(saved.map((r) => [r.record_type, r.value])).toEqual([
      ["max_weight", 100],
      ["max_reps", 5],
      ["max_volume", 500],
      ["max_e1rm", 100 * (1 + 5 / 30)],
    ]);
  });

  it("corrects a saved record that was too low instead of beating it", async () => {
    answer({
      "GET session_exercises": session([{ id: "new", weight: 90, reps: 5, is_warmup: false, completed_at: DONE }]),
      "GET personal_records": [{ record_type: "max_weight", value: 85 }],
      "GET sets": [finished("old", 100, 5), finished("new", 90, 5, DONE)],
    });
    await detectAndSavePRs("s1", "u1", db);
    for (const row of calls("POST personal_records").flatMap((c) => c.body)) expect(row.set_id).toBe("old");
  });

  it("reads no history when nothing was beaten", async () => {
    answer({
      "GET session_exercises": session([{ id: "a", weight: 50, reps: 5, is_warmup: false, completed_at: DONE }]),
      "GET personal_records": ["max_weight", "max_reps", "max_volume", "max_e1rm"].map((record_type) => ({ record_type, value: 999 })),
    });
    await detectAndSavePRs("s1", "u1", db);
    expect(calls("GET sets")).toEqual([]);
  });
});

describe("getSessionRecords", () => {
  it("returns the saved records that belong to the workout", async () => {
    answer({
      "GET personal_records": [
        { exercise_id: "e1", record_type: "max_weight", value: 100, set_id: "a", exercises: { name: "Squat" } },
      ],
    });
    expect(await getSessionRecords("s1", "u1", db)).toEqual([
      { exerciseId: "e1", exerciseName: "Squat", recordType: "max_weight", value: 100, setId: "a" },
    ]);
    expect(calls("GET personal_records")[0].query).toContain("sets.session_exercises.session_id=eq.s1");
  });
});

describe("recalculateRecords", () => {
  const set = finished;

  it("lowers a record when its workout is gone", async () => {
    answer({
      "GET sets": [set("a", 70, 8, "2026-11-01T10:00:00Z"), set("b", 80, 5, "2026-11-08T10:00:00Z")],
    });
    await recalculateRecords(["e1"], "u1", db);
    const saved = calls("POST personal_records")[0].body;
    expect(saved).toContainEqual({
      user_id: "u1", exercise_id: "e1", record_type: "max_weight",
      value: 80, set_id: "b", achieved_at: "2026-11-08T10:00:00Z",
    });
    expect(saved).toContainEqual(expect.objectContaining({ record_type: "max_reps", value: 8, set_id: "a" }));
  });

  it("dates a record to the first time it was reached", async () => {
    answer({
      "GET sets": [set("late", 80, 5, "2026-11-08T10:00:00Z"), set("first", 80, 5, "2026-11-01T10:00:00Z")],
    });
    await recalculateRecords(["e1"], "u1", db);
    for (const row of calls("POST personal_records")[0].body) expect(row.set_id).toBe("first");
  });

  it("removes a record when no sets are left", async () => {
    answer({ "GET sets": [] });
    await recalculateRecords(["e1"], "u1", db);
    expect(calls("POST personal_records")).toEqual([]);
    const [remove] = calls("DELETE personal_records");
    expect(remove.query).toContain("exercise_id=eq.e1");
    expect(remove.query).toContain("user_id=eq.u1");
  });

  it("removes only the kinds that no longer apply", async () => {
    answer({ "GET sets": [set("a", 0, 12, "2026-11-01T10:00:00Z")] }); // bodyweight
    await recalculateRecords(["e1"], "u1", db);
    expect(calls("POST personal_records")[0].body.map((r: { record_type: string }) => r.record_type)).toEqual(["max_reps"]);
    expect(calls("DELETE personal_records")[0].query).toContain("record_type=not.in.(max_reps)");
  });

  it("changes nothing when the sets can't be read", async () => {
    answer({ "GET sets": "fail" });
    await expect(recalculateRecords(["e1"], "u1", db)).rejects.toBeTruthy();
    expect(calls("POST personal_records")).toEqual([]);
    expect(calls("DELETE personal_records")).toEqual([]);
  });

  it("reads every page of a long history", async () => {
    const page = Array.from({ length: 1000 }, (_, i) => set(`p${i}`, 50, 5, "2026-01-01T10:00:00Z"));
    answer({
      "GET sets": (url: URL) =>
        Number(url.searchParams.get("offset") ?? 0) === 0 ? page : [set("last", 90, 5, "2026-02-01T10:00:00Z")],
    });
    await recalculateRecords(["e1"], "u1", db);
    expect(calls("GET sets")).toHaveLength(2);
    expect(calls("POST personal_records")[0].body).toContainEqual(expect.objectContaining({ value: 90, set_id: "last" }));
  });
});
