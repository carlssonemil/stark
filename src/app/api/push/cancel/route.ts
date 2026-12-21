import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";

export async function POST() {
  const supabase = await createClient();
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  await supabase
    .from("push_notification_schedule")
    .update({ cancelled: true })
    .eq("user_id", user.id);

  return NextResponse.json({ ok: true });
}
