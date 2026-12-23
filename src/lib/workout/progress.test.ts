import { describe, expect, it } from "vitest";
import { fetchAll } from "@/lib/db/fetch-all";
import {
  compareWeight,
  exerciseBests, exerciseSeries, measureFor, setsPerMuscle, topExercises, trend, trendHeadline, trainingTotals, averageOf, weeklyTotals,
  type ExerciseSession, type ProgressSet, type ProgressWorkout,
} from "./progress";

const TODAY = "2026-12-22"; // a Tuesday
const set = (extra: Partial<ProgressSet> = {}): ProgressSet => ({
  weight: 80, reps: 8, durationSeconds: null, isWarmup: false, completed: true, ...extra,
});
const did = (day: string, sets: ProgressSet[], exerciseId = "bench"): ExerciseSession => ({ exerciseId, day, sets });
const workout = (day: string, extra: Partial<ProgressWorkout> = {}): ProgressWorkout => ({
  day, lifted: 5000, minutes: 50, rating: null, setsByMuscle: {}, ...extra,
});

describe("exerciseSeries", () => {
  it("takes the best set of the day", () => {
    const history = [
      did("2026-12-10", [set({ weight: 82.5, reps: 5 })]),
      did("2026-12-08", [set({ reps: 6 }), set({ reps: 9 })]),
      did("2026-12-08", [set({ reps: 7 })]),
    ];
    expect(exerciseSeries(history, "e1rm")).toEqual([
      { day: "2026-12-08", value: 104 }, { day: "2026-12-10", value: 96.3 },
    ]);
    expect(exerciseSeries(history, "heaviest").map((p) => p.value)).toEqual([80, 82.5]);
    expect(exerciseSeries(history, "lifted").map((p) => p.value)).toEqual([80 * 22, 82.5 * 5]);
  });

  it("ignores warm-ups and unfinished sets", () => {
    const history = [
      did("2026-12-08", [set({ weight: 100, isWarmup: true }), set({ weight: 90, completed: false }), set()]),
      did("2026-12-09", [set({ completed: false })]),
    ];
    expect(exerciseSeries(history, "heaviest")).toEqual([{ day: "2026-12-08", value: 80 }]);
  });

  it("measures timed exercises by the longest hold", () => {
    const history = [did("2026-12-08", [set({ weight: 0, reps: 0, durationSeconds: 60 }), set({ weight: 0, reps: 0, durationSeconds: 75 })])];
    expect(exerciseSeries(history, "duration")).toEqual([{ day: "2026-12-08", value: 75 }]);
    expect(measureFor("duration", history)).toBe("duration");
  });

  it("measures exercises without weight by reps", () => {
    const pullUps = [did("2026-12-08", [set({ weight: 0, reps: 9 })])];
    expect(measureFor("weight_reps", pullUps)).toBe("reps");
    expect(measureFor("weight_reps", [...pullUps, did("2026-12-10", [set({ weight: 5 })])])).toBe("e1rm");
  });
});

const line = (values: [string, number][]) => values.map(([day, value]) => ({ day, value }));
const say = (values: [string, number][], extra: Partial<Parameters<typeof trendHeadline>[0]> = {}) => {
  const period = extra.period ?? "12w";
  return trendHeadline({
    name: "Bench Press", measure: "e1rm", period, unit: "kg", today: TODAY, ...extra, trend: trend(line(values), period, TODAY),
  });
};

