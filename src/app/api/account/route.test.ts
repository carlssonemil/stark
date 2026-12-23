import { beforeEach, expect, it, vi } from "vitest";

const { getSession, signOut, query, release } = vi.hoisted(() => ({
  getSession: vi.fn(),
  signOut: vi.fn(),
  query: vi.fn(),
  release: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({ auth: { api: { getSession, signOut } } }));
vi.mock("@/lib/db/pool", () => ({ pool: { connect: async () => ({ query, release }) } }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

import { DELETE } from "./route";

const statements = () => query.mock.calls.map(([sql]) => sql);

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  getSession.mockResolvedValue({ user: { id: "me" } });
  query.mockResolvedValue({ rows: [] });
  signOut.mockResolvedValue({ success: true });
});

it("deletes nothing for someone who is signed out", async () => {
  getSession.mockResolvedValue(null);
  expect((await DELETE()).status).toBe(401);
  expect(query).not.toHaveBeenCalled();
});

it("doesn't trust a cached login", async () => {
  await DELETE();
  expect(getSession.mock.calls[0][0].query).toEqual({ disableCookieCache: true });
});

it("deletes workouts and templates before the user, then signs out", async () => {
  expect((await DELETE()).status).toBe(200);
  expect(statements()).toEqual([
    "BEGIN",
    "DELETE FROM workout_sessions WHERE user_id = $1",
    "DELETE FROM workout_templates WHERE user_id = $1",
    'DELETE FROM better_auth."user" WHERE id = $1',
    "COMMIT",
  ]);
  expect(query.mock.calls.slice(1, 4).map(([, values]) => values)).toEqual([["me"], ["me"], ["me"]]);
  expect(signOut).toHaveBeenCalled();
  expect(release.mock.calls).toEqual([[]]);
});

it("keeps everything, and the login, when a step fails", async () => {
  query.mockImplementation(async (sql: string) => {
    if (sql.includes("better_auth")) throw new Error("down");
  });
  expect((await DELETE()).status).toBe(500);
  expect(statements()).not.toContain("COMMIT");
  expect(signOut).not.toHaveBeenCalled();
  // Closed, not reused: that undoes the transaction
  expect(release.mock.calls).toEqual([[true]]);
});

it("still succeeds when only the cookies couldn't be cleared", async () => {
  signOut.mockRejectedValueOnce(new Error("down"));
  expect((await DELETE()).status).toBe(200);
});

it("reports an outage as a failure, not as signed out", async () => {
  getSession.mockRejectedValue(new Error("down"));
  expect((await DELETE()).status).toBe(500);
});
