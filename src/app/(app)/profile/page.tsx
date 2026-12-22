import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { dayKey } from "@/lib/dates";
import { createClient } from "@/lib/db/server";
import { getTimeZone } from "@/lib/time-zone";
import { loadRecovery } from "@/lib/workout/muscle-recovery";
import { ProfileClient } from "./profile-client";

export const metadata = { title: "Me | Stark" };

export default async function ProfilePage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  const db = await createClient();
  const [{ data: logs }, recovery, timeZone] = await Promise.all([
    db
      .from("body_weight_logs")
      .select("id, weight, logged_at")
      .eq("user_id", user.id)
      .order("logged_at", { ascending: false })
      // More than twice a day for the 12 weeks in the chart
      .limit(200)
      .throwOnError(),
    loadRecovery(db, user.id),
    getTimeZone(),
  ]);

  return (
    <ProfileClient
      logs={logs.map((l) => ({ id: l.id, weight: Number(l.weight), loggedAt: l.logged_at }))}
      recovery={recovery}
      timeZone={timeZone}
      today={dayKey(new Date(), timeZone)}
    />
  );
}
