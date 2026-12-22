import { describe, expect, it } from "vitest";
import { exerciseName, formatClock, formatMinutes, formatNumber, formatWeight, joinNames, midSentence, parseClock } from "./format";

describe("numbers", () => {
  it("writes weights with the user's unit on the same line", () => {
    expect(formatWeight(1247.5, "lbs")).toBe("1,247.5\u00a0lbs");
    expect(formatWeight(82.5, "kg")).toBe("82.5\u00a0kg");
  });

  it("keeps two decimals only for 1.25 steps", () => {
    expect(formatNumber(41.25)).toBe("41.25");
    expect(formatNumber(82.333)).toBe("82.3");
    expect(formatNumber(100)).toBe("100");
    expect(formatNumber(0.1 + 0.2)).toBe("0.3");
  });

  it("writes durations as a clock", () => {
    expect(formatClock(65)).toBe("1:05");
    expect(formatClock(3725)).toBe("1:02:05");
    expect(formatClock(0)).toBe("0:00");
    expect(formatClock(-3)).toBe("0:00");
  });
});

describe("names", () => {
  it("joins superset names with &", () => {
    expect(joinNames(["Cable fly", "Triceps pushdown"])).toBe("Cable fly & triceps pushdown");
    expect(joinNames(["Plank", "EZ bar curl"])).toBe("Plank & EZ bar curl");
    expect(joinNames(["Plank", "Romanian Deadlift"])).toBe("Plank & Romanian deadlift");
  });

  it("shows stored names in sentence case", () => {
    expect(exerciseName("Barbell Bench Press")).toBe("Barbell bench press");
    expect(exerciseName("Push-Up")).toBe("Push-up");
    expect(exerciseName("EZ-Bar Skull Crusher")).toBe("EZ-bar skull crusher");
    expect(exerciseName("T-Bar Row")).toBe("T-bar row");
    expect(exerciseName("Dumbbell Bulgarian Split Squat")).toBe("Dumbbell Bulgarian split squat");
    expect(exerciseName("Smith Machine Row")).toBe("Smith machine row");
  });

  it("leaves names with their own capitals alone", () => {
    expect(exerciseName("JM Press")).toBe("JM press");
    expect(exerciseName("Seated McGill Press")).toBe("Seated McGill press");
  });

  it("lowercases a name in the middle of a sentence", () => {
    expect(midSentence("Bench Press")).toBe("bench press");
    expect(midSentence("Smith Machine Row")).toBe("Smith machine row");
    expect(midSentence("Walking - Treadmill")).toBe("treadmill walking");
    expect(exerciseName("Walking - Treadmill")).toBe("Walking - treadmill");
    expect(midSentence("T-Bar Row")).toBe("T-bar row");
  });
});

it("reads times however they're typed", () => {
  expect(parseClock("1:05", "seconds")).toBe(65);
  // The number pad on iPhone has a decimal sign, but no colon.
  expect(parseClock("1,05", "seconds")).toBe(65);
  expect(parseClock("90", "seconds")).toBe(90);
  expect(parseClock("12", "minutes")).toBe(720);
  expect(parseClock("1:02:05", "minutes")).toBe(3725);
  expect(parseClock("", "seconds")).toBeNaN();
  expect(parseClock("abc", "seconds")).toBeNaN();
});

it("writes how long a workout took", () => {
  expect(formatMinutes(52 * 60 + 20)).toBe("52\u00a0min");
  expect(formatMinutes(72 * 60)).toBe("1\u00a0h\u00a012\u00a0min");
  expect(formatMinutes(7200)).toBe("2\u00a0h");
  expect(formatMinutes(20)).toBe("1\u00a0min");
});
