import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { dayKey, weekday } from "@/lib/dates";
import { createClient } from "@/lib/db/server";
import { getTimeZone } from "@/lib/time-zone";
import { loadRecovery } from "@/lib/workout/muscle-recovery";
import { tiredMuscles } from "@/lib/workout/recovery-text";
import { PlannerClient } from "./planner-client";

export const metadata = { title: "Plan | Stark" };

/** Most trained first. */
function musclesOf(rows: { target_sets: number; exercises: { muscle_group: string } | null }[]): string[] {
  const sets = new Map<string, number>();
  for (const { target_sets, exercises } of rows)
    if (exercises) sets.set(exercises.muscle_group, (sets.get(exercises.muscle_group) ?? 0) + target_sets);
  return [...sets].toSorted((a, b) => b[1] - a[1]).map(([muscle]) => muscle);
}

export default async function PlannerPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  const db = await createClient();

  const [{ data: templates }, { data: schedule }, recovery, timeZone] = await Promise.all([
    db
      .from("workout_templates")
      .select("id, name, template_exercises(target_sets, exercises(muscle_group))")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .throwOnError(),
    db.from("weekly_schedule").select("day_of_week, template_id").eq("user_id", user.id).throwOnError(),
    loadRecovery(db, user.id),
    getTimeZone(),
  ]);
  const today = weekday(dayKey(new Date(), timeZone));

  return (
    <PlannerClient
      templates={templates.map((t) => ({
        id: t.id,
        name: t.name,
        exercises: t.template_exercises.length,
        muscles: musclesOf(t.template_exercises as unknown as Parameters<typeof musclesOf>[0]),
      }))}
      schedule={Object.fromEntries(schedule.map((s) => [s.day_of_week, s.template_id]))}
      tired={Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((day) => [day, tiredMuscles(recovery, day, today)]))}
      today={today}
    />
  );
}
