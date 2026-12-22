import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { dayKey } from "@/lib/dates";
import { createClient } from "@/lib/db/server";
import { getTimeZone } from "@/lib/time-zone";
import { loadProgress } from "@/lib/workout/load-progress";
import { ExercisesClient } from "./exercises-client";

export default async function ExercisesPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  const db = await createClient();
  const timeZone = await getTimeZone();
  const today = dayKey(new Date(), timeZone);
  const [{ data: all }, progress] = await Promise.all([
    db.from("exercises").select("id, name, muscle_group, equipment, tracking_type").order("name").throwOnError(),
    loadProgress(db, user.id, timeZone, today),
  ]);
  return <ExercisesClient all={all} done={progress.exercises} mostDone={progress.top.all} today={today} />;
}
