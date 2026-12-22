// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NeonPostgrestClient } from "@neon/postgrest-js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const { fetchMock, toast, router } = vi.hoisted(() => {
  // Node's own localStorage hides the one from jsdom.
  const saved = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
    removeItem: (key: string) => void saved.delete(key),
  });
  return {
    fetchMock: vi.fn(),
    toast: Object.assign(vi.fn(), { error: vi.fn() }),
    router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
  };
});
vi.mock("sonner", () => ({ toast }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/db/client", () => ({
  createClient: () =>
    new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch: fetchMock } } }),
}));

import { WorkoutScreen } from "@/app/workout/[id]/workout-screen";
import { useTimerStore } from "@/stores/timer-store";
import { useWorkoutStore, type WorkoutExercise } from "@/stores/workout-store";
import { bench, pair, plank, squat } from "./test-fixtures";

let failing: string | null = null;
let sent: string[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  failing = null;
  sent = [];
  fetchMock.mockImplementation(async (url: string | URL, init: RequestInit) => {
    const key = `${init.method} ${new URL(url).pathname.split("/").pop()}`;
    sent.push(key);
    if (key === failing) return Response.json({ message: "down" }, { status: 500 });
    return Response.json(init.method === "POST" ? { id: "new" } : []);
  });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({})));
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(375);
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

const settle = (ms = 1000) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
async function open(exercises: WorkoutExercise[], state = {}) {
  useWorkoutStore.setState({
    sessionId: "s1", status: "active", startedAt: new Date(), exercises, templateId: "t1", templateName: "Push",
    initialTemplateExerciseIds: exercises.map((e) => e.exerciseId), ...state,
  });
  render(<WorkoutScreen sessionId="s1" />);
  await settle();
}
const sheet = () => within(screen.getByRole("dialog"));
async function tap(name: RegExp, within = sheet()) {
  fireEvent.click(within.getByRole("button", { name }));
  await settle();
}
const page = () => within(document.body);
const openList = () => tap(/Show all exercises/, page());
const openExercise = () => tap(/Show sets and options/, page());
const exercises = () => useWorkoutStore.getState().exercises;
const rows = () => sheet().getAllByRole("button").map((b) => b.textContent!.replaceAll("\u00a0", " "));

it("lists a superset as one row among the others", async () => {
  await open([bench(), ...pair(), squat()]);
  await openList();
  expect(sheet().getByRole("heading", { name: "Push" })).toBeTruthy();
  expect(sheet().getByText("0 of 13 sets")).toBeTruthy();
  expect(rows().slice(0, 3)).toEqual([
    "Bench press4 × 8 at 82.5 kgNow",
    "Cable fly & triceps pushdownSuperset, 3 rounds",
    "Squat3 × 5 at 100 kg",
  ]);
  await tap(/^Squat/);
  expect(page().getByRole("button", { name: /^Squat.*Show all exercises/ })).toBeTruthy();
});

it("marks the resting exercise in the list", async () => {
  await open([bench(), squat()]);
  await tap(/^Finish set$/, page());
  await openList();
  expect(rows()[0]).toMatch(/^Bench press.*Rest 1:2\d$/);
});

