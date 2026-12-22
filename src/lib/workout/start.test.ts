import { NeonPostgrestClient } from "@neon/postgrest-js";
import { beforeEach, expect, it, vi } from "vitest";

const { fetchMock } = vi.hoisted(() => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  return { fetchMock: vi.fn() };
});
vi.mock("@/lib/auth/browser-session", () => ({ getCurrentUser: async () => ({ id: "u1" }) }));
vi.mock("@/lib/db/client", () => ({
  createClient: () =>
    new NeonPostgrestClient({ dataApiUrl: "https://db.example", options: { global: { fetch: fetchMock } } }),
}));

import { useWorkoutStore } from "@/stores/workout-store";
import { startEmpty, startTemplate } from "./start";

const OPTIONS = { restSeconds: 120, repTarget: 8 };
let failing: string | null = null;
let sent: string[] = [];

beforeEach(() => {
  failing = null;
  sent = [];
  useWorkoutStore.getState().reset();
  fetchMock.mockImplementation(async (url: string | URL, init: RequestInit) => {
    const { pathname, search } = new URL(url);
    const key = `${init.method} ${pathname.split("/").pop()}`;
    sent.push(init.method === "DELETE" ? `${key}${search}` : key);
    if (key === failing) return Response.json({ message: "down" }, { status: 500 });
    return Response.json(
      {
        "POST workout_sessions": { id: "s1" },
        "GET workout_templates": { name: "Push", randomize_order: false },
        "GET template_exercises": [{ exercise_id: "e1", order: 0, superset_group: null, target_sets: 2, exercises: { name: "Squat" } }],
        "POST session_exercises": [{ id: "se1", exercise_id: "e1", order: 0, superset_group: null, rest_seconds: 120 }],
      }[key] ?? [],
    );
  });
});

it("starts an empty workout", async () => {
  expect(await startEmpty()).toBe("s1");
  expect(useWorkoutStore.getState()).toMatchObject({ sessionId: "s1", exercises: [] });
});

it("starts a template with its exercises", async () => {
  expect(await startTemplate("t1", OPTIONS)).toBe("s1");
  const { templateName, exercises } = useWorkoutStore.getState();
  expect(templateName).toBe("Push");
  expect(exercises).toHaveLength(1);
  expect(exercises[0].sets).toHaveLength(2);
});

it("rejects when the workout can't be created", async () => {
  failing = "POST workout_sessions";
  await expect(startEmpty()).rejects.toThrow();
  await expect(startTemplate("t1", OPTIONS)).rejects.toThrow();
  expect(useWorkoutStore.getState().sessionId).toBeNull();
});

it("never starts a template without its exercises", async () => {
  failing = "GET template_exercises";
  await expect(startTemplate("t1", OPTIONS)).rejects.toThrow();
  expect(sent).not.toContain("POST workout_sessions");
});

it("leaves no half-made workout behind", async () => {
  failing = "POST session_exercises";
  await expect(startTemplate("t1", OPTIONS)).rejects.toThrow();
  expect(sent).toContain("DELETE workout_sessions?id=eq.s1");
  expect(useWorkoutStore.getState().sessionId).toBeNull();
});
