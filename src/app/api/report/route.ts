import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/session";
import { reportServerError } from "@/lib/monitoring/server";
import { MAX_REPORT_LENGTH, sendUserReport } from "@/lib/user-reports";

// "Report a problem" in Settings
export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { text, wantsReply } = (await request.json().catch(() => null)) ?? {};
  if (typeof text !== "string" || !text.trim() || text.length > MAX_REPORT_LENGTH) {
    return NextResponse.json({ error: "Invalid report" }, { status: 400 });
  }

  try {
    const sent = await sendUserReport({
      userId: user.id,
      text,
      browser: request.headers.get("user-agent") ?? "unknown",
      // Only shared when they ask for a reply
      replyTo: wantsReply === true ? user.email : undefined,
    });
    if (!sent) return NextResponse.json({ error: "Too many reports" }, { status: 429 });
  } catch (error) {
    reportServerError("report", error);
    return NextResponse.json({ error: "Couldn't send the report" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
