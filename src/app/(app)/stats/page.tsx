import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { dayKey } from "@/lib/dates";
import { createClient } from "@/lib/db/server";
import { getTimeZone } from "@/lib/time-zone";
import { loadProgress } from "@/lib/workout/load-progress";
import { StatsClient } from "./stats-client";

export default async function StatsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  const timeZone = await getTimeZone();
  const today = dayKey(new Date(), timeZone);
  return <StatsClient progress={await loadProgress(await createClient(), user.id, timeZone, today)} today={today} />;
}
