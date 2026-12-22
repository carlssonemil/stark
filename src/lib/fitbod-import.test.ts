import { NeonPostgrestClient } from "@neon/postgrest-js";
import { beforeEach, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "me" }) }));
vi.mock("@/lib/db/client", () => ({
  createClient: () => new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch: fetchMock } } }),
}));

import { fuzzyMatchExercise, importWorkouts, matchExercises, parseFitbodCSV, prepareImport, trackingOf } from "./fitbod-import";

const HEADER = "Date,Exercise,Reps,Weight(kg),Duration(s),Distance(m),Incline,Resistance,isWarmup,Note,multiplier";
const FILE = [
  HEADER,
  "2026-03-09 10:32:02 +0000,Barbell Bench Press,8,80.0,0.0,0.0,0.0,0.0,false,,1.0",
  "2026-03-09 10:22:02 +0000,Barbell Bench Press,10,40.0,0.0,0.0,0.0,0.0,true,,1.0",
  '2026-03-09 10:42:02 +0000,"Hammerstrength Row, Seated",12,55.5,0.0,0.0,0.0,0.0,false,"good, easy",1.0',
  "2026-03-07 09:00:00 +0000,Plank,0,0.0,60.0,0.0,0.0,0.0,false,,1.0",
  "2026-03-07 09:00:00 +0000,Treadmill,0,0.0,600.0,1500.0,2.0,0.0,false,,1.0",
  "broken,row",
  "",
].join("\n");

type Request = { what: string; url: string; body: Record<string, unknown>[] };
const requests: Request[] = [];
/** Answers each request by "METHOD table". Anything unlisted succeeds with no rows. */
const answer = (replies: Record<string, (request: Request) => unknown>) =>
  fetchMock.mockImplementation(async (url: string | URL, init: RequestInit) => {
    const what = `${init.method} ${new URL(url).pathname.split("/").pop()}`;
    const request = { what, url: decodeURIComponent(String(url)), body: init.body ? [JSON.parse(init.body as string)].flat() : [] };
    requests.push(request);
    const reply = replies[what]?.(request) ?? [];
    return reply === "fail" ? Response.json({ message: "down" }, { status: 500 }) : Response.json(reply);
  });
const sent = (what: string) => requests.filter((r) => r.what === what);

beforeEach(() => {
  requests.length = 0;
  answer({});
});

it("reads the same workouts from a Fitbod file as before", () => {
  const plain = { isWarmup: false, duration: 0, distance: 0, incline: 0 };
  expect(parseFitbodCSV(FILE)).toEqual({
    workouts: [
      {
        dateKey: "2026-03-09", startedAt: "2026-03-09T10:22:02Z", totalDurationSeconds: 1200, totalVolume: 1306,
        exercises: [
          { name: "Barbell Bench Press", sets: [{ ...plain, weight: 80, reps: 8 }, { ...plain, weight: 40, reps: 10, isWarmup: true }] },
          { name: "Machine Row, Seated", sets: [{ ...plain, weight: 55.5, reps: 12 }] },
        ],
      },
      {
        dateKey: "2026-03-07", startedAt: "2026-03-07T09:00:00Z", totalDurationSeconds: 660, totalVolume: 0,
        exercises: [
          { name: "Plank", sets: [{ ...plain, weight: 0, reps: 0, duration: 60 }] },
          { name: "Treadmill", sets: [{ ...plain, weight: 0, reps: 0, duration: 600, distance: 1500, incline: 2 }] },
        ],
      },
    ],
    uniqueExerciseNames: ["Barbell Bench Press", "Machine Row, Seated", "Plank", "Treadmill"],
    totalSets: 5,
  });
});

it("rejects a file that isn't from Fitbod", () => {
  expect(() => parseFitbodCSV("name,age\nAlex,30")).toThrow();
  expect(() => parseFitbodCSV("")).toThrow();
});

it("matches names that are written differently, and guesses at the rest", () => {
  const known = [{ id: "a", name: "Lat Pull Down" }, { id: "b", name: "Cable Crossover Fly High" }];
  expect(fuzzyMatchExercise("Lat Pulldown", known)).toBe("a");
  expect(fuzzyMatchExercise("Lat Pulldowns", known)).toBe("a");
  expect(fuzzyMatchExercise("Farmer Carry", known)).toBeNull();
  expect(matchExercises(["Lat Pulldown", "Cable Crossover", "Farmer Carry"], known)).toEqual({
    matched: { "Lat Pulldown": "a" },
    unmatched: [{ name: "Cable Crossover", guess: "b" }, { name: "Farmer Carry", guess: null }],
  });
});

