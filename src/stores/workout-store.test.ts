import { NeonPostgrestClient } from "@neon/postgrest-js";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => ({ fetchMock: vi.fn() }));
vi.mock("@/lib/db/client", () => ({
  createClient: () =>
    new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch: fetchMock } } }),
}));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "u1" }) }));

import { useWorkoutStore, type WorkoutSet } from "./workout-store";

type Call = { key: string; query: string; body: Record<string, unknown> };
const calls: Call[] = [];
/** Requests listed here wait until they are let through. */
let held: Record<string, Promise<void>> = {};
let replies: Record<string, unknown> = {};
let nextId = 0;

beforeEach(() => {
  calls.length = 0;
  held = {};
  replies = {};
  nextId = 0;
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url: string | URL, init: RequestInit) => {
    const { pathname, search } = new URL(url);
    const key = `${init.method} ${pathname.split("/").pop()}`;
    const body = init.body ? JSON.parse(init.body as string) : {};
    calls.push({ key, query: decodeURIComponent(search), body });
    await held[key];
    if (replies[key] === "fail") return Response.json({ message: "down" }, { status: 500 });
    if (key === "POST sets" && Array.isArray(body))
      return Response.json(body.map((row) => ({ ...row, id: `db${++nextId}` })));
    if (key === "POST sets") return Response.json({ id: `db${++nextId}` });
    return Response.json(replies[key] ?? []);
  });
  useWorkoutStore.getState().reset();
});

const keys = () => calls.map((c) => c.key);
const setCalls = () => calls.filter((c) => c.key.endsWith(" sets"));

function hold(key: string) {
  let release = () => {};
  held[key] = new Promise((resolve) => { release = resolve; });
  return () => { delete held[key]; release(); };
}

const makeSet = (localId: string, extra: Partial<WorkoutSet> = {}): WorkoutSet => ({
  localId, dbId: localId, setNumber: 1, weight: 80, reps: 8, rir: null, isWarmup: false,
  completed: false, durationSeconds: null, distance: null, incline: null, ...extra,
});
function start(sets: WorkoutSet[]) {
  useWorkoutStore.setState({
    sessionId: "s1",
    status: "active",
    exercises: [{ sessionExerciseId: "se1", exerciseId: "e1", name: "Squat", sets }] as never,
  });
}
const store = () => useWorkoutStore.getState();
const sets = () => store().exercises[0].sets;