it("moves finished exercises to Done", async () => {
  await open([bench(4), squat()]);
  await openList();
  const done = sheet().getByRole("heading", { name: "Done" });
  const row = sheet().getByRole("button", { name: /^Bench press/ });
  expect(done.compareDocumentPosition(row) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it("edits a finished set", async () => {
  await open([bench(2)]);
  await openExercise();
  await tap(/^Set 1/);
  expect(screen.queryByRole("dialog")).toBeNull();
  await tap(/^More weight$/, page());
  // Nothing changes until it's saved
  expect(exercises()[0].sets[0].weight).toBe(82.5);
  await tap(/^Save changes$/, page());
  expect(exercises()[0].sets[0]).toMatchObject({ weight: 85, completed: true });
  expect(sent).toContain("PATCH sets");
  expect(sheet().getByRole("button", { name: /^Set 1.*85/ })).toBeTruthy();
});

it("finishes a set that was picked out of order", async () => {
  await open([bench(1)]);
  await openExercise();
  await tap(/^Set 3/);
  await tap(/^Finish set$/, page());
  expect(exercises()[0].sets.map((s) => s.completed)).toEqual([true, false, true, false]);
  expect(page().getByRole("button", { name: /^Up next, set 2 of 4/ })).toBeTruthy();
});

it("asks before deleting a finished set, and keeps the last one", async () => {
  await open([bench(1)]);
  await openExercise();
  await tap(/^Set 1/);
  await tap(/^Delete set$/, page());
  expect(exercises()[0].sets).toHaveLength(4);
  await tap(/^Delete set$/);
  expect(exercises()[0].sets).toHaveLength(3);

  act(() => useWorkoutStore.setState({ exercises: [{ ...bench(), sets: bench().sets.slice(0, 1) }] }));
  await tap(/^Set 1/);
  expect(page().queryByRole("button", { name: "Delete set" })).toBeNull();
});

it("warns before removing an exercise with finished sets", async () => {
  await open([bench(2), squat()]);
  await openExercise();
  await tap(/^Remove exercise$/);
  expect(sheet().getByRole("heading", { name: "Remove bench press?" })).toBeTruthy();
  expect(sheet().getByText(/The 2 sets you've finished/)).toBeTruthy();
  expect(exercises()).toHaveLength(2);
  await tap(/^Remove exercise$/);
  expect(exercises().map((e) => e.name)).toEqual(["Squat"]);
});

it("keeps a rest length that isn't a preset", async () => {
  await open([{ ...bench(), restSeconds: 75 }]);
  await openExercise();
  await tap(/^Rest between sets.*1:15/);
  expect(sheet().getByRole("button", { name: "1:15", pressed: true })).toBeTruthy();
  await tap(/^Close$/);
  expect(exercises()[0].restSeconds).toBe(75);
  await openExercise();
  await tap(/^Rest between sets/);
  await tap(/^2:00$/);
  expect(exercises()[0].restSeconds).toBe(120);
});

it("changes how much the weight goes up by", async () => {
  await open([bench()]);
  await openExercise();
  await tap(/^Weight goes up by/);
  await tap(/^Can't go heavier$/);
  expect(exercises()[0].isMaxedOut).toBe(true);
  await tap(/^5\skg$/);
  expect(exercises()[0]).toMatchObject({ isMaxedOut: false, progressionIncrement: 5 });
  await tap(/^Other$/);
  fireEvent.change(sheet().getByRole("textbox"), { target: { value: "7,5" } });
  await tap(/^Use 7\.5\skg$/);
  expect(exercises()[0].progressionIncrement).toBe(7.5);
});

it("only pairs exercises that aren't in a superset", async () => {
  await open([bench(), ...pair(), squat()]);
  await openExercise();
  await tap(/^Make a superset$/);
  expect(sheet().queryByRole("button", { name: /^Cable fly/ })).toBeNull();
  await tap(/^Squat/);
  expect(exercises().map((e) => [e.name, e.supersetGroup])).toEqual([
    ["Bench Press", 2], ["Squat", 2], ["Cable Fly", 1], ["Triceps Pushdown", 1],
  ]);
});

it("reaches both exercises of a superset", async () => {
  await open(pair());
  await openExercise();
  expect(sheet().getByRole("heading", { name: "Cable fly" })).toBeTruthy();
  await tap(/^Triceps pushdown/);
  expect(sheet().getByRole("heading", { name: "Triceps pushdown" })).toBeTruthy();
  await tap(/^Split superset$/);
  expect(exercises().map((e) => e.supersetGroup)).toEqual([null, null]);
});

it("asks before swapping away finished sets", async () => {
  await open([bench(1)]);
  await openExercise();
  await tap(/^Swap exercise$/);
  expect(sheet().getByText(/The set you've finished/)).toBeTruthy();
  await tap(/^Swap exercise$/);
  expect(sheet().getByRole("heading", { name: "Swap bench press" })).toBeTruthy();
});

it("says how many sets won't count", async () => {
  await open([bench(4), squat(2)]);
  await openList();
  await tap(/^End workout$/);
  expect(sheet().getByText("1 set isn't finished. It won't count.")).toBeTruthy();
  // 4 × 8 × 82.5 + 2 × 5 × 100
  expect(sheet().getByText("3,640")).toBeTruthy();
});

it("asks before discarding", async () => {
  await open([bench(1)]);
  await openList();
  await tap(/^End workout$/);
  await tap(/^Discard workout$/);
  expect(sent).not.toContain("DELETE workout_sessions");
  await tap(/^Discard workout$/);
  expect(sent).toContain("DELETE workout_sessions");
  expect(router.replace).toHaveBeenCalledWith("/?discarded=s1");
});

it("offers nothing to save when no set is finished", async () => {
  await open([bench()]);
  await openList();
  await tap(/^End workout$/);
  expect(sheet().queryByRole("button", { name: "End workout" })).toBeNull();
  expect(sheet().getByRole("button", { name: "Discard workout" })).toBeTruthy();
});

const end = async () => {
  await openList();
  await tap(/^End workout$/);
  await tap(/^End workout$/);
};

it("keeps everything when ending fails", async () => {
  await open([bench(1)]);
  failing = "PATCH workout_sessions";
  await end();
  expect(page().getByRole("heading", { name: "Couldn't end the workout" })).toBeTruthy();
  await tap(/^Back to workout$/, page());
  expect(page().getByRole("button", { name: /^Set 2 of 4/ })).toBeTruthy();
  await end();
  failing = null;
  await tap(/^Try again$/, page());
  expect(router.replace).toHaveBeenCalledExactlyOnceWith("/workout/rate/s1");
});

it("passes on that the exercises changed", async () => {
  await open([bench(1), plank()], { initialTemplateExerciseIds: ["e-bench", "e-squat"] });
  await end();
  expect(router.replace).toHaveBeenCalledWith("/workout/rate/s1?changed=1");
});

it("passes on which of the template's exercises you skipped", async () => {
  await open([bench(1), squat(), plank()], { initialTemplateExerciseIds: ["e-bench", "e-squat"] });
  // Added but never done, so nothing changed
  await end();
  expect(router.replace).toHaveBeenLastCalledWith("/workout/rate/s1");
  cleanup();
  await open([bench(1), squat()], { initialTemplateExerciseIds: ["e-bench", "e-squat", "e-fly"] });
  await end();
  expect(router.replace).toHaveBeenLastCalledWith("/workout/rate/s1?changed=1&skipped=e-squat");
});

it("doesn't count another order as a change", async () => {
  await open([bench(1), squat()], { initialTemplateExerciseIds: ["e-squat", "e-bench"] });
  await end();
  expect(router.replace).toHaveBeenCalledWith("/workout/rate/s1");
});
