import { describe, it, expect } from "vitest";
import {
  calcE1RM,
  calcSetVolume,
  calcTotalVolume,
  isNewPR,
  calcFatigueScore,
  fatigueStatus,
} from "./workout-math";

// ---------------------------------------------------------------------------
// calcE1RM — Epley formula
// ---------------------------------------------------------------------------
describe("calcE1RM", () => {
  it("returns the weight itself for a single rep", () => {
    expect(calcE1RM(100, 1)).toBe(100);
  });

  it("applies the Epley formula for multiple reps (100 kg × 10 reps)", () => {
    // 100 * (1 + 10/30) = 100 * 1.333... = 133.3
    expect(calcE1RM(100, 10)).toBeCloseTo(133.3, 0);
  });

  it("returns 0 when weight is 0", () => {
    expect(calcE1RM(0, 10)).toBe(0);
  });

  it("returns 0 when reps is 0", () => {
    expect(calcE1RM(100, 0)).toBe(0);
  });

  it("returns 0 for negative weight", () => {
    expect(calcE1RM(-50, 5)).toBe(0);
  });

  it("rounds to one decimal place", () => {
    // 80 * (1 + 5/30) = 80 * 1.1666... = 93.3
    expect(calcE1RM(80, 5)).toBe(93.3);
  });
});

// ---------------------------------------------------------------------------
// calcSetVolume
// ---------------------------------------------------------------------------
describe("calcSetVolume", () => {
  it("multiplies weight by reps", () => {
    expect(calcSetVolume(80, 8)).toBe(640);
  });

  it("returns 0 when weight is 0", () => {
    expect(calcSetVolume(0, 10)).toBe(0);
  });

  it("returns 0 when reps is 0", () => {
    expect(calcSetVolume(80, 0)).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// calcTotalVolume
// ---------------------------------------------------------------------------
describe("calcTotalVolume", () => {
  it("sums volume across all sets", () => {
    const sets = [
      { weight: 100, reps: 5 }, // 500
      { weight: 90, reps: 8 },  // 720
      { weight: 80, reps: 10 }, // 800
    ];
    expect(calcTotalVolume(sets)).toBe(2020);
  });

  it("returns 0 for an empty set list", () => {
    expect(calcTotalVolume([])).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// isNewPR
// ---------------------------------------------------------------------------
describe("isNewPR", () => {
  it("returns true when there is no existing PR", () => {
    expect(isNewPR(100, undefined)).toBe(true);
  });

  it("returns true when new value exceeds the existing PR", () => {
    expect(isNewPR(110, 100)).toBe(true);
  });

  it("returns false when new value matches the existing PR", () => {
    expect(isNewPR(100, 100)).toBe(false);
  });

  it("returns false when new value is below the existing PR", () => {
    expect(isNewPR(90, 100)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// calcFatigueScore
// ---------------------------------------------------------------------------
describe("calcFatigueScore", () => {
  it("returns 0 when the muscle has had 72+ hours of recovery", () => {
    expect(calcFatigueScore(72, 3000)).toBe(0);
  });

  it("returns 0 when volume is 0 (no prior training)", () => {
    expect(calcFatigueScore(0, 0)).toBe(0);
  });

  it("returns 1 for maximum fatigue (0 hours + maxed volume)", () => {
    // decay = 1, volumeFactor = min(1, 5000/3000) = 1
    expect(calcFatigueScore(0, 5000)).toBe(1);
  });

  it("decays to 0.5 at 36 hours with full volume", () => {
    // decay = 1 - 36/72 = 0.5; volumeFactor = 1
    expect(calcFatigueScore(36, 3000)).toBeCloseTo(0.5, 2);
  });

  it("scales proportionally with volume below threshold", () => {
    // decay = 1; volumeFactor = 1500/3000 = 0.5
    expect(calcFatigueScore(0, 1500)).toBeCloseTo(0.5, 2);
  });
});

// ---------------------------------------------------------------------------
// fatigueStatus
// ---------------------------------------------------------------------------
describe("fatigueStatus", () => {
  it('"fresh" for score 0 (no fatigue)', () => {
    expect(fatigueStatus(0)).toBe("fresh");
  });

  it('"fresh" for score just below 0.1', () => {
    expect(fatigueStatus(0.09)).toBe("fresh");
  });

  it('"recovering" for score 0.2', () => {
    expect(fatigueStatus(0.2)).toBe("recovering");
  });

  it('"fatigued" for score 0.5', () => {
    expect(fatigueStatus(0.5)).toBe("fatigued");
  });

  it('"overtrained" for score 0.8', () => {
    expect(fatigueStatus(0.8)).toBe("overtrained");
  });

  it('"overtrained" for score 1 (maximum)', () => {
    expect(fatigueStatus(1)).toBe("overtrained");
  });
});
