import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { getTimeZone } from "@/lib/time-zone";
import { dayKey } from "@/lib/dates";
import { getSessionRecords } from "@/lib/workout/detect-prs";
import { fetchWorkout } from "@/lib/workout/fetch-workout";
import { fetchComparison, newBests } from "@/lib/workout/summary";
import { WorkoutClient } from "./workout-client";

export default async function WorkoutPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  const db = await createClient();

  const workout = await fetchWorkout(id, user.id, db);
  if (!workout) notFound();
  if (workout.status !== "completed") redirect(`/workout/${id}`);

  const records = await getSessionRecords(id, user.id, db);
  const { earlier } = await fetchComparison(workout, records.map((r) => r.exerciseId), user.id, db);

  const timeZone = await getTimeZone();
  const thisYear = dayKey(new Date(), timeZone).slice(0, 4);
  const day = dayKey(workout.startedAt, timeZone);
  return (
    <WorkoutClient
      workout={workout}
      date={new Date(workout.startedAt).toLocaleDateString("en-GB", {
        weekday: "long", day: "numeric", month: "long", ...(day.slice(0, 4) !== thisYear && { year: "numeric" }), timeZone,
      })}
      month={day.slice(0, 7)}
      bests={newBests(workout, records, earlier).filter((b) => b.recordType !== "max_duration")}
    />
  );
}
