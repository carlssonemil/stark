import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { dayKey } from "@/lib/dates";
import { createClient } from "@/lib/db/server";
import { getTimeZone } from "@/lib/time-zone";
import { loadAchievements } from "@/lib/workout/load-achievements";
import { AchievementsClient } from "./achievements-client";

export const metadata = { title: "Achievements | Stark" };

export default async function AchievementsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  const timeZone = await getTimeZone();
  const { earned, next } = await loadAchievements(await createClient(), user.id, timeZone, dayKey(new Date(), timeZone));
  return <AchievementsClient earned={earned} next={next} />;
}
