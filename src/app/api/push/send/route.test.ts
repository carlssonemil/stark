import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { query, verify, sendNotification } = vi.hoisted(() => ({
  query: vi.fn(),
  verify: vi.fn(),
  sendNotification: vi.fn(),
}));

vi.mock("@/lib/db/pool", () => ({ pool: { query } }));
vi.mock("@upstash/qstash", () => ({
  Receiver: class {
    verify = verify;
  },
}));
vi.mock("web-push", () => ({ default: { setVapidDetails: vi.fn(), sendNotification } }));

import { POST } from "./route";

const send = () =>
  POST(
    new NextRequest("https://stark.emca.app/api/push/send", {
      method: "POST",
      body: JSON.stringify({ userId: "u1", notificationId: "n1", notifBody: "Next set" }),
    }),
  );

const subscription = (name: string) => ({ endpoint: `https://push/${name}`, p256dh: "p", auth: "a" });

// The claim, then the subscriptions. Later queries return nothing.
function database({ claimed, subscriptions = [] }: { claimed: boolean; subscriptions?: object[] }) {
  query
    .mockResolvedValueOnce({ rows: claimed ? [{ user_id: "u1" }] : [] })
    .mockResolvedValueOnce({ rows: subscriptions });
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  verify.mockResolvedValue(true);
  query.mockResolvedValue({ rows: [] });
  sendNotification.mockResolvedValue({});
});

describe("POST /api/push/send", () => {
  it("refuses an invalid signature without touching the database", async () => {
    verify.mockResolvedValueOnce(false);
    expect((await send()).status).toBe(401);
    verify.mockRejectedValueOnce(new Error("bad signature"));
    expect((await send()).status).toBe(401);
    expect(query).not.toHaveBeenCalled();
  });

  it("sends nothing when the notification was already claimed or cancelled", async () => {
    database({ claimed: false });
    expect(await (await send()).json()).toEqual({ ok: true, skipped: true });
    expect(sendNotification).not.toHaveBeenCalled();
  });

  it("sends once per subscription", async () => {
    database({ claimed: true, subscriptions: [subscription("a"), subscription("b")] });
    expect(await (await send()).json()).toEqual({ ok: true });
    expect(query.mock.calls[0][1]).toEqual(["u1", "n1"]);
    expect(sendNotification.mock.calls.map(([to]) => to.endpoint)).toEqual([
      "https://push/a",
      "https://push/b",
    ]);
  });

  it("deletes only the subscription that has expired", async () => {
    database({ claimed: true, subscriptions: [subscription("gone"), subscription("ok")] });
    sendNotification.mockRejectedValueOnce({ statusCode: 410 });
    expect((await send()).status).toBe(200);
    expect(sendNotification).toHaveBeenCalledTimes(2);
    expect(query).toHaveBeenCalledTimes(3);
    expect(query.mock.calls[2][0]).toMatch(/DELETE FROM push_subscriptions/);
    expect(query.mock.calls[2][1]).toEqual(["https://push/gone"]);
  });

  it("reports a database failure so QStash tries again", async () => {
    query.mockReset();
    query.mockRejectedValueOnce(new Error("database unavailable"));
    expect((await send()).status).toBe(500);
  });
});
