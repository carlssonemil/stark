import { describe, expect, it } from "vitest";
import type { WorkoutExercise, WorkoutSet } from "@/stores/workout-store";
import { getItems, lastRound, nextStep, restAfter, startingItem, stepFor, suggestNext } from "./items";

/** Sets as letters: "w" warm-up, "s" working set. Capitals are finished. */
const exercise = (id: string, name: string, sets: string, extra: Partial<WorkoutExercise> = {}) =>
  ({
    sessionExerciseId: id,
    name,
    supersetGroup: null,
    restSeconds: 90,
    sets: [...sets].map((c, i) => ({
      localId: `${id}${i}`,
      isWarmup: c.toLowerCase() === "w",
      completed: c === c.toUpperCase(),
    })) as WorkoutSet[],
    ...extra,
  }) as WorkoutExercise;

const superset = (fly: string, pushdown: string) =>
  getItems([
    exercise("f", "Cable Fly", fly, { supersetGroup: 1, restSeconds: 30 }),
    exercise("p", "Triceps Pushdown", pushdown, { supersetGroup: 1, restSeconds: 60 }),
  ])[0];

describe("getItems", () => {
  it("shows a superset as one item", () => {
    const items = getItems([
      exercise("a", "Bench Press", "Sss"),
      exercise("f", "Cable Fly", "Sss", { supersetGroup: 1 }),
      exercise("p", "Triceps Pushdown", "sss", { supersetGroup: 1 }),
    ]);
    expect(items.map((i) => [i.key, i.name, i.isSuperset, i.done, i.total])).toEqual([
      ["a", "Bench press", false, 1, 3],
      ["f", "Cable fly & triceps pushdown", true, 0, 3],
    ]);
  });

  it("keeps members together even if something is between them", () => {
    const items = getItems([
      exercise("f", "Cable Fly", "s", { supersetGroup: 1 }),
      exercise("a", "Bench Press", "s"),
      exercise("p", "Triceps Pushdown", "s", { supersetGroup: 1 }),
    ]);
    expect(items.map((i) => i.members.map((m) => m.sessionExerciseId))).toEqual([["f", "p"], ["a"]]);
  });

  it("treats a superset with one member left as a normal exercise", () => {
    const [item] = getItems([exercise("f", "Cable Fly", "sss", { supersetGroup: 1 })]);
    expect(item).toMatchObject({ name: "Cable fly", isSuperset: false, total: 3 });
  });

  it("doesn't count warm-ups", () => {
    expect(getItems([exercise("a", "Bench Press", "WwSs")])[0]).toMatchObject({ done: 1, total: 2 });
  });
});

describe("nextStep", () => {
  const next = (item: Parameters<typeof nextStep>[0]) => {
    const step = nextStep(item);
    return step && [step.set.localId, step.position, step.endsRound];
  };

  it("goes round by round in a superset", () => {
    expect(next(superset("sss", "sss"))).toEqual(["f0", 1, false]);
    expect(next(superset("Sss", "sss"))).toEqual(["p0", 1, true]);
    expect(next(superset("Sss", "Sss"))).toEqual(["f1", 2, false]);
  });

  it("does warm-ups first", () => {
    const [item] = getItems([exercise("a", "Bench Press", "Wwss")]);
    expect(next(item)).toEqual(["a1", 2, true]);
    const [ready] = getItems([exercise("a", "Bench Press", "WWss")]);
    expect(next(ready)).toEqual(["a2", 1, true]);
  });

  it("forgets a skipped warm-up once the real sets have started", () => {
    expect(next(getItems([exercise("a", "Bench Press", "wSs")])[0])).toEqual(["a2", 2, true]);
    expect(next(getItems([exercise("a", "Bench Press", "wSS")])[0])).toBeNull();
  });

  it("handles members with different set counts", () => {
    const item = superset("SSs", "SS");
    expect(item).toMatchObject({ total: 3, done: 2 });
    expect(next(item)).toEqual(["f2", 3, true]);
  });

  it("goes back to a set that was undone", () => {
    expect(next(getItems([exercise("a", "Bench Press", "sSs")])[0])).toEqual(["a0", 1, true]);
  });
});

