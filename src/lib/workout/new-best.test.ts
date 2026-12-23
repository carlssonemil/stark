import { expect, it } from "vitest";
import { findBests } from "./detect-prs";
import { repsToNewBest } from "./new-best";

const lift = (weight: number, reps: number) => ({ weight, reps });
const earlier = findBests([lift(80, 8), lift(40, 15)]);

it("counts the reps to a new best", () => {
  expect(repsToNewBest(lift(80, 9), earlier, [])).toBe(0);
  expect(repsToNewBest(lift(80, 8), earlier, [])).toBe(1);
  expect(repsToNewBest(lift(80, 7), earlier, [])).toBe(2);
  expect(repsToNewBest(lift(80, 6), earlier, [])).toBeNull();
});

it("knows a weight you've never lifted is a best", () => {
  expect(repsToNewBest(lift(82.5, 1), earlier, [])).toBe(0);
});

it("counts sets from today", () => {
  expect(repsToNewBest(lift(80, 9), earlier, [lift(80, 9)])).toBe(1);
});

it("counts reps without weight", () => {
  const pullUps = findBests([lift(0, 12)]);
  expect(repsToNewBest(lift(0, 11), pullUps, [])).toBe(2);
  expect(repsToNewBest(lift(0, 13), pullUps, [])).toBe(0);
});
