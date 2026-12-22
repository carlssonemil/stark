// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NeonPostgrestClient } from "@neon/postgrest-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { fetchMock, toast } = vi.hoisted(() => {
  // Node's own localStorage hides the one from jsdom.
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
    removeItem: (key: string) => void saved.delete(key),
  });
  return { fetchMock: vi.fn(), toast: Object.assign(vi.fn(), { error: vi.fn() }) };
});
vi.mock("sonner", () => ({ toast }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/db/client", () => ({
  createClient: () =>
    new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch: fetchMock } } }),
}));

import { UserPreferencesProvider } from "@/contexts/user-preferences-context";
import { readPreferences } from "@/lib/preferences";
import { useTimerStore } from "@/stores/timer-store";
import { useWorkoutStore, type WorkoutExercise, type WorkoutSet } from "@/stores/workout-store";
import { WorkoutScreen } from "./workout-screen";

const WIDTH = 375;
let down = false;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  down = false;
  fetchMock.mockImplementation(async (_url: string | URL, init: RequestInit) => {
    if (down) return Response.json({ message: "down" }, { status: 500 });
    return Response.json(init.method === "POST" ? { id: "new" } : []);
  });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({})));
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(WIDTH);
  HTMLElement.prototype.scrollTo = function (this: HTMLElement, options?: ScrollToOptions | number) {
    this.scrollLeft = (options as ScrollToOptions).left!;
    fireEvent.scroll(this);
  };
  useWorkoutStore.getState().reset();
  useTimerStore.getState().reset();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const sets = (id: string, count: number, extra: Partial<WorkoutSet>, done = 0): WorkoutSet[] =>
  Array.from({ length: count }, (_, i) => ({
    localId: `${id}${i + 1}`, dbId: `${id}${i + 1}`, setNumber: i + 1, weight: 0, reps: 0, rir: null, isWarmup: false,
    completed: i < done, completedAt: i < done ? new Date(Date.now() - 60_000 + i).toISOString() : null,
    durationSeconds: null, distance: null, incline: null, ...extra,
  }));
const exercise = (id: string, name: string, list: WorkoutSet[], extra: Partial<WorkoutExercise> = {}) =>
  ({
    sessionExerciseId: id, exerciseId: `e-${id}`, name, muscleGroup: "chest", equipment: "barbell",
    trackingType: "weight_reps", order: 0, supersetGroup: null, restSeconds: 90, progressionIncrement: 2.5,
    isMaxedOut: false, previousSets: null, sets: list, ...extra,
  }) as WorkoutExercise;

const bench = (done = 0) => exercise("bench", "Bench Press", sets("b", 4, { weight: 82.5, reps: 8 }, done));
const squat = (done = 0) => exercise("squat", "Squat", sets("q", 3, { weight: 100, reps: 5 }, done));
const plank = () =>
  exercise("plank", "Plank", sets("p", 3, { durationSeconds: 60 }), { trackingType: "duration" });
const pair = () => [
  exercise("fly", "Cable Fly", sets("f", 3, { weight: 20, reps: 12 }), { supersetGroup: 1 }),
  exercise("push", "Triceps Pushdown", sets("t", 3, { weight: 35, reps: 12 }), { supersetGroup: 1 }),
];

const settle = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
async function open(exercises: WorkoutExercise[], preferences = readPreferences(null)) {
  useWorkoutStore.setState({ sessionId: "s1", status: "active", startedAt: new Date(), exercises });
  render(
    <UserPreferencesProvider value={preferences}>
      <WorkoutScreen sessionId="s1" />
    </UserPreferencesProvider>,
  );
  await settle(1000);
}
const button = (name: RegExp) => screen.getByRole("button", { name });
/** Longer than the guard against double taps. */
async function tap(name: RegExp) {
  fireEvent.click(button(name));
  await settle(1000);
}
async function swipe(by: 1 | -1) {
  const pages = screen.getByTestId("pages");
  pages.scrollLeft += by * WIDTH;
  fireEvent.scroll(pages);
  await settle();
}
const timer = () => useTimerStore.getState();
const setsOf = (i: number) => useWorkoutStore.getState().exercises[i].sets;

it("finishes a set and starts resting", async () => {
  await open([bench(), squat()]);
  expect(button(/^Set 1 of 4/)).toBeTruthy();
  await tap(/^Finish set$/);
  expect(button(/^Start 82\.5\skg\s×\s8$/)).toBeTruthy();
  expect(screen.getByRole("timer").textContent).toBe("1:29");
  expect(setsOf(0)[0].completed).toBe(true);
  expect(timer().sessionExerciseId).toBe("bench");
});

it("keeps resting while you look at other exercises", async () => {
  await open([bench(), squat()]);
  await tap(/^Finish set$/);
  await swipe(1);
  expect(button(/^Bench press|^Squat/).textContent).toContain("Squat");
  await settle(5000);
  await tap(/^Rest 1:24/);
  expect(screen.getByRole("timer").textContent).toBe("1:23");
});

it("starts the other exercise's rest when you do a set there", async () => {
  await open([bench(), squat()]);
  await tap(/^Finish set$/);
  await swipe(1);
  await tap(/^Finish set$/);
  expect(timer().sessionExerciseId).toBe("squat");
  expect(button(/^Start 100\skg\s×\s5$/)).toBeTruthy();
});

it("says when rest ends while you're elsewhere", async () => {
  await open([bench(), squat()]);
  await tap(/^Finish set$/);
  await swipe(1);
  await settle(90_000);
  expect(toast).toHaveBeenCalledExactlyOnceWith("Rest over. Bench press is ready.");
});

