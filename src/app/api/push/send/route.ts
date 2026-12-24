import { NextRequest, NextResponse } from "next/server";
import { Receiver } from "@upstash/qstash";
import webpush from "web-push";
import { pool } from "@/lib/db/pool";
import { reportServerError } from "@/lib/monitoring/server";
import { NOTIF_TITLE, NOTIF_BODY } from "@/lib/rest-timer-notification";

webpush.setVapidDetails(
  process.env.VAPID_SUBJECT!,
  process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
  process.env.VAPID_PRIVATE_KEY!
);

const receiver = new Receiver({
  currentSigningKey: process.env.QSTASH_CURRENT_SIGNING_KEY!,
  nextSigningKey: process.env.QSTASH_NEXT_SIGNING_KEY!,
});

export async function POST(req: NextRequest) {
  const body = await req.text();
  const signature = req.headers.get("upstash-signature") ?? "";

  let isValid = false;
  try {
    isValid = await receiver.verify({ signature, body });
  } catch (err) {
    console.error("[push/send] signature verification failed:", err);
    return new NextResponse("Unauthorized", { status: 401 });
  }
  if (!isValid) {
    console.error("[push/send] signature invalid (returned false)");
    return new NextResponse("Unauthorized", { status: 401 });
  }

  let userId: string, notificationId: string, notifBody: string | undefined;
  try {
    ({ userId, notificationId, notifBody } = JSON.parse(body));
  } catch {
    return NextResponse.json({ error: "Invalid body" }, { status: 400 });
  }

  try {
    // Atomic claim: races the local SW timer's identical claim on the same
    // notificationId, and closes the TOCTOU window a plain select-then-send
    // had against a concurrent cancel.
    const { rows: claimed } = await pool.query(
      `DELETE FROM push_notification_schedule
       WHERE user_id = $1 AND notification_id = $2 AND cancelled = false
       RETURNING user_id`,
      [userId, notificationId]
    );
    if (!claimed.length) {
      return NextResponse.json({ ok: true, skipped: true });
    }

    const { rows: subscriptions } = await pool.query<{
      endpoint: string;
      p256dh: string;
      auth: string;
    }>("SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = $1", [userId]);

    if (!subscriptions.length) {
      return NextResponse.json({ ok: true, noSubscriptions: true });
    }

    const payload = JSON.stringify({ title: NOTIF_TITLE, body: notifBody || NOTIF_BODY });

    await Promise.allSettled(
      subscriptions.map((sub) =>
        webpush
          .sendNotification(
            { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
            payload
          )
          .catch(async (err: { statusCode?: number }) => {
            // 410 is a device that stopped its alerts
            if (err.statusCode !== 410) return reportServerError("push/send", err);
            await pool.query("DELETE FROM push_subscriptions WHERE endpoint = $1", [
              sub.endpoint,
            ]);
          })
      )
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    reportServerError("push/send", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
