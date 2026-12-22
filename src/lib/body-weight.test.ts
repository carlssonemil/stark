import { expect, it } from "vitest";
import { describeChange, weightPoints } from "./body-weight";

const at = (day: string, weight: number, time = "07:00") => ({ id: day + time, weight, loggedAt: `${day}T${time}:00Z` });
const TODAY = "2026-12-22";

it("has one point a day, the last one logged, oldest first", () => {
  const logs = [at("2026-12-20", 80), at("2026-12-20", 80.6, "20:00"), at("2026-12-01", 81)];
  expect(weightPoints(logs, "UTC", TODAY)).toEqual([
    { day: "2026-12-01", value: 81 },
    { day: "2026-12-20", value: 80.6 },
  ]);
});

it("leaves out what's older than 12 weeks, but always has the latest", () => {
  expect(weightPoints([at("2026-01-01", 90), at("2026-02-01", 89)], "UTC", TODAY)).toEqual([{ day: "2026-02-01", value: 89 }]);
});

it("says how much it changed, and since when", () => {
  const change = (...values: number[]) =>
    describeChange(values.map((value, i) => ({ day: `2026-12-0${i + 1}`, value })), "kg", TODAY);
  expect(change(81.2, 80)).toBe("Down 1.2\u00a0kg since 1\u00a0December");
  expect(change(80, 80.5)).toBe("Up 0.5\u00a0kg since 1\u00a0December");
  expect(change(80, 81, 80)).toBe("Same as on 1\u00a0December");
  expect(change(80)).toBe("Logged on 1\u00a0December");
});
