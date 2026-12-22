// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { postMessage, fetchMock } = vi.hoisted(() => {
  // Node's own localStorage hides jsdom's, and is off by default.
  const saved = new Map<string, string>();
  const storage = {
    getItem: (key: string) => saved.get(key) ?? null,
    setItem: (key: string, value: string) => void saved.set(key, value),
    removeItem: (key: string) => void saved.delete(key),
  };
  for (const target of [globalThis, window])
    Object.defineProperty(target, "localStorage", { configurable: true, value: storage });
  return { postMessage: vi.fn(), fetchMock: vi.fn() };
});
vi.mock("@/lib/db/client", () => ({
  createClient: () => ({
    from: () => ({
      delete: () => ({
        eq: () => Object.assign(Promise.resolve({ error: null }), { throwOnError: async () => ({ error: null }) }),
      }),
    }),
  }),
}));
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => null }));

import { useTimerStore } from "./timer-store";
import { useWorkoutStore } from "./workout-store";

const timer = () => useTimerStore.getState();
const flush = () => vi.advanceTimersByTimeAsync(0);
const messages = () => postMessage.mock.calls.map(([m]) => m.type);
const requests = () => fetchMock.mock.calls.map(([url]) => url);

beforeEach(async () => {
  vi.useFakeTimers({ now: new Date("2026-12-22T10:00:00Z") });
  fetchMock.mockResolvedValue(new Response("{}"));
  vi.stubGlobal("fetch", fetchMock);
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { ready: Promise.resolve({ active: { postMessage } }) },
  });
  timer().reset();
  timer().setRestAlerts(true);
  await flush();
  postMessage.mockReset();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response("{}"));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("rest timer", () => {
  it("remembers which exercise is resting after a reload", async () => {
    timer().start(90, "bench", "Bench press");
    const saved = localStorage.getItem("rest-timer")!;
    timer().reset();
    localStorage.setItem("rest-timer", saved);
    vi.setSystemTime(Date.now() + 30_000);
    await useTimerStore.persist.rehydrate();
    expect(timer()).toMatchObject({ sessionExerciseId: "bench", isRunning: true, remaining: 60 });
  });

  it("shows the right time after the phone was locked", () => {
    timer().start(90, "bench");
    vi.setSystemTime(Date.now() + 60_000);
    timer().sync();
    expect(timer().remaining).toBe(30);
  });

  it("replaces the rest when another exercise starts one", async () => {
    timer().start(90, "bench");
    timer().start(60, "fly");
    await flush();
    expect(timer()).toMatchObject({ sessionExerciseId: "fly", remaining: 60, finishedFor: null });
    expect(messages()).toEqual(["SCHEDULE_NOTIFICATION", "SCHEDULE_NOTIFICATION"]);
  });

  it("reports which exercise finished resting, once", async () => {
    timer().start(90, "bench");
    await flush();
    postMessage.mockReset();
    vi.setSystemTime(Date.now() + 90_000);
    timer().sync();
    expect(timer()).toMatchObject({ finishedFor: "bench", isRunning: false, remaining: 0, sessionExerciseId: null });
    timer().clearFinished();
    timer().sync();
    expect(timer().finishedFor).toBeNull();
    // The alert has to go off, so it isn't cancelled here.
    await flush();
    expect(messages()).toEqual([]);
  });

  it("stays quiet about a rest that ended while the app was closed", async () => {
    timer().start(90, "bench");
    const saved = localStorage.getItem("rest-timer")!;
    timer().reset();
    localStorage.setItem("rest-timer", saved);
    vi.setSystemTime(Date.now() + 600_000);
    await useTimerStore.persist.rehydrate();
    timer().sync();
    expect(timer()).toMatchObject({ finishedFor: null, isRunning: false, sessionExerciseId: null });
  });

  it("ends the rest when time is taken below zero", async () => {
    timer().start(20, "bench");
    timer().addTime(-30);
    await flush();
    expect(timer()).toMatchObject({ isRunning: false, remaining: 0, finishedFor: null });
    expect(messages().at(-1)).toBe("CANCEL_NOTIFICATION");
    expect(requests().at(-1)).toBe("/api/push/cancel");
  });

  it("moves the alert when time is added", async () => {
    timer().start(20, "bench");
    timer().addTime(30);
    await flush();
    expect(timer()).toMatchObject({ remaining: 50, duration: 50 });
    expect(postMessage.mock.calls.at(-1)![0].endsAt).toBe(Date.now() + 50_000);
  });

  it("sends alerts to the server one at a time, so the last one wins", async () => {
    let answer: (response: Response) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => { answer = resolve; }));
    timer().start(90, "bench");
    timer().skip();
    await flush();
    expect(requests()).toEqual(["/api/push/schedule"]);
    answer(new Response("{}"));
    await flush();
    expect(requests()).toEqual(["/api/push/schedule", "/api/push/cancel"]);
  });

  it("schedules nothing when alerts are off", async () => {
    timer().setRestAlerts(false);
    timer().start(90, "bench");
    timer().addTime(30);
    await flush();
    expect(messages()).toEqual([]);
    expect(requests()).toEqual([]);
    expect(timer().remaining).toBe(120);
  });

  it("forgets the rest when the workout ends or is discarded", async () => {
    timer().start(90, "bench");
    useWorkoutStore.setState({ sessionId: "s1" });
    await useWorkoutStore.getState().cancelWorkout();
    expect(timer()).toMatchObject({ isRunning: false, sessionExerciseId: null });
  });

  it("forgets the rest when its exercise is removed", async () => {
    useWorkoutStore.setState({ sessionId: "s1", exercises: [{ sessionExerciseId: "bench", sets: [] }] as never });
    timer().start(90, "bench");
    await useWorkoutStore.getState().removeExercise("bench");
    expect(timer().isRunning).toBe(false);
  });
});
