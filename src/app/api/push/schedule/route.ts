import { NextRequest, NextResponse } from "next/server";
import { Client } from "@upstash/qstash";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { endsAt, body: notifBody } = await req.json();
  if (typeof endsAt !== "number") {
    return NextResponse.json({ error: "endsAt must be a number" }, { status: 400 });
  }

  const delaySeconds = Math.ceil((endsAt - Date.now()) / 1000);
  if (delaySeconds <= 0) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const notificationId = crypto.randomUUID();

  const { error: dbError } = await supabase.from("push_notification_schedule").upsert(
    {
      user_id: user.id,
      notification_id: notificationId,
      ends_at: new Date(endsAt).toISOString(),
      cancelled: false,
      created_at: new Date().toISOString(),
    },
    { onConflict: "user_id" }
  );

  if (dbError) return NextResponse.json({ error: dbError.message }, { status: 500 });

  const qstash = new Client({ token: process.env.QSTASH_TOKEN! });
  await qstash.publishJSON({
    url: `${process.env.NEXT_PUBLIC_APP_URL}/api/push/send`,
    delay: delaySeconds,
    body: { userId: user.id, notificationId, notifBody: typeof notifBody === "string" ? notifBody : undefined },
  });

  return NextResponse.json({ ok: true });
}
