import { expect, it } from "vitest";
import { MUSCLE_GROUPS, projectRecoveryForDay, type RecoveryEntry } from "./muscle-recovery";
import { recoverySentence, tiredHint, tiredMuscles } from "./recovery-text";

const entries = (...tired: string[]) =>
  MUSCLE_GROUPS.map((muscle, i): RecoveryEntry => ({
    muscle, fatigueScore: tired.includes(muscle) ? 0.5 : 0,
    status: tired.includes(muscle) ? (i % 2 ? "fatigued" : "overtrained") : i % 2 ? "recovering" : "fresh",
    lastTrainedAt: null, hoursSince: null,
  }));

it("hints at muscles that may be tired", () => {
  expect(tiredHint(["back", "biceps"])).toBe("Back and biceps may still be tired");
  expect(tiredHint(["back", "biceps", "legs"])).toBe("Back, biceps and legs may still be tired");
  expect(tiredHint([])).toBeNull();
});

it("sums up recovery in a sentence", () => {
  expect(recoverySentence(entries())).toBe("Everything is ready.");
  expect(recoverySentence(entries("back", "biceps"))).toBe("Back and biceps need another day. The rest is ready.");
  expect(recoverySentence(entries("chest"))).toBe("Chest needs another day. The rest is ready.");
  expect(recoverySentence(entries("legs"))).toBe("Legs need another day. The rest is ready.");
  expect(recoverySentence(entries("back", "biceps", "chest", "core", "legs", "triceps"))).toBe("Most of you needs another day.");
});

it("knows which muscles are tired on a day", () => {
  const recovery: RecoveryEntry[] = [
    { muscle: "back", fatigueScore: 1, status: "overtrained", lastTrainedAt: null, hoursSince: 2 },
    { muscle: "chest", fatigueScore: 0.35, status: "fatigued", lastTrainedAt: null, hoursSince: 50 },
  ];
  // Tuesday, then Wednesday, Friday and next Monday
  expect([2, 3, 5, 1].map((day) => tiredMuscles(recovery, day, 2))).toEqual([["back", "chest"], ["back"], [], []]);
  expect(projectRecoveryForDay(undefined, 3, 2)).toBe("fresh");
});
