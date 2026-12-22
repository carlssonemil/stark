import { describe, expect, it } from "vitest";
import {
  dayKey, dayStart, fromLocalInput, isTimeZone, relativeDay, toLocalInput, weekDays, weekday, weekStreaks,
} from "./dates";

describe("days in the user's time zone", () => {
  it("picks the day the phone shows", () => {
    // 22 December 23:30 UTC is already the 23rd in Stockholm
    expect(dayKey("2026-12-22T23:30:00Z", "Europe/Stockholm")).toBe("2026-12-23");
    expect(dayKey("2026-12-22T23:30:00Z", "America/New_York")).toBe("2026-12-22");
    expect(dayKey(new Date("2026-01-01T00:00:00Z"), "UTC")).toBe("2026-01-01");
  });

  it("starts weeks on Monday", () => {
    // Sunday belongs to the week before
    expect(weekDays("2026-12-27")).toEqual([
      "2026-12-21", "2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27",
    ]);
    expect(weekDays("2026-12-21")[0]).toBe("2026-12-21");
  });

  it("numbers weekdays like the schedule, with Sunday as 0", () => {
    expect(weekday("2026-12-27")).toBe(0);
    expect(weekday("2026-12-22")).toBe(2);
  });

  it("finds midnight when the clocks change", () => {
    expect(dayStart("2026-03-29", "Europe/Stockholm").toISOString()).toBe("2026-03-28T23:00:00.000Z");
    expect(dayStart("2026-03-30", "Europe/Stockholm").toISOString()).toBe("2026-03-29T22:00:00.000Z");
    expect(dayStart("2026-12-22", "America/New_York").toISOString()).toBe("2026-12-22T05:00:00.000Z");
    expect(dayStart("2026-12-22", "Pacific/Auckland").toISOString()).toBe("2026-12-21T11:00:00.000Z");
  });

  it("recognises real time zones", () => {
    expect(isTimeZone("Europe/Stockholm")).toBe(true);
    expect(isTimeZone("Europe/Atlantis")).toBe(false);
    expect(isTimeZone("")).toBe(false);
  });
});

describe("weekStreaks", () => {
  it("isn't broken by not having trained yet this week", () => {
    expect(weekStreaks(["2026-12-08", "2026-12-15"], "2026-12-22")).toEqual({ current: 2, longest: 2 });
  });

  it("counts this week once you've trained", () => {
    expect(weekStreaks(["2026-12-15", "2026-12-21", "2026-12-22"], "2026-12-22")).toEqual({ current: 2, longest: 2 });
  });

  it("starts over after a missed week, but remembers the longest", () => {
    const days = ["2026-10-05", "2026-10-12", "2026-10-19", "2026-12-15"];
    expect(weekStreaks(days, "2026-12-22")).toEqual({ current: 1, longest: 3 });
    expect(weekStreaks(["2026-12-01"], "2026-12-22")).toEqual({ current: 0, longest: 1 });
  });

  it("is zero without workouts", () => {
    expect(weekStreaks([], "2026-12-22")).toEqual({ current: 0, longest: 0 });
  });
});

it("says how long ago a day was", () => {
  expect(relativeDay("2026-12-22", "2026-12-22")).toBe("today");
  expect(relativeDay("2026-12-21", "2026-12-22")).toBe("yesterday");
  expect(relativeDay("2026-12-16", "2026-12-22")).toBe("on Wednesday");
  expect(relativeDay("2026-12-15", "2026-12-22")).toBe("15\u00a0December");
  expect(relativeDay("2025-12-15", "2026-12-22")).toBe("15\u00a0December 2025");
});

describe("date and time fields", () => {
  it("shows a moment as the phone's clock does, and reads it back", () => {
    expect(toLocalInput("2026-12-21T16:30:00Z", "Europe/Stockholm")).toBe("2026-12-21T17:30");
    expect(fromLocalInput("2026-12-21T17:30", "Europe/Stockholm")?.toISOString()).toBe("2026-12-21T16:30:00.000Z");
    expect(fromLocalInput("2026-07-01T00:15", "Europe/Stockholm")?.toISOString()).toBe("2026-06-30T22:15:00.000Z");
  });

  it("uses the right offset close to when the clocks change", () => {
    expect(fromLocalInput("2026-03-29T01:30", "Europe/Stockholm")?.toISOString()).toBe("2026-03-29T00:30:00.000Z");
    expect(fromLocalInput("2026-03-29T03:30", "Europe/Stockholm")?.toISOString()).toBe("2026-03-29T01:30:00.000Z");
  });

  it("is null when the field is empty", () => {
    expect(fromLocalInput("", "UTC")).toBeNull();
  });
});
