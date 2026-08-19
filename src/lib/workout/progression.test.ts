import { describe, expect, it } from "vitest";
import { applyDoubleProgression, lastSetAtTopWeight, topSetForProgression } from "./progression";

describe("applyDoubleProgression", () => {
  it("adds a rep when the last set is below the rep target", () => {
    const result = applyDoubleProgression({ weight: 60, reps: 8 }, { reps: 8 }, "weight_reps", 2.5, 9);
    expect(result).toEqual({ weight: 60, reps: 9 });
  });

  it("increases weight and resets reps once the last set meets the rep target", () => {
    const result = applyDoubleProgression({ weight: 60, reps: 8 }, { reps: 9 }, "weight_reps", 2.5, 9);
    expect(result).toEqual({ weight: 62.5, reps: 8 });
  });

  it("falls back to the top set's reps when no last set is given", () => {
    const result = applyDoubleProgression({ weight: 60, reps: 9 }, undefined, "weight_reps", 2.5, 9);
    expect(result).toEqual({ weight: 62.5, reps: 9 });
  });

  it("leaves duration/cardio exercises unchanged", () => {
    const result = applyDoubleProgression({ weight: 60, reps: 9 }, { reps: 9 }, "cardio", 2.5, 9);
    expect(result).toEqual({ weight: 60, reps: 9 });
  });

  it("returns zeros when there is no top set", () => {
    const result = applyDoubleProgression(undefined, undefined, "weight_reps", 2.5, 9);
    expect(result).toEqual({ weight: 0, reps: 0 });
  });

  it("repeats the same reps when the last set falls short of the prescribed reps, instead of creeping up", () => {
    // Reported bug: 6/6/5 was bumping the target to 7/7/7 instead of staying at 6/6/6.
    const result = applyDoubleProgression({ weight: 40, reps: 6 }, { reps: 5 }, "weight_reps", 2.5, 8);
    expect(result).toEqual({ weight: 40, reps: 6 });
  });

  it("adds a rep instead of increasing weight when maxed out, even past the rep target", () => {
    const result = applyDoubleProgression({ weight: 60, reps: 12 }, { reps: 12 }, "weight_reps", 2.5, 9, true);
    expect(result).toEqual({ weight: 60, reps: 13 });
  });

  it("still repeats the same reps when maxed out and the last set fell short", () => {
    const result = applyDoubleProgression({ weight: 60, reps: 12 }, { reps: 10 }, "weight_reps", 2.5, 9, true);
    expect(result).toEqual({ weight: 60, reps: 12 });
  });

  it("never increases weight while maxed out, no matter how many reps were hit", () => {
    const result = applyDoubleProgression({ weight: 60, reps: 12 }, { reps: 20 }, "weight_reps", 2.5, 9, true);
    expect(result).toEqual({ weight: 60, reps: 13 });
  });
});

describe("topSetForProgression", () => {
  it("returns the set with the highest weight", () => {
    const sets = [{ weight: 40 }, { weight: 60 }, { weight: 50 }];
    expect(topSetForProgression(sets)).toEqual({ weight: 60 });
  });

  it("returns undefined for empty input", () => {
    expect(topSetForProgression([])).toBeUndefined();
    expect(topSetForProgression(null)).toBeUndefined();
  });
});

describe("lastSetAtTopWeight", () => {
  it("returns the last set at the top weight, ignoring a lighter drop-set after it", () => {
    const sets = [
      { weight: 60, reps: 8 },
      { weight: 60, reps: 9 },
      { weight: 50, reps: 12 }, // drop-set finisher, should not govern progression
    ];
    expect(lastSetAtTopWeight(sets, 60)).toEqual({ weight: 60, reps: 9 });
  });

  it("returns the top set itself, ignoring lighter back-off sets after it", () => {
    const sets = [
      { weight: 80, reps: 9 },
      { weight: 70, reps: 8 },
      { weight: 70, reps: 6 }, // fatigued back-off set, should not mask hitting target on the top set
    ];
    expect(lastSetAtTopWeight(sets, 80)).toEqual({ weight: 80, reps: 9 });
  });

  it("returns undefined for empty input", () => {
    expect(lastSetAtTopWeight([], 60)).toBeUndefined();
    expect(lastSetAtTopWeight(null, 60)).toBeUndefined();
  });
});

describe("template-start progression (integration of the three helpers)", () => {
  // Reproduces the reported bug: user hit 9 reps (>= target) on their top set,
  // but a lighter drop-set/back-off set recorded afterwards used to mask it.
  function nextSetFor(previousSets: { weight: number; reps: number }[], repTarget: number) {
    const topPrev = topSetForProgression(previousSets);
    const lastPrev = topPrev ? lastSetAtTopWeight(previousSets, topPrev.weight) : undefined;
    return applyDoubleProgression(topPrev, lastPrev, "weight_reps", 2.5, repTarget);
  }

  it("increases weight when a drop-set finisher follows the top-weight sets", () => {
    const previousSets = [
      { weight: 60, reps: 8 },
      { weight: 60, reps: 9 },
      { weight: 50, reps: 12 },
    ];
    expect(nextSetFor(previousSets, 9)).toEqual({ weight: 62.5, reps: 8 });
  });

  it("increases weight when a fatigued back-off set follows the top set", () => {
    const previousSets = [
      { weight: 80, reps: 9 },
      { weight: 70, reps: 8 },
      { weight: 70, reps: 6 },
    ];
    expect(nextSetFor(previousSets, 9)).toEqual({ weight: 82.5, reps: 9 });
  });
});