describe("restAfter", () => {
  const rest = (item: Parameters<typeof nextStep>[0]) => restAfter(item, nextStep(item)!);

  it("rests after a round, not between members", () => {
    expect(rest(superset("sss", "sss"))).toBeNull();
    expect(rest(superset("Sss", "sss"))).toBe(60);
  });

  it("doesn't rest after the last set", () => {
    expect(rest(superset("SSS", "SSs"))).toBeNull();
    expect(rest(getItems([exercise("a", "Bench Press", "SSs")])[0])).toBeNull();
  });

  it("rests after a warm-up", () => {
    expect(rest(getItems([exercise("a", "Bench Press", "wss")])[0])).toBe(90);
  });

  it("doesn't rest when the rest length is zero", () => {
    expect(rest(getItems([exercise("a", "Treadmill", "ss", { restSeconds: 0 })])[0])).toBeNull();
  });
});

describe("suggestNext", () => {
  const items = (...sets: string[]) => getItems(sets.map((s, i) => exercise(`e${i}`, `Exercise ${i}`, s)));

  it("suggests the next unfinished item, then wraps around", () => {
    expect(suggestNext(items("s", "S", "S", "s"), "e1")?.key).toBe("e3");
    expect(suggestNext(items("s", "S", "S", "S"), "e1")?.key).toBe("e0");
  });

  it("suggests nothing when everything is done", () => {
    expect(suggestNext(items("S", "S"), "e1")).toBeNull();
    expect(suggestNext([], "e1")).toBeNull();
  });
});

describe("lastRound", () => {
  const finish = (e: WorkoutExercise, times: Record<number, string>) => ({
    ...e,
    sets: e.sets.map((s, i) => (times[i] ? { ...s, completed: true, completedAt: times[i] } : s)),
  });

  it("is both sets of a superset's round", () => {
    const [item] = getItems([
      finish(exercise("f", "Cable Fly", "ss", { supersetGroup: 1 }), { 0: "2026-01-01T10:00:00Z" }),
      finish(exercise("p", "Triceps Pushdown", "ss", { supersetGroup: 1 }), { 0: "2026-01-01T10:01:00+00:00" }),
    ]);
    expect(lastRound(item).map((r) => r.set.localId)).toEqual(["f0", "p0"]);
  });

  it("ends with the set that was finished last", () => {
    const [item] = getItems([
      finish(exercise("a", "Bench Press", "sss"), { 0: "2026-01-01T10:05:00Z", 1: "2026-01-01T10:00:00Z" }),
    ]);
    expect(lastRound(item).map((r) => r.set.localId)).toEqual(["a0"]);
  });

  it("is a warm-up when that came last", () => {
    const [item] = getItems([finish(exercise("a", "Bench Press", "wss"), { 0: "2026-01-01T10:00:00Z" })]);
    expect(lastRound(item).map((r) => r.set.isWarmup)).toEqual([true]);
  });
});

describe("startingItem", () => {
  const at = (e: WorkoutExercise, completedAt: string) => ({
    ...e,
    sets: e.sets.map((s) => (s.completed ? { ...s, completedAt } : s)),
  });
  const items = getItems([
    at(exercise("a", "Bench Press", "SS"), "2026-01-01T10:00:00Z"),
    exercise("b", "Squat", "ss"),
    at(exercise("c", "Row", "Ss"), "2026-01-01T10:10:00Z"),
  ]);

  it("goes back to the exercise that is resting", () => {
    expect(startingItem(items, "b")?.key).toBe("b");
  });
  it("otherwise continues with what you did last", () => {
    expect(startingItem(items, null)?.key).toBe("c");
  });
  it("otherwise takes the first unfinished one", () => {
    expect(startingItem(items.slice(0, 2), null)?.key).toBe("b");
  });
});

describe("stepFor", () => {
  it("describes a set picked out of order", () => {
    const [item] = getItems([exercise("a", "Bench Press", "wSss")]);
    expect(stepFor(item, "a3")).toMatchObject({ position: 3, endsRound: true });
    expect(stepFor(item, "a0")).toMatchObject({ position: 1, set: { isWarmup: true } });
    expect(stepFor(item, "gone")).toBeNull();
  });

  it("only rests when the partner's set in that round is done", () => {
    expect(stepFor(superset("sss", "Sss"), "f0")).toMatchObject({ endsRound: true });
    expect(stepFor(superset("sss", "Sss"), "f1")).toMatchObject({ endsRound: false });
  });
});