it("knows how an exercise was logged", () => {
  const file = parseFitbodCSV(FILE);
  expect(["Barbell Bench Press", "Plank", "Treadmill"].map((name) => trackingOf(name, file))).toEqual([
    "weight_reps", "duration", "cardio",
  ]);
});

it("leaves out workouts that are already there", async () => {
  answer({ "GET workout_sessions": () => [{ id: "s", started_at: "2026-03-07T09:00:00+00:00", session_exercises: [{ sets: [{ id: "x" }] }] }] });
  const { workouts } = await prepareImport(parseFitbodCSV(FILE));
  expect(workouts.map((w) => w.dateKey)).toEqual(["2026-03-09"]);
});

it("replaces a workout that was only half saved when the app was closed", async () => {
  answer({
    "GET workout_sessions": () => [
      { id: "no-exercises", started_at: "2026-03-07T09:00:00+00:00", session_exercises: [] },
      { id: "no-sets", started_at: "2026-03-09T10:22:02+00:00", session_exercises: [{ sets: [] }] },
    ],
  });
  const { workouts } = await prepareImport(parseFitbodCSV(FILE));
  expect(workouts.map((w) => w.dateKey)).toEqual(["2026-03-07", "2026-03-09"]);
  await importWorkouts({ workouts, exerciseIds, from: 0, onSaved: () => {} });
  const deleted = sent("DELETE workout_sessions").map((r) => r.url).join();
  expect(deleted).toContain("no-exercises");
  expect(deleted).toContain("no-sets");
});

const exerciseIds = { "Barbell Bench Press": "bench", "Machine Row, Seated": "row", Plank: "plank", Treadmill: "mill" };

it("saves workouts oldest first, with only the records that were beaten", async () => {
  answer({ "GET personal_records": () => [{ exercise_id: "bench", record_type: "max_weight", value: 100 }] });
  const { workouts } = await prepareImport(parseFitbodCSV(FILE));
  await importWorkouts({ workouts, exerciseIds, from: 0, onSaved: () => {} });

  expect(sent("POST workout_sessions").map((r) => r.body[0].started_at)).toEqual(["2026-03-07T09:00:00Z", "2026-03-09T10:22:02Z"]);
  expect(sent("POST sets")[0].body[1]).toMatchObject({ duration_seconds: 600, distance: 1500, incline: 2 });
  const records = sent("POST personal_records").flatMap((r) => r.body);
  expect(records).toContainEqual(expect.objectContaining({ exercise_id: "row", record_type: "max_weight", value: 55.5, achieved_at: "2026-03-09T10:22:02Z" }));
  expect(records.filter((r) => r.exercise_id === "bench").map((r) => r.record_type)).not.toContain("max_weight");
});

it("saves no records when the current ones can't be read", async () => {
  const { workouts } = await prepareImport(parseFitbodCSV(FILE));
  answer({ "GET personal_records": () => "fail" });
  await expect(importWorkouts({ workouts, exerciseIds, from: 0, onSaved: () => {} })).rejects.toBeTruthy();
  expect(sent("POST workout_sessions")).toEqual([]);
});

it("says how far it got when the import stops halfway, and continues from there", async () => {
  const { workouts } = await prepareImport(parseFitbodCSV(FILE));
  const saved: number[] = [];
  const run = (from: number) => importWorkouts({ workouts, exerciseIds, from, onSaved: (n) => saved.push(n) });

  answer({ "POST sets": ({ body }) => (body.length === 3 ? "fail" : []) });
  await expect(run(0)).rejects.toBeTruthy();
  expect(saved).toEqual([1]);

  requests.length = 0;
  answer({});
  await run(1);
  expect(saved).toEqual([1, 2]);
  // What was saved of the second workout goes first, so it isn't there twice
  expect(requests.filter((r) => r.what.endsWith("workout_sessions")).map((r) => r.what)).toEqual([
    "DELETE workout_sessions", "POST workout_sessions",
  ]);
  expect(sent("DELETE workout_sessions")[0].url).toContain(workouts[1].id);
});
