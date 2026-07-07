import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { notificationId } = await req.json();
  if (typeof notificationId !== "string" || !notificationId) {
    return NextResponse.json({ error: "notificationId must be a non-empty string" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("push_notification_schedule")
    .delete()
    .eq("user_id", user.id)
    .eq("notification_id", notificationId)
    .eq("cancelled", false)
    .select("user_id");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ claimed: (data?.length ?? 0) > 0 });
}
