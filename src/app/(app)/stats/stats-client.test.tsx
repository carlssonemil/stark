// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it } from "vitest";

import type { ExerciseProgress, Progress } from "@/lib/workout/load-progress";
import type { ExerciseBest, ProgressWorkout } from "@/lib/workout/progress";
import { useProgressStore } from "@/stores/progress-store";
import { StatsClient } from "./stats-client";

const today = "2026-12-22";
const best = (extra: Partial<ExerciseBest>): ExerciseBest => ({
  kind: "heaviest", value: 100, day: "2026-12-01", beaten: true,
  set: { weight: 100, reps: 5, durationSeconds: null, isWarmup: false, completed: true }, ...extra,
});
const exercise = (id: string, values: [string, number][], extra: Partial<ExerciseProgress> = {}): ExerciseProgress => ({
  id, name: id, muscle: "chest", equipment: "barbell", trackingType: "weight_reps", measure: "e1rm",
  points: values.map(([day, value]) => ({ day, value })), lastWeight: 90, bests: [], ...extra,
});
const workout = (day: string): ProgressWorkout => ({ day, lifted: 5000, minutes: 60, rating: null, setsByMuscle: { chest: 4 } });
const bench = exercise("Bench Press", [["2026-10-20", 100], ["2026-12-05", 108], ["2026-12-20", 110]]);
const workouts = [workout("2026-10-20"), workout("2026-12-05"), workout("2026-12-20")];
const progress = (exercises: ExerciseProgress[], done = workouts): Progress => {
  const ids = exercises.map((e) => e.id);
  return { exercises, workouts: done, top: { "4w": ids, "12w": ids, "6m": ids, all: ids } };
};
const show = (data: Progress, day = today) => render(<StatsClient progress={data} today={day} />);
const section = (title: string) => within(screen.getByRole("heading", { name: title }).closest("section")!);

beforeEach(() => useProgressStore.setState({ period: "12w" }));
afterEach(cleanup);

it("changes the whole page with one period", () => {
  const squat = exercise("Squat", [["2026-10-20", 130], ["2026-12-05", 140], ["2026-12-20", 141.5]]);
  show(progress([bench, exercise("A", []), exercise("B", []), squat]));
  expect(screen.getByText("Bench press is up 10 kg in 12 weeks.")).toBeTruthy();
  expect(section("Other exercises").getByText("+11.5 kg")).toBeTruthy();
  expect(section("Your training").getByText("0.3 a week, last 12 weeks")).toBeTruthy();

  act(() => useProgressStore.getState().setPeriod("4w"));
  expect(screen.getByText("Bench press is up 2 kg in 4 weeks.")).toBeTruthy();
  expect(section("Other exercises").getByText("+1.5 kg")).toBeTruthy();
  expect(section("Your training").getByText("0.7 a week, last 4 weeks")).toBeTruthy();
  expect(section("Your training").getAllByRole("button", { name: /^Week of/ })).toHaveLength(4);
});

it("lists the longest hold of timed exercises under latest bests", () => {
  const plank = exercise("Plank", [["2026-12-05", 90], ["2026-12-20", 130]], {
    trackingType: "duration", measure: "duration", bests: [best({ kind: "duration", value: 130, day: "2026-12-20" })],
  });
  show(progress([plank]));
  const row = section("Latest bests").getByRole("link", { name: /Plank/ });
  expect(row.textContent).toContain("Longest hold");
  expect(row.textContent).toContain("2:10");
});

it("lists one best per exercise and day, newest first, and none from the first time", () => {
  const bests = [best({ day: "2026-12-20" }), best({ kind: "e1rm", day: "2026-12-20", value: 116 }), best({ kind: "set" })];
  const fresh = exercise("New", [["2026-12-20", 50]], { bests: [best({ beaten: false })] });
  show(progress([{ ...bench, bests }, fresh]));
  const rows = section("Latest bests").getAllByRole("link").map((l) => l.textContent);
  expect(rows).toEqual([expect.stringContaining("Heaviest"), expect.stringContaining("Biggest set"), "All bests"]);
});

it("shows what to do before the first workout", () => {
  show(progress([], []));
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Two workouts from your first chart");
  expect(screen.getByRole("link", { name: "See all exercises" })).toBeTruthy();
  expect(screen.queryByText("Your training")).toBeNull();
});

it("keeps the period choice when nothing happened in it", () => {
  show(progress([bench]), "2027-12-22");
  expect(screen.getByText("No workouts in the last 12 weeks.")).toBeTruthy();
  expect(screen.getByRole("button", { name: "Period: 12 weeks" })).toBeTruthy();
  expect(screen.queryByText("Your training")).toBeNull();
});

it("shows the total, and the average below", () => {
  show(progress([bench]));
  const training = section("Your training");
  expect(training.getByText("3 workouts")).toBeTruthy();
  fireEvent.click(training.getByRole("button", { name: "Lifted" }));
  expect(training.getByText("15,000 kg")).toBeTruthy();
  fireEvent.click(training.getByRole("button", { name: "Time" }));
  expect(training.getByText("3 h")).toBeTruthy();
  // Ratings can't be added up
  fireEvent.click(training.getByRole("button", { name: "Rating" }));
  expect(training.getByText("Not rated yet")).toBeTruthy();
  expect(training.getByText("On average, last 12 weeks")).toBeTruthy();
});

it("compares everything you've lifted with something heavy", () => {
  show(progress([bench]));
  const training = section("Your training");
  fireEvent.click(training.getByRole("button", { name: "Lifted" }));
  expect(training.queryByText(/^More than/)).toBeNull();
  act(() => useProgressStore.getState().setPeriod("all"));
  fireEvent.click(section("Your training").getByRole("button", { name: "Lifted" }));
  expect(section("Your training").getByText("More than an elephant weighs")).toBeTruthy();
  fireEvent.click(section("Your training").getByRole("button", { name: /^Week of 30\sNovember/ }));
  expect(section("Your training").queryByText(/^More than/)).toBeNull();
});

it("averages per month when the bars are months", () => {
  const old = [workout("2025-11-03"), workout("2025-11-05"), workout("2025-11-07")];
  useProgressStore.setState({ period: "all" });
  show(progress([bench], [...old, ...workouts]));
  const training = section("Your training");
  expect(training.getByText("6 workouts")).toBeTruthy();
  expect(training.getByText("0.3 a month since November 2025")).toBeTruthy();
});

it("shows a week's numbers when you choose it", () => {
  show(progress([bench]));
  const training = section("Your training");
  fireEvent.click(training.getByRole("button", { name: "Lifted" }));
  fireEvent.click(training.getByRole("button", { name: /^Week of 30\sNovember/ }));
  expect(training.getByText("5,000 kg")).toBeTruthy();
  expect(training.getByText("Week of 30 November")).toBeTruthy();
});
