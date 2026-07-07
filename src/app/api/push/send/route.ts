import { NextRequest, NextResponse } from "next/server";
import { Receiver } from "@upstash/qstash";
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";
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
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!
    );

    // Atomic claim: races the local SW timer's identical claim on the same
    // notificationId, and closes the TOCTOU window a plain select-then-send
    // had against a concurrent cancel.
    const { data: claimed, error: claimError } = await supabase
      .from("push_notification_schedule")
      .delete()
      .eq("user_id", userId)
      .eq("notification_id", notificationId)
      .eq("cancelled", false)
      .select("user_id");

    if (claimError) {
      console.error("[push/send] claim error:", claimError);
      return NextResponse.json({ error: claimError.message }, { status: 500 });
    }
    if (!claimed?.length) {
      return NextResponse.json({ ok: true, skipped: true });
    }

    const { data: subscriptions } = await supabase
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth")
      .eq("user_id", userId);

    if (!subscriptions?.length) {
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
            console.error("[push/send] webpush error:", err);
            if (err.statusCode === 410) {
              await supabase
                .from("push_subscriptions")
                .delete()
                .eq("endpoint", sub.endpoint);
            }
          })
      )
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[push/send] handler error:", err);
    return NextResponse.json({ error: "Internal error" }, { status: 500 });
  }
}
