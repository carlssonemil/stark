import { describe, expect, it } from "vitest";
import type { PRResult } from "./detect-prs";
import type { WorkoutDetail } from "./fetch-workout";
import { bestPerExercise, changedExercises, describeBest, newBests, summaryHeadline, summaryText, type Best } from "./summary";

const record = (exerciseName: string, recordType: PRResult["recordType"], value: number, setId = "a"): PRResult => ({
  exerciseId: exerciseName, exerciseName, recordType, value, setId,
});
const benchWeight = record("Bench Press", "max_weight", 82.5);
const plain = (text: string) => text.replaceAll("\u00a0", " ");

const headline = (input: Partial<Parameters<typeof summaryHeadline>[0]>) =>
  summaryHeadline({
    name: "Push", records: [], isFirst: false, volume: 5000, previousVolume: null, unit: "kg", ...input,
  });

describe("summaryHeadline", () => {
  it("leads with the best thing that happened", () => {
    expect(headline({ records: [benchWeight] })).toBe("Heaviest bench press yet");
    expect(headline({ volume: 6277, previousVolume: 6180 })).toBe("97\u00a0kg more than last Push");
    expect(headline({ volume: 6277, previousVolume: 6180, unit: "lbs" })).toBe("97\u00a0lbs more than last Push");
  });

  it("never says you did less", () => {
    expect(headline({ volume: 5000, previousVolume: 6180 })).toBe("Push done");
    expect(headline({ volume: 6180.02, previousVolume: 6180 })).toBe("Push done");
  });

  it("welcomes a first workout, where everything would be a record", () => {
    expect(headline({ isFirst: true, records: [benchWeight] })).toBe("Your first workout is in the books");
  });

  it("works without a template", () => {
    expect(headline({ name: "Workout" })).toBe("Workout done");
  });
});

it("picks one record per exercise", () => {
  const records = [
    record("Bench Press", "max_volume", 660), benchWeight, record("Bench Press", "max_e1rm", 104),
    record("Squat", "max_volume", 900), record("Squat", "max_e1rm", 130), record("Squat", "max_reps", 9),
  ];
  expect(bestPerExercise(records).map((r) => [r.exerciseName, r.recordType])).toEqual([
    ["Bench Press", "max_weight"], ["Squat", "max_e1rm"],
  ]);
});

const doneSet = (id: string, extra = {}) => ({
  id, setNumber: 1, weight: 82.5, reps: 8, rir: null, isWarmup: false, durationSeconds: null, distance: null,
  incline: null, ...extra,
});
const workout = {
  startedAt: "2026-12-22T10:00:00Z", endedAt: "2026-12-22T10:52:00Z",
  exercises: [
    { exerciseId: "Bench Press", name: "Bench Press", trackingType: "weight_reps", sets: [doneSet("a")] },
    { exerciseId: "Plank", name: "Plank", trackingType: "duration", sets: [
      doneSet("p", { weight: 0, reps: 0, durationSeconds: 52 }), doneSet("q", { weight: 0, reps: 0, durationSeconds: 65 }),
    ] },
  ],
} as unknown as WorkoutDetail;
const earlier = (exerciseId: string, weight: number, reps: number, durationSeconds: number | null = null) => ({
  exerciseId, weight, reps, durationSeconds,
});

describe("newBests", () => {
  it("tells what the best was before", () => {
    expect(newBests(workout, [benchWeight], [earlier("Bench Press", 80, 8), earlier("Bench Press", 60, 12)]))
      .toMatchObject([{ recordType: "max_weight", value: 82.5, before: 80, set: { id: "a" } }]);
  });

  it("leaves out a saved record that was too low, when you've done better before", () => {
    expect(newBests(workout, [benchWeight], [earlier("Bench Press", 100, 3)])).toEqual([]);
  });

  it("counts the longest hold for timed exercises", () => {
    const bests = newBests(workout, [], [earlier("Plank", 0, 0, 55), earlier("Plank", 0, 0, 40)]);
    expect(bests).toMatchObject([{ exerciseName: "Plank", recordType: "max_duration", value: 65, before: 55 }]);
    expect(headline({ records: bests })).toBe("Longest plank yet");
    expect(newBests(workout, [], [earlier("Plank", 0, 0, 65)])).toEqual([]);
  });

  it("skips exercises you did for the first time", () => {
    expect(newBests(workout, [benchWeight], [])).toEqual([]);
  });
});

it("says how much better a new best is", () => {
  const units = { weightUnit: "kg", distanceUnit: "km" } as const;
  const best = { ...benchWeight, before: 80, set: null };
  expect(describeBest(best, units)).toMatchObject({ value: "82.5\u00a0kg", detail: "Was 80\u00a0kg", gain: "+2.5\u00a0kg" });
  expect(describeBest({ ...best, recordType: "max_reps", value: 9, before: 8 }, units).gain).toBe("+1\u00a0rep");
  expect(describeBest({ ...best, recordType: "max_duration", value: 75, before: 60 }, units).gain).toBe("+0:15");
  // An estimate or a sum isn't a number you'd recognise
  expect(describeBest({ ...best, recordType: "max_e1rm" }, units).gain).toBeNull();
});

describe("summaryText", () => {
  const text = (extra: object) =>
    plain(summaryText({
      workout, bests: [], isFirst: false, volume: 6277, previousVolume: null,
      units: { weightUnit: "kg", distanceUnit: "km" }, ...extra,
    }));

  it("explains the headline", () => {
    const bests: Best[] = newBests(workout, [benchWeight], [earlier("Bench Press", 80, 8)]);
    expect(text({ bests })).toBe("You did 82.5 kg for 8 reps. Your best before was 80 kg.");
    expect(text({ previousVolume: 6000 })).toBe("That's 6,277 kg in 52 minutes.");
    expect(text({})).toBe("You finished 3 sets in 52 minutes.");
    expect(text({ isFirst: true })).toBe(
      "Next time, Stark fills in these weights for you and shows how you compare.",
    );
  });
});

describe("changedExercises", () => {
  const ex = (exerciseId: string, name: string) => ({ exerciseId, name });
  const push = [ex("1", "Bench Press"), ex("2", "Cable Fly")];

  it("describes the change in words", () => {
    expect(changedExercises([ex("1", "Bench Press"), ex("3", "Machine Fly")], push, []))
      .toBe("You swapped cable fly for machine fly.");
    expect(changedExercises([...push, ex("3", "Squat")], push, [])).toBe("You added squat.");
    expect(changedExercises([push[0]], push, [])).toBe("You left out cable fly.");
  });

  it("is quiet when nothing changed, or an exercise was only skipped", () => {
    expect(changedExercises(push.toReversed(), push, [])).toBeNull();
    expect(changedExercises([push[0]], push, ["2"])).toBeNull();
  });
});
