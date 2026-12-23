import { NeonPostgrestClient } from "@neon/postgrest-js";
import { expect, it, vi } from "vitest";

import { loadExport, toCsv, toJson, type ExportedData } from "./export-data";

const set = {
  set_number: 1, weight: 0, reps: 0, rir: null, is_warmup: false, duration_seconds: null,
  distance_meters: null, incline: null, completed_at: "2026-12-21T17:40:00Z", notes: null,
};
const lift = (name: string, sets: object[], order = 0) => ({ order, exercise: { name, tracking_type: "weight_reps" }, sets });

const data = (workouts: object[]) =>
  ({
    profile: { preferred_unit: "kg", preferred_distance_unit: "km" },
    body_weight: [], own_exercises: [], templates: [], week: [], bests: [], workouts,
  }) as unknown as ExportedData;
const rows = (workouts: object[]) => toCsv(data(workouts), "Europe/Stockholm").split("\r\n").slice(1, -1);
const workout = { started_at: "2026-12-21T23:30:00Z", status: "completed", template: { name: "Push" } };

it("writes one row for each finished set, in local time", () => {
  const sets = [
    { ...set, weight: 41.25, reps: 8, is_warmup: true },
    { ...set, weight: 82.5, reps: 5, rir: 2 },
    { ...set, set_number: 2, weight: 82.5, completed_at: null },
  ];
  expect(rows([{ ...workout, exercises: [lift("Bench Press", sets)] }])).toEqual([
    "2026-12-22 00:30,Push,Bench Press,1,yes,41.25,8,,,,,",
    "2026-12-22 00:30,Push,Bench Press,1,no,82.5,5,2,,,,",
  ]);
});

it("leaves out workouts that aren't finished", () => {
  expect(rows([{ ...workout, status: "active", exercises: [lift("Bench Press", [set])] }])).toEqual([]);
});

it("shows distance in your unit, and no weight for cardio", () => {
  const run = { order: 0, exercise: { name: "Running", tracking_type: "cardio" }, sets: [{ ...set, duration_seconds: 720, distance_meters: 2100, incline: 4 }] };
  expect(rows([{ ...workout, template: null, exercises: [run] }])).toEqual(["2026-12-22 00:30,,Running,1,no,,,,720,2.1,4,"]);
});

it("quotes text that would break the columns", () => {
  const [row] = rows([{ ...workout, exercises: [lift('Curl, "wide"', [{ ...set, notes: "a\nb" }])] }]);
  expect(row).toContain('"Curl, ""wide"""');
  expect(row).toContain('"a\nb"');
});

const reply = (answers: Record<string, unknown>) => {
  const fetchMock = vi.fn(async (url: RequestInfo | URL) => {
    const table = new URL(String(url)).pathname.split("/").at(-1)!;
    return Response.json(answers[table] ?? []);
  });
  return { fetchMock, db: new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch: fetchMock } } }) };
};

it("reads only your own rows, and puts sets in order", async () => {
  const { fetchMock, db } = reply({
    profiles: { preferred_unit: "kg" },
    workout_sessions: [
      {
        exercises: [
          lift("Second", [], 1),
          lift("First", [{ ...set, set_number: 2 }, { ...set, set_number: 1 }, { ...set, set_number: 1, is_warmup: true }]),
        ],
      },
    ],
  });
  const loaded = await loadExport(db, "me");
  expect(loaded.workouts[0].exercises.map((e) => e.exercise.name)).toEqual(["First", "Second"]);
  expect(loaded.workouts[0].exercises[0].sets.map((s) => [s.is_warmup, s.set_number])).toEqual([[true, 1], [false, 1], [false, 2]]);

  const owners = fetchMock.mock.calls.map(([url]) => {
    const { pathname, searchParams } = new URL(String(url));
    return [pathname.split("/").at(-1), ["id", "user_id", "created_by"].find((key) => searchParams.get(key) === "eq.me")];
  });
  expect(Object.fromEntries(owners)).toEqual({
    profiles: "id", body_weight_logs: "user_id", exercises: "created_by", workout_templates: "user_id",
    weekly_schedule: "user_id", workout_sessions: "user_id", personal_records: "user_id",
  });
  expect(JSON.parse(toJson(loaded, "me@example.com"))).toMatchObject({ email: "me@example.com", workouts: [{}] });
});

it("rejects rather than leaving something out", async () => {
  const db = new NeonPostgrestClient({
    dataApiUrl: "https://db.example",
    options: {
      global: {
        fetch: async (url) =>
          String(url).includes("personal_records") ? Response.json({ message: "down" }, { status: 500 }) : Response.json([]),
      },
    },
  });
  await expect(loadExport(db, "me")).rejects.toThrow();
});