describe("saving sets", () => {
  it("saves reps left picked after the set is finished", async () => {
    start([makeSet("a")]);
    await store().completeSet("se1", "a");
    store().updateSet("se1", "a", { rir: 2 });
    await store().flushSaves();
    const last = setCalls().at(-1)!;
    expect(last.key).toBe("PATCH sets");
    expect(last.body.rir).toBe(2);
    expect(last.body.completed_at).toEqual(expect.any(String));
  });

  it("keeps an undo tapped while the set is saving", async () => {
    start([makeSet("a", { dbId: null })]);
    const release = hold("POST sets");
    const completing = store().completeSet("se1", "a");
    await vi.waitFor(() => expect(keys()).toContain("POST sets"));
    const undoing = store().uncompleteSet("se1", "a");
    release();
    await Promise.all([completing, undoing]);
    expect(setCalls().map((c) => c.key)).toEqual(["POST sets", "PATCH sets"]);
    expect(setCalls()[1].query).toContain("id=eq.db1");
    expect(setCalls()[1].body.completed_at).toBeNull();
    expect(sets()[0].completed).toBe(false);
  });

  it("keeps an undo when the save it undoes fails", async () => {
    start([makeSet("a")]);
    replies["PATCH sets"] = "fail";
    const completing = store().completeSet("se1", "a");
    const undoing = store().uncompleteSet("se1", "a");
    await Promise.all([completing, undoing]);
    expect(sets()[0].completed).toBe(false);
  });

  it("reopens a set that couldn't be saved", async () => {
    start([makeSet("a")]);
    replies["PATCH sets"] = "fail";
    expect(await store().completeSet("se1", "a")).toBeNull();
    expect(sets()[0].completed).toBe(false);
  });

  it("keeps reps left tapped while the set is saving", async () => {
    start([makeSet("a", { dbId: null })]);
    const release = hold("POST sets");
    const completing = store().completeSet("se1", "a");
    await vi.waitFor(() => expect(keys()).toContain("POST sets"));
    store().updateSet("se1", "a", { rir: 2 });
    release();
    await completing;
    await store().flushSaves();
    expect(keys().filter((k) => k === "POST sets")).toHaveLength(1);
    expect(setCalls().at(-1)!.body.rir).toBe(2);
  });

  it("doesn't create a set twice", async () => {
    start([makeSet("a", { dbId: null })]);
    const release = hold("POST sets");
    store().updateSet("se1", "a", { weight: 85 });
    const flushing = store().flushSaves();
    const completing = store().completeSet("se1", "a");
    release();
    await Promise.all([flushing, completing]);
    expect(keys().filter((k) => k === "POST sets")).toHaveLength(1);
    expect(setCalls().at(-1)!.body).toMatchObject({ weight: 85, completed_at: expect.any(String) });
  });

  it("carries a new weight to later unfinished sets only", async () => {
    start([
      makeSet("w", { isWarmup: true, weight: 40 }),
      makeSet("a", { completed: true }),
      makeSet("b"),
      makeSet("c", { completed: true }),
      makeSet("d"),
    ]);
    store().updateSet("se1", "b", { weight: 85 });
    expect(sets().map((s) => s.weight)).toEqual([40, 80, 85, 80, 85]);
    await store().flushSaves();
    expect(setCalls()).toHaveLength(2);
  });

  it("deletes a set that was still saving", async () => {
    start([makeSet("a", { dbId: null }), makeSet("b")]);
    const release = hold("POST sets");
    const completing = store().completeSet("se1", "a");
    await vi.waitFor(() => expect(keys()).toContain("POST sets"));
    const deleting = store().deleteSet("se1", "a");
    release();
    await Promise.all([completing, deleting]);
    await store().flushSaves();
    const removed = setCalls().filter((c) => c.key === "DELETE sets");
    expect(removed).toHaveLength(1);
    expect(removed[0].query).toContain("id=eq.db1");
  });

  it("puts a set back when deleting it fails", async () => {
    start([makeSet("a"), makeSet("b", { setNumber: 2 })]);
    replies["DELETE sets"] = "fail";
    expect(await store().deleteSet("se1", "a")).toBe(false);
    expect(sets().map((s) => [s.localId, s.setNumber])).toEqual([["a", 1], ["b", 2]]);
  });

  it("waits for pending saves before ending", async () => {
    start([makeSet("a", { completed: true })]);
    store().updateSet("se1", "a", { rir: 1 });
    await store().endWorkout();
    expect(keys()).toContain("PATCH sets");
    expect(keys().indexOf("PATCH sets")).toBeLessThan(keys().indexOf("PATCH workout_sessions"));
  });

  it("removes only exercises without finished sets in the database, which another device may have added", async () => {
    start([makeSet("a")]);
    replies["GET session_exercises"] = [
      { id: "se1", sets: [{ completed_at: null, is_warmup: false }] },
      { id: "warmed-up", sets: [{ completed_at: "2026-12-22T10:00:00Z", is_warmup: true }] },
      { id: "elsewhere", sets: [{ completed_at: "2026-12-22T10:00:00Z", is_warmup: false }] },
    ];
    await store().endWorkout();
    const [remove] = calls.filter((c) => c.key === "DELETE session_exercises");
    expect(remove.query).toContain("se1");
    expect(remove.query).toContain("warmed-up");
    expect(remove.query).not.toContain("elsewhere");
  });

  it("gives up ending when the connection hangs, and keeps the workout", async () => {
    vi.useFakeTimers();
    try {
      start([makeSet("a", { completed: true })]);
      store().updateSet("se1", "a", { rir: 1 });
      const release = hold("PATCH sets");
      const ended = store().endWorkout().then(() => "ended", () => "failed");
      await vi.advanceTimersByTimeAsync(30_000);
      expect(await Promise.race([ended, Promise.resolve().then(() => "waiting")])).toBe("failed");
      expect(store().sessionId).toBe("s1");
      expect(keys()).not.toContain("PATCH workout_sessions");
      release();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("adding exercises", () => {
  const bench = { id: "bench", name: "Bench Press", muscle_group: "chest", equipment: "barbell", tracking_type: "weight_reps" };
  const plank = { id: "plank", name: "Plank", muscle_group: "core", equipment: "bodyweight", tracking_type: "duration" };

  it("adds several in one request, in order", async () => {
    useWorkoutStore.setState({ sessionId: "s1", exercises: [{ sessionExerciseId: "se1", order: 4, sets: [] }] as never });
    replies["POST session_exercises"] = [{ id: "seB", order: 6 }, { id: "seA", order: 5 }];
    await store().addExercises([bench, plank], 90);
    expect(keys().filter((k) => k === "POST session_exercises")).toHaveLength(1);
    expect(store().exercises.slice(1).map((e) => [e.sessionExerciseId, e.name, e.trackingType, e.order])).toEqual([
      ["seA", "Bench Press", "weight_reps", 5],
      ["seB", "Plank", "duration", 6],
    ]);
  });

  it("adds none of them when it fails", async () => {
    useWorkoutStore.setState({ sessionId: "s1", exercises: [] });
    replies["POST session_exercises"] = "fail";
    await expect(store().addExercises([bench, plank])).rejects.toBeTruthy();
    expect(store().exercises).toEqual([]);
  });
});

describe("loading a workout", () => {
  it("says so when the workout can't be loaded", async () => {
    start([makeSet("a")]);
    replies["GET session_exercises"] = "fail";
    replies["GET workout_sessions"] = { started_at: "2026-12-22T10:00:00Z", template_id: null };
    await expect(store().loadSession("s2")).rejects.toBeTruthy();
    expect(store().sessionId).toBe("s1");
    expect(sets()).toHaveLength(1);
  });

  it("remembers the template after reloading", async () => {
    replies["GET workout_sessions"] = {
      started_at: "2026-12-22T10:00:00Z", template_id: "t1", workout_templates: { name: "Push" },
    };
    replies["GET template_exercises"] = [{ exercise_id: "e1" }, { exercise_id: "e2" }];
    await store().loadSession("s1", 10);
    expect(store()).toMatchObject({
      sessionId: "s1", templateId: "t1", templateName: "Push", initialTemplateExerciseIds: ["e1", "e2"], progressionRepTarget: 10,
    });
  });
});