it("shows the next set without a message when rest ends in front of you", async () => {
  await open([bench(), squat()]);
  await tap(/^Finish set$/);
  await settle(90_000);
  expect(button(/^Set 2 of 4/)).toBeTruthy();
  expect(toast).not.toHaveBeenCalled();
});

it("doesn't rest between the exercises in a superset", async () => {
  await open([...pair(), squat()]);
  expect(button(/^Cable fly/)).toBeTruthy();
  expect(screen.getByText("Then triceps pushdown, no rest")).toBeTruthy();
  await tap(/^Finish set$/);
  expect(timer().isRunning).toBe(false);
  expect(button(/^Triceps pushdown/)).toBeTruthy();
});

it("asks about both exercises after a superset round", async () => {
  await open(pair());
  await tap(/^Finish set$/);
  await tap(/^Finish set$/);
  const flies = screen.getByRole("group", { name: "Reps left after cable fly" });
  fireEvent.click(flies.querySelectorAll("button")[2]);
  const pushdowns = screen.getByRole("group", { name: "Reps left after triceps pushdown" });
  fireEvent.click(pushdowns.querySelectorAll("button")[0]);
  await settle(1000);
  expect(setsOf(0)[0].rir).toBe(2);
  expect(setsOf(1)[0].rir).toBe(0);
  // Tapping it again takes the answer back
  fireEvent.click(flies.querySelectorAll("button")[2]);
  expect(setsOf(0)[0].rir).toBeNull();
});

it("undoes a set from the rest screen", async () => {
  await open([bench()]);
  await tap(/^Finish set$/);
  await tap(/Undo$/);
  expect(button(/^Set 1 of 4/)).toBeTruthy();
  expect(button(/^Finish set$/)).toBeTruthy();
  expect(timer().isRunning).toBe(false);
});

it("goes back to the set and stops resting when saving fails", async () => {
  await open([bench()]);
  down = true;
  await tap(/^Finish set$/);
  await settle(5000);
  expect(button(/^Set 1 of 4/)).toBeTruthy();
  expect(timer().isRunning).toBe(false);
  expect(toast.error).toHaveBeenCalledWith(expect.stringContaining("bench press"));
});

it("doesn't skip the rest on a double tap", async () => {
  await open([bench()]);
  fireEvent.click(button(/^Finish set$/));
  fireEvent.click(button(/^Start 82/));
  await settle(1000);
  expect(timer().isRunning).toBe(true);
});

it("asks what's free after the last set", async () => {
  await open([bench(3), squat(), ...pair()]);
  await tap(/^Finish set$/);
  expect(screen.getByRole("heading", { name: "What's free?" })).toBeTruthy();
  expect(timer().isRunning).toBe(false);
  expect(button(/^Cable fly & triceps pushdown/).textContent).toMatch(/Superset, 3\srounds/);
  await tap(/^Start squat$/);
  expect(button(/^Set 1 of 3/)).toBeTruthy();
});

it("offers to end the workout when everything is done", async () => {
  await open([bench(3)]);
  await tap(/^Finish set$/);
  expect(screen.getByRole("heading", { name: "That's every exercise done." })).toBeTruthy();
  expect(button(/^End workout$/)).toBeTruthy();
});

it("saves the time a timed set really took", async () => {
  await open([plank()]);
  fireEvent.click(button(/^Start$/));
  await settle(52_000);
  expect(screen.getByRole("timer").textContent).toBe("0:52");
  await tap(/^Stop$/);
  expect(setsOf(0)[0]).toMatchObject({ completed: true, durationSeconds: 52 });
});

it("ends the rest when a timed exercise starts", async () => {
  await open([bench(), plank()]);
  await tap(/^Finish set$/);
  await swipe(1);
  expect(timer().isRunning).toBe(true);
  await tap(/^Start$/);
  expect(timer().isRunning).toBe(false);
});

it("offers to try again when the workout can't be loaded", async () => {
  down = true;
  render(<WorkoutScreen sessionId="s1" />);
  await settle(5000);
  expect(screen.getByRole("heading", { name: "Can't load your workout" })).toBeTruthy();
  down = false;
  fetchMock.mockImplementation(async (url: string | URL) =>
    Response.json(
      String(url).includes("workout_sessions") ? { started_at: "2026-01-01T10:00:00Z", template_id: null } : [],
    ),
  );
  await tap(/^Try again$/);
  expect(screen.getByRole("heading", { name: "What are you starting with?" })).toBeTruthy();
});

it("keeps the unit you chose", async () => {
  await open([bench(), squat()], readPreferences({ preferred_unit: "lbs" }));
  expect(screen.getAllByText("lbs").length).toBeGreaterThan(0);
  await tap(/^Finish set$/);
  expect(document.body.textContent).not.toMatch(/kg/);
});

it("moves to the next item when the current one is removed", async () => {
  await open([bench(), squat(), plank()]);
  await swipe(1);
  await act(async () => useWorkoutStore.getState().removeExercise("squat"));
  expect(button(/^Plank/)).toBeTruthy();
});

it("changes exercise with the arrow keys, but not while typing", async () => {
  await open([bench(), squat()]);
  fireEvent.keyDown(screen.getByRole("textbox", { name: "weight" }), { key: "ArrowRight" });
  await settle();
  expect(button(/^Bench press/)).toBeTruthy();
  fireEvent.keyDown(document.body, { key: "ArrowRight" });
  await settle();
  expect(button(/^Squat/)).toBeTruthy();
});

it("shows what you did last time", async () => {
  const previousSets = [{ weight: 80, reps: 8, rir: 1, durationSeconds: null, distance: null, incline: null }];
  await open([{ ...bench(), previousSets }]);
  expect(screen.getByText(/^Last time 80\skg for 8$/)).toBeTruthy();
  expect(screen.getByText(/^Up 2\.5\skg today$/)).toBeTruthy();
});
