import { describe, expect, it } from "vitest";
import { dayKey } from "@/lib/dates";
import { activeText, homeState, listStart, startedAgo, type CompletedSession, type HomeInput, type ScheduleDay } from "./home";
import { bench, pair, squat } from "@/components/workout/test-fixtures";

const template = (id: string, name: string): ScheduleDay["template"] => ({ id, name, exercises: [] });
const push = { weekday: 2, template: template("push", "Push") };
const legs = { weekday: 4, template: template("legs", "Legs") };
const done: CompletedSession = {
  id: "s1", name: "Push", startedAt: "2026-12-22T16:00:00Z", endedAt: "2026-12-22T16:52:00Z", volume: 7620,
};
// 22 December 2026 is a Tuesday
const input = (extra: Partial<HomeInput> = {}): HomeInput => ({
  today: "2026-12-22", active: null, completedToday: null, schedule: [push, legs], sessionDays: [], templateCount: 2, ...extra,
});

describe("homeState", () => {
  it("shows the workout in progress above everything else", () => {
    const active = { id: "a", name: "Push", startedAt: "2026-12-22T17:00:00Z", exercises: [] };
    expect(homeState(input({ active, completedToday: done })).kind).toBe("active");
  });

  it("knows it's Wednesday in Stockholm while the server says Tuesday", () => {
    const now = new Date("2026-12-22T23:30:00Z");
    const wednesday = { weekday: 3, template: template("pull", "Pull") };
    const state = homeState(input({ today: dayKey(now, "Europe/Stockholm"), schedule: [push, wednesday] }));
    expect(state).toMatchObject({ kind: "planned", template: { name: "Pull" } });
    expect(state.week.findIndex((d) => d.isToday)).toBe(2);
  });

  it("shows done, not planned, once you've trained today", () => {
    const state = homeState(input({ completedToday: done, sessionDays: ["2026-12-22"] }));
    expect(state.kind).toBe("done");
    expect(state.week[1]).toMatchObject({ state: "done", isToday: true });
  });

  it("only calls it a rest day when you have a plan", () => {
    expect(homeState(input({ today: "2026-12-23" }))).toMatchObject({ kind: "rest", next: { name: "Legs", when: "tomorrow" } });
    expect(homeState(input({ today: "2026-12-25" }))).toMatchObject({ kind: "rest", next: { name: "Push", when: "on Tuesday" } });
    expect(homeState(input({ schedule: [] })).kind).toBe("unplanned");
    expect(homeState(input({ schedule: [], templateCount: 0 })).kind).toBe("no-templates");
  });

  it("leaves a missed day as a small dot, without blame", () => {
    const state = homeState(input({ today: "2026-12-23", sessionDays: ["2026-12-21"] }));
    expect(state.week.map((d) => d.state)).toEqual(["done", "rest", "rest", "planned", "rest", "rest", "rest"]);
  });
});

it("names the first exercises and counts the rest", () => {
  expect(listStart([])).toBe("This template has no exercises yet.");
  expect(listStart(["Barbell Bench Press"])).toBe("Barbell bench press.");
  expect(listStart(["Squat", "Leg Curl"])).toBe("Squat and leg curl.");
  expect(listStart(["Squat", "Leg Curl", "Calf Raise"])).toBe("Squat, leg curl and calf raise.");
  expect(listStart(["Squat", "Leg Curl", "Calf Raise", "Plank"])).toBe("Squat, leg curl and 2\u00a0more.");
});

describe("activeText", () => {
  const units = { weightUnit: "kg", distanceUnit: "km" } as const;
  it("says how far you got and what's next", () => {
    expect(activeText([bench(2), squat()], units)).toBe("You've done 2 of 7 sets. Next is bench press at 82.5\u00a0kg.");
    expect(activeText([bench(4), ...pair()], units)).toBe("You've done 4 of 10 sets. Next is cable fly at 20\u00a0kg.");
  });
  it("handles nothing left and nothing added", () => {
    expect(activeText([bench(4)], units)).toBe("You've done every set.");
    expect(activeText([], units)).toBe("You haven't added any exercises yet.");
  });
});

it("says how long ago the workout started", () => {
  const start = "2026-12-22T17:00:00Z";
  const after = (minutes: number) => new Date(Date.parse(start) + minutes * 60_000);
  expect(startedAgo(start, after(0.5))).toBe("Started just now");
  expect(startedAgo(start, after(1))).toBe("Started 1 minute ago");
  expect(startedAgo(start, after(24))).toBe("Started 24 minutes ago");
  expect(startedAgo(start, after(90))).toBe("Started 1 hour ago");
  expect(startedAgo(start, after(60 * 23))).toBe("Started 23 hours ago");
  expect(startedAgo(start, after(60 * 50))).toBe("Started 2 days ago");
});
