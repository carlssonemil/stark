import { describe, expect, it } from "vitest";
import type { WorkoutExercise, WorkoutSet } from "@/stores/workout-store";
import { getItems, nextStep, restAfter, suggestNext } from "./items";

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