describe("trend", () => {
  it("compares the first and last workout in the period", () => {
    const points = line([["2026-01-10", 120], ["2026-10-05", 97], ["2026-11-10", 99], ["2026-12-20", 104.5]]);
    expect(trend([...points, { day: "2026-12-21", value: 104.5 }], "12w", TODAY)).toEqual({
      average: 101.25, first: 97, last: 104.5, change: 7.5, since: "2026-10-05", best: { day: "2026-01-10", value: 120 },
    });
  });

  it("has no trend from a single workout", () => {
    expect(trend(line([["2026-12-20", 100]]), "12w", TODAY)).toBeNull();
    expect(trend(line([["2026-01-10", 90], ["2026-12-20", 100]]), "4w", TODAY)).toBeNull();
    expect(trend([], "all", TODAY)).toBeNull();
  });

  it("says how much a lift is up", () => {
    expect(say([["2026-10-05", 97], ["2026-12-20", 104.5]])).toBe("Bench press is up 7.5\u00a0kg in 12\u00a0weeks.");
    expect(say([["2026-03-05", 90], ["2026-12-20", 104.5]], { period: "all" })).toBe("Bench press is up 14.5\u00a0kg since March.");
    expect(say([["2025-03-05", 90], ["2026-12-20", 104.5]], { period: "all" })).toBe("Bench press is up 14.5\u00a0kg since March 2025.");
    expect(say([["2026-12-05", 90], ["2026-12-20", 95]], { period: "all" })).toBe("Bench press is up 5\u00a0kg since 5\u00a0December.");
    expect(say([["2026-10-05", 80], ["2026-12-20", 85]], { measure: "heaviest" })).toBe("Your heaviest bench press is up 5\u00a0kg in 12\u00a0weeks.");
  });

  it("says when a lift is the same", () => {
    expect(say([["2026-10-05", 100], ["2026-12-20", 100.5]])).toBe("Bench press has held at 100.5\u00a0kg for 12\u00a0weeks.");
  });

  it("gives the best instead of the drop when a lift goes down", () => {
    expect(say([["2026-10-05", 104], ["2026-12-20", 98]])).toBe("Your best bench press is 104\u00a0kg.");
  });

  it("has its own words for time, reps and total weight", () => {
    const plank = { name: "Plank", measure: "duration" as const };
    expect(say([["2026-10-05", 90], ["2026-12-20", 120]], plank)).toBe("You can hold a plank 30 seconds longer than 12\u00a0weeks ago.");
    expect(say([["2026-10-05", 90], ["2026-12-20", 80]], plank)).toBe("Your longest plank is 1:30.");
    expect(say([["2026-10-05", 600], ["2026-12-20", 720]], { name: "Treadmill", measure: "duration", cardio: true })).toBe("Your treadmill time is up 2:00 in 12\u00a0weeks.");
    expect(say([["2026-10-05", 900], ["2026-12-20", 900]], { name: "Walking - Treadmill", measure: "duration", cardio: true })).toBe("Your longest treadmill walking time is 15:00.");
    expect(say([["2026-10-05", 8], ["2026-12-20", 11]], { name: "Pull-up", measure: "reps" })).toBe("You do 3 more pull-up reps than 12\u00a0weeks ago.");
    expect(say([["2026-10-05", 3000], ["2026-12-20", 3211]], { measure: "lifted" })).toBe("About 3,110\u00a0kg lifted per workout.");
  });

  it("asks for another workout when there's nothing to compare", () => {
    expect(say([["2026-12-20", 100]])).toBe("One more workout and you'll see how bench press is moving.");
  });
});

it("ranks exercises by workouts, then by the most recent", () => {
  const history = [
    did("2026-12-01", [set()], "squat"), did("2026-12-08", [set()], "squat"),
    did("2026-12-02", [set()], "row"), did("2026-12-09", [set()], "row"),
    did("2026-12-20", [set()], "curl"),
    did("2026-12-21", [set({ completed: false })], "curl"),
    ...["01", "02", "03", "04"].map((d) => did(`2026-01-${d}`, [set()], "old")),
  ];
  expect(topExercises(history, "12w", TODAY)).toEqual(["row", "squat", "curl"]);
  expect(topExercises(history, "all", TODAY, 1)).toEqual(["old"]);
});

describe("weeklyTotals", () => {
  it("includes weeks without training as zero", () => {
    const totals = weeklyTotals([workout("2026-12-01"), workout("2026-12-03"), workout("2026-12-21")], "12w", TODAY);
    expect(totals.map((w) => [w.start, w.workouts])).toEqual([
      ["2026-11-30", 2], ["2026-12-07", 0], ["2026-12-14", 0], ["2026-12-21", 1],
    ]);
    expect(totals[0]).toMatchObject({ lifted: 10000, minutes: 100 });
  });

  it("starts with the period when you've used the app longer", () => {
    const totals = weeklyTotals([workout("2025-01-01"), workout("2026-12-21")], "4w", TODAY);
    expect(totals.map((w) => w.start)).toEqual(["2026-11-30", "2026-12-07", "2026-12-14", "2026-12-21"]);
    expect(weeklyTotals([], "4w", TODAY)).toEqual([]);
  });

  it("averages only rated workouts", () => {
    const totals = weeklyTotals(
      [workout("2026-12-14"), workout("2026-12-21", { rating: 5 }), workout("2026-12-22", { rating: 4 }), workout("2026-12-22")], "4w", TODAY,
    );
    expect(totals.map((w) => w.rating)).toEqual([null, 4.5]);
    expect(averageOf(totals, "rating")).toBe(4.5);
    expect(averageOf(totals.slice(0, 1), "rating")).toBeNull();
  });

  it("leaves this unfinished week out of the average", () => {
    const totals = weeklyTotals([workout("2026-12-07"), workout("2026-12-09"), workout("2026-12-15"), workout("2026-12-21")], "4w", TODAY);
    expect(averageOf(totals, "workouts")).toBe(1.5);
    expect(averageOf(totals.slice(-1), "workouts")).toBe(1);
  });
});

