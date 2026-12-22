import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { dayKey } from "@/lib/dates";
import { createClient } from "@/lib/db/server";
import { getTimeZone } from "@/lib/time-zone";
import { loadProgress } from "@/lib/workout/load-progress";
import { BestsClient } from "./bests-client";

export default async function BestsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  const timeZone = await getTimeZone();
  const today = dayKey(new Date(), timeZone);
  const { exercises } = await loadProgress(await createClient(), user.id, timeZone, today);
  return <BestsClient exercises={exercises} today={today} />;
}
