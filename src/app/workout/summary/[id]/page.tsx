import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { dayKey } from "@/lib/dates";
import { createClient } from "@/lib/db/server";
import { getTimeZone } from "@/lib/time-zone";
import { earnedIn } from "@/lib/workout/achievements";
import { detectAndSavePRs, getSessionRecords } from "@/lib/workout/detect-prs";
import { fetchWorkout } from "@/lib/workout/fetch-workout";
import { loadAchievements } from "@/lib/workout/load-achievements";
import { changedExercises, fetchComparison, newBests } from "@/lib/workout/summary";
import { SummaryClient } from "./summary-client";

export default async function SummaryPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ changed?: string; skipped?: string; new?: string }>;
}) {
  const { id } = await params;
  const { changed, skipped: skippedParam, new: isNew } = await searchParams;
  const skipped = typeof skippedParam === "string" ? skippedParam.split(",") : [];

  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  const db = await createClient();

  const workout = await fetchWorkout(id, user.id, db);
  if (!workout) notFound();
  if (workout.status !== "completed") redirect(`/workout/${id}`);

  const timeZone = await getTimeZone();
  // Only right after the workout. The summary matters more, so it never waits for a retry.
  const achieving = isNew
    ? loadAchievements(db, user.id, timeZone, dayKey(new Date(), timeZone))
        .then(({ earned, unit }) => earnedIn(id, earned, unit))
        .catch(() => null)
    : null;

  // Saved when the workout ended, unless that failed. Read back, so a reload shows the same.
  await detectAndSavePRs(id, user.id, db);
  const records = await getSessionRecords(id, user.id, db);

  const timed = workout.exercises.filter((e) => e.trackingType === "duration").map((e) => e.exerciseId);
  const compared = [...new Set([...records.map((r) => r.exerciseId), ...timed])];
  const { isFirst, previousVolume, earlier } = await fetchComparison(workout, compared, user.id, db);

  let change: string | null = null;
  if (changed && workout.templateId) {
    const { data } = await db
      .from("template_exercises")
      .select("exercise_id, exercises(name)")
      .eq("template_id", workout.templateId)
      .order("order")
      .throwOnError();
    const planned = data.map((row) => ({
      exerciseId: row.exercise_id as string,
      name: (row.exercises as unknown as { name: string } | null)?.name ?? "",
    }));
    change = changedExercises(workout.exercises, planned, skipped);
  }

  return (
    <SummaryClient
      workout={workout}
      date={new Date(workout.startedAt).toLocaleDateString("en-GB", {
        weekday: "long", day: "numeric", month: "long", timeZone,
      })}
      earned={await achieving}
      bests={newBests(workout, records, earlier)}
      isFirst={isFirst}
      previousVolume={previousVolume}
      change={change}
      skipped={skipped}
    />
  );
}
