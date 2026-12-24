import type { ErrorEvent } from "@sentry/browser";
import { beforeEach, expect, it, vi } from "vitest";

const { send } = vi.hoisted(() => ({ send: vi.fn() }));
vi.mock("./sentry-browser", () => ({ send }));
vi.mock("./options", async (original) => ({ ...(await original<object>()), SENTRY_DSN: "https://key@example.com/1" }));

import { reportError, reportRefusals, setReportedUser } from "./browser";
import { isLostConnection } from "./options";

const ADDRESS = "https://db.example/rest/v1/exercises?name=eq.Secret%20lift";
const refuse = (body: object, status = 400) => reportRefusals(async () => Response.json(body, { status }));
const report = async () => {
  await vi.waitFor(() => expect(send).toHaveBeenCalled());
  const [error, , details] = send.mock.calls[0];
  return { message: error.message, ...details };
};

beforeEach(() => {
  vi.clearAllMocks();
  setReportedUser(undefined);
});

it("reports what the database refused, and still hands over the answer", async () => {
  const body = { code: "42501", message: "permission denied for table exercises" };
  const response = await refuse(body, 403)(ADDRESS, { method: "PATCH" });
  expect(await response.json()).toEqual(body);
  expect(await report()).toEqual({
    message: "Database refused PATCH exercises (403): 42501: permission denied for table exercises",
    fingerprint: ["database", "PATCH", "exercises", "42501"],
  });
});

it("leaves out what the user typed", async () => {
  await refuse({ code: "22P02", message: 'invalid input syntax for type numeric: "80 kg"', details: "80 kg" })(ADDRESS);
  expect((await report()).message).toBe("Database refused GET exercises (400): 22P02");
});

it("copes with an answer that isn't JSON", async () => {
  await reportRefusals(async () => new Response("Bad gateway", { status: 502 }))(ADDRESS);
  expect(await report()).toEqual({
    message: "Database refused GET exercises (502)",
    fingerprint: ["database", "GET", "exercises", "502"],
  });
});

it("stays quiet when it works, and when the connection is lost", async () => {
  await reportRefusals(async () => Response.json([]))(ADDRESS);
  await expect(reportRefusals(async () => Promise.reject(new TypeError("Load failed")))(ADDRESS)).rejects.toThrow();
  reportError(new Error("last")); // so there's something to wait for
  expect((await report()).message).toBe("last");
  expect(send).toHaveBeenCalledTimes(1);
});

it("says whose error it was, even if they sign out right after", async () => {
  setReportedUser("me");
  reportError(new Error("broken"));
  setReportedUser(undefined);
  await report();
  expect(send.mock.calls[0][1]).toBe("me");
});

it("tells a lost connection from a bug", () => {
  const event = (value: string) => ({ exception: { values: [{ value }] } }) as ErrorEvent;
  for (const message of ["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource.", "The operation was aborted."])
    expect(isLostConnection(event(message), true)).toBe(true);
  expect(isLostConnection(event("x is undefined"), true)).toBe(false);
  expect(isLostConnection(event("x is undefined"), false)).toBe(true);
});
