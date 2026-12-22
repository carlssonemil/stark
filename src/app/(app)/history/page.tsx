import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { dayKey } from "@/lib/dates";
import { createClient } from "@/lib/db/server";
import { getTimeZone } from "@/lib/time-zone";
import { loadHistory } from "@/lib/workout/load-history";
import { HistoryClient } from "./history-client";

export const metadata = { title: "History | Stark" };

export default async function HistoryPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  const timeZone = await getTimeZone();
  const workouts = await loadHistory(await createClient(), user.id, timeZone);
  return <HistoryClient workouts={workouts} today={dayKey(new Date(), timeZone)} />;
}