describe("trainingTotals", () => {
  it("adds up months instead when there are too many weeks to show", () => {
    const sessions = [workout("2025-11-30", { rating: 3 }), workout("2026-01-31"), workout("2026-01-01", { rating: 5 }), workout("2026-12-21")];
    const { by, totals } = trainingTotals(sessions, "all", TODAY);
    expect(by).toBe("month");
    expect(totals).toHaveLength(14);
    expect(totals.slice(0, 3)).toEqual([
      { start: "2025-11-01", workouts: 1, lifted: 5000, minutes: 50, rating: 3 },
      { start: "2025-12-01", workouts: 0, lifted: 0, minutes: 0, rating: null },
      { start: "2026-01-01", workouts: 2, lifted: 10000, minutes: 100, rating: 5 },
    ]);
    expect(totals.at(-1)).toMatchObject({ start: "2026-12-01", workouts: 1 });
  });

  it("keeps weeks for six months, and for all time when that's short", () => {
    const old = workout("2024-01-01");
    expect(trainingTotals([old, workout("2026-12-21")], "6m", TODAY)).toMatchObject({ by: "week", totals: { length: 26 } });
    expect(trainingTotals([workout("2026-09-01")], "all", TODAY).by).toBe("week");
  });
});

it("divides sets by the weeks you've used the app, not the whole period", () => {
  const sessions = [
    workout("2026-12-09", { setsByMuscle: { chest: 10, cardio: 1 } }), workout("2026-12-20", { setsByMuscle: { chest: 8, back: 24 } }),
  ];
  expect(setsPerMuscle(sessions, "12w", TODAY)).toEqual([{ muscle: "back", perWeek: 12 }, { muscle: "chest", perWeek: 9 }]);
  expect(setsPerMuscle([workout("2026-12-21", { setsByMuscle: { chest: 10 } })], "12w", TODAY)).toEqual([{ muscle: "chest", perWeek: 10 }]);
});

it("keeps reading after the first 1,000 rows, and stops on an error", async () => {
  const rows = Array.from({ length: 2300 }, (_, i) => i);
  const asked: number[][] = [];
  const page = async (from: number, to: number) => {
    asked.push([from, to]);
    return { data: rows.slice(from, to + 1), error: null };
  };
  expect(await fetchAll(page)).toHaveLength(2300);
  expect(asked).toEqual([[0, 999], [1000, 1999], [2000, 2999]]);
  await expect(fetchAll(async (from) => (from ? { data: null, error: { message: "down" } } : page(0, 999)))).rejects.toThrow();
});

describe("exerciseBests", () => {
  const history = [
    did("2026-12-15", [set({ weight: 85, reps: 5 })]),
    did("2026-12-01", [set({ weight: 80, reps: 8 }), set({ weight: 100, isWarmup: true })]),
    did("2026-12-18", [set({ weight: 85, reps: 5 }), set({ weight: 60, reps: 15 })]),
  ];

  it("gives the best of each kind, and the day you first did it", () => {
    expect(exerciseBests(history, "weight_reps").map((b) => [b.kind, b.value, b.day])).toEqual([
      ["heaviest", 85, "2026-12-15"], ["e1rm", 101.3, "2026-12-01"], ["reps", 15, "2026-12-18"], ["set", 900, "2026-12-18"],
    ]);
  });

  it("only counts as beaten when there was something to beat", () => {
    expect(exerciseBests(history, "weight_reps").map((b) => b.beaten)).toEqual([true, false, true, true]);
  });

  it("compares a total in the unit you use", () => {
    expect(compareWeight(9_999, "kg")).toBeNull();
    expect(compareWeight(201_300, "kg")).toBe("More than a blue whale weighs");
    expect(compareWeight(201_300, "lbs")).toBe("More than a Boeing 737 weighs");
  });

  it("leaves out weights when there are none", () => {
    const pullUps = [did("2026-12-01", [set({ weight: 0, reps: 9 })])];
    expect(exerciseBests(pullUps, "weight_reps").map((b) => b.kind)).toEqual(["reps"]);
    const plank = [did("2026-12-01", [set({ weight: 0, reps: 0, durationSeconds: 90 })])];
    expect(exerciseBests(plank, "duration").map((b) => [b.kind, b.value])).toEqual([["duration", 90]]);
    expect(exerciseBests([], "weight_reps")).toEqual([]);
  });
});
