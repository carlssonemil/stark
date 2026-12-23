import { describe, expect, it } from "vitest";

import { addDays } from "@/lib/dates";
import {
  achievementTitle, closeText, describeGoal, earnedIn, findAchievements, type AchievementWorkout, type Lift,
} from "./achievements";

const START = "2024-01-01"; // A Monday
const press = (weight: number): Lift => ({ exerciseId: "press", name: "Machine Shoulder Press", weight });
/** One workout every `gap` days. */
const train = (count: number, extra: (i: number) => Partial<AchievementWorkout> = () => ({}), gap = 7): AchievementWorkout[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `w${i + 1}`, day: addDays(START, i * gap), lifted: 0, minutes: 0, lifts: [], ...extra(i),
  }));
const lastDay = (workouts: AchievementWorkout[]) => workouts[workouts.length - 1].day;
const find = (workouts: AchievementWorkout[], unit: "kg" | "lbs" = "kg", today = lastDay(workouts)) =>
  findAchievements(workouts, unit, today);
const keys = (workouts: AchievementWorkout[], unit?: "kg" | "lbs") => find(workouts, unit).earned.map((a) => a.key);
const plain = (text: string | null) => text?.replaceAll("\u00a0", " ") ?? null;

describe("findAchievements", () => {
  it("has nothing to show before the first workout", () => {
    const { earned, next } = findAchievements([], "kg", START);
    expect(earned).toEqual([]);
    expect(next.map((g) => [g.kind, g.now, g.goal])).toEqual([
      ["workouts", 0, 10], ["lifted", 0, 50], ["hours", 0, 50], ["weeks", 0, 10],
    ]);
  });

  it("counts workouts, and says which one earned it", () => {
    const { earned } = find(train(250, undefined, 1));
    expect(earned.filter((a) => a.kind === "workouts").map((a) => [a.value, a.workoutId])).toEqual([
      [200, "w200"], [100, "w100"], [50, "w50"], [10, "w10"],
    ]);
  });

  it("can earn several totals in one workout", () => {
    expect(keys(train(1, () => ({ lifted: 120_000, minutes: 60 * 50 })))).toEqual(["lifted-100", "lifted-50", "hours-50"]);
    expect(keys(train(1, () => ({ lifted: 120_000 })), "lbs")).toEqual(["lifted-100"]);
  });

  it("counts weeks in a row once, even when a new streak gets there again", () => {
    const first = train(10);
    const second = train(12).map((w) => ({ ...w, id: `x${w.id}`, day: addDays(w.day, 7 * 20) }));
    const { earned, next } = find([...first, ...second]);
    expect(earned.filter((a) => a.kind === "weeks").map((a) => a.workoutId)).toEqual(["w10"]);
    expect(next.find((g) => g.kind === "weeks")).toMatchObject({ now: 12, goal: 20 });
    expect(find(first, "kg", addDays(lastDay(first), 14)).next.find((g) => g.kind === "weeks")?.now).toBe(0);
  });

  it("gives a year to the first workout after it", () => {
    const years = find([START, "2024-12-31", "2025-01-03", "2026-01-01"].map((day, i) => ({ ...train(1)[0], id: `w${i}`, day })));
    expect(years.earned.map((a) => [a.key, a.day])).toEqual([["years-2", "2026-01-01"], ["years-1", "2025-01-03"]]);
  });

  it("counts your first 50 kg once, and an exercise only after 10 workouts", () => {
    expect(keys(train(9, () => ({ lifts: [press(110)] })))).toEqual(["lift-first-50"]);
    const { earned } = find(train(12, (i) => ({ lifts: [press(i < 11 ? 60 : 150), { ...press(55), exerciseId: "row", name: "Row" }] }), 1));
    expect(earned.filter((a) => a.kind === "lift").map((a) => [a.key, a.workoutId])).toEqual([
      ["lift-press-150", "w12"], ["lift-press-100", "w12"], ["lift-first-50", "w1"],
    ]);
    expect(plain(earned[0].story)).toBe("You started at 60 kg in January.");
  });

  it("puts what's closest first, with one exercise you still do", () => {
    const workouts = train(30, (i) => ({
      lifts: [press(95), ...(i < 10 ? [{ exerciseId: "old", name: "Squat", weight: 99 }] : [])],
    }));
    const [closest, ...others] = find(workouts).next;
    expect(closest).toMatchObject({ kind: "lift", exercise: "Machine Shoulder Press", now: 95, goal: 100 });
    expect(others.some((g) => g.kind === "lift")).toBe(false);
  });
});

