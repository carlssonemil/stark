// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useSyncExternalStore } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

// Next keeps useSearchParams in step with replaceState. So does this.
vi.mock("next/navigation", () => ({
  useSearchParams: () => {
    const search = useSyncExternalStore(
      (changed) => {
        window.addEventListener("replaced", changed);
        return () => window.removeEventListener("replaced", changed);
      },
      () => window.location.search,
    );
    return new URLSearchParams(search);
  },
}));

import type { HistoryWorkout } from "@/lib/workout/load-history";
import { HistoryClient } from "./history-client";

const workout = (id: string, day: string, extra: Partial<HistoryWorkout> = {}): HistoryWorkout => ({
  id, day, name: "Push", seconds: 3120, rating: 4, bests: 0, ...extra,
});
const workouts = [
  workout("c", "2026-12-21", { name: "Pull" }), workout("b", "2026-12-17", { name: "Legs", bests: 2 }), workout("a", "2026-11-30"),
];
const show = (list = workouts) => render(<HistoryClient workouts={list} today="2026-12-22" />);
const tap = (name: string | RegExp) => act(async () => void fireEvent.click(screen.getByRole("button", { name })));
const listed = () => screen.queryAllByRole("link").map((l) => l.getAttribute("href"));

beforeEach(() => {
  const replace = History.prototype.replaceState;
  vi.spyOn(window.history, "replaceState").mockImplementation((...args) => {
    replace.apply(window.history, args);
    window.dispatchEvent(new Event("replaced"));
  });
  window.history.replaceState(null, "", "/history");
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

it("lists the month's workouts, and those of a day when you tap it", async () => {
  show();
  expect(listed()).toEqual(["/history/c", "/history/b"]);
  expect(screen.getByText("Thursday 17, 52 min, 2 new bests")).toBeTruthy();
  await tap(/^17 December/);
  expect(listed()).toEqual(["/history/b"]);
  expect(window.location.search).toBe("?month=2026-12&day=2026-12-17");
  await tap("Show all");
  expect(listed()).toHaveLength(2);
});

it("moves between months, but not past the first workout or today", async () => {
  show();
  expect((screen.getByRole("button", { name: "Next month" }) as HTMLButtonElement).disabled).toBe(true);
  await tap("Previous month");
  expect(listed()).toEqual(["/history/a"]);
  expect((screen.getByRole("button", { name: "Previous month" }) as HTMLButtonElement).disabled).toBe(true);
  expect(window.location.search).toBe("?month=2026-11");
});

it("shows two workouts on the same day", async () => {
  show([...workouts, workout("d", "2026-12-21", { name: "Walk" })]);
  await tap(/^21 December/);
  expect(listed()).toEqual(["/history/c", "/history/d"]);
});

it("calls a workout without a template Workout", () => {
  show([workout("x", "2026-12-21", { name: null })]);
  expect(screen.getByRole("link").textContent).toContain("Workout");
});

it("shows no bars for a workout without a rating", () => {
  show([workout("x", "2026-12-21", { rating: null })]);
  expect(screen.queryByRole("img", { name: /Felt/ })).toBeNull();
});

it("shows Rest day when an empty day is tapped", async () => {
  show();
  await tap(/^18 December/);
  expect(screen.getByText("Rest day")).toBeTruthy();
  expect(listed()).toEqual([]);
});

it("tells you about your streak, unless there is none", () => {
  show();
  expect(screen.getByText("You've trained 2 weeks in a row. That's your longest run yet.")).toBeTruthy();
  cleanup();
  show([workout("x", "2026-12-21")]);
  expect(screen.getByText("You've trained 1 week in a row.")).toBeTruthy();
  cleanup();
  show([workout("x", "2026-10-21")]);
  expect(screen.queryByText(/in a row/)).toBeNull();
});

it("shows where to begin without any workouts", () => {
  show([]);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Your workouts will be here");
  expect(screen.getByRole("link", { name: "Import from Fitbod" })).toBeTruthy();
});

it("ignores a month in the address that makes no sense", () => {
  window.history.replaceState(null, "", "/history?month=2099-99&day=soon");
  show();
  expect(listed()).toHaveLength(2);
});