describe("earnedIn", () => {
  const moment = (workouts: AchievementWorkout[], id: string) => {
    const result = earnedIn(id, find(workouts).earned, "kg");
    return result && [result.achievement.key, plain(result.text)];
  };

  it("tells what's next", () => {
    const workouts = train(100, undefined, 1);
    expect(moment(workouts, "w99")).toBeNull();
    expect(moment(workouts, "w100")).toEqual(["workouts-100", "Your first workout was on 1 January. Next up is 200."]);
    const first = train(1, () => ({ lifts: [press(60)] }));
    expect(moment(first, "w1")).toEqual(["lift-first-50", "Your first time lifting 50 kg. Next up is 100 kg."]);
  });

  it("mentions the others, but only the highest of each kind", () => {
    const workouts = train(10, (i) => ({ lifts: [press(i < 9 ? 60 : 150)], lifted: i < 9 ? 0 : 120_000 }), 1);
    expect(moment(workouts, "w10")).toEqual([
      "lift-press-150",
      "You started at 60 kg in January. You also reached 10 workouts and 100 tonnes lifted.",
    ]);
  });
});

it("writes titles and goals", () => {
  const title = (kind: Parameters<typeof achievementTitle>[0]["kind"], value: number, unit: "kg" | "lbs" = "kg") =>
    plain(achievementTitle({ kind, value, exercise: "Machine Shoulder Press" }, unit));
  expect(title("lift", 100)).toBe("100 kg machine shoulder press");
  expect(title("lifted", 2000)).toBe("2,000 tonnes lifted");
  expect(title("lifted", 2000, "lbs")).toBe("2,000,000 lbs lifted");
  expect(title("years", 1)).toBe("1 year of training");
  expect(title("workouts", 400)).toBe("400 workouts");
  expect(describeGoal({ key: "", kind: "hours", now: 499.9, goal: 500 }, "kg")).toEqual({ label: "Time", value: "499 of 500 hours" });
  expect(describeGoal({ key: "", kind: "lift", now: 97.5, goal: 100, exercise: "Leg Press" }, "kg"))
    .toEqual({ label: "Leg press", value: "97.5 of 100 kg" });
});

describe("closeText", () => {
  const close = (workouts: AchievementWorkout[], ids: string[] = [], today = addDays(lastDay(workouts), 1)) =>
    plain(closeText(workouts, ids, "kg", today));

  it("only says something when today's workout can get you there", () => {
    expect(plain(closeText([], [], "kg", START))).toBeNull();
    expect(close(train(12, () => ({ lifts: [press(95)] })), ["press"])).toBe("You're 5 kg from a 100 kg machine shoulder press.");
    expect(close(train(12, () => ({ lifts: [press(94)] })), ["press"])).toBeNull();
    // Not in today's workout
    expect(close(train(12, () => ({ lifts: [press(95)] })))).toBeNull();
    // Too few workouts to count
    expect(close(train(5, () => ({ lifts: [press(95)] })), ["press"])).toBeNull();
  });

  it("knows when a total is one workout away", () => {
    expect(close(train(49, undefined, 1))).toBe("This will be workout number 50.");
    expect(close(train(12, () => ({ lifted: 4000 }), 1))).toBe("You're 2,000 kg from 50 tonnes lifted.");
    expect(close(train(33, () => ({ minutes: 90 }), 1))).toBe("You're 30 min from 50 hours of training.");
  });

  it("asks for the week that completes a streak, until you've trained in it", () => {
    const workouts = [...train(19), { ...train(1)[0], id: "extra", day: addDays(START, 18 * 7 + 1) }];
    expect(close(workouts, [], addDays(START, 19 * 7))).toBe("Train today to make it 20 weeks in a row.");
    expect(close(workouts, [], addDays(START, 18 * 7 + 3))).toBeNull();
  });
});
