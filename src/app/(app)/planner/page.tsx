import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { PlannerClient } from "./planner-client";
import { computeRecovery, MUSCLE_GROUPS } from "@/lib/workout/muscle-recovery";
import type { RecoveryEntry } from "@/lib/workout/muscle-recovery";

export default async function PlannerPage() {
  const db = await createClient();

  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");

  const since14d = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

  const [{ data: schedule }, { data: exercises }, { data: seRows }, { data: recentSessions }] =
    await Promise.all([
      db
        .from("weekly_schedule")
        .select("day_of_week, template_id, workout_templates(name)")
        .eq("user_id", user.id)
        .throwOnError(),
      db
        .from("exercises")
        .select("id, name, muscle_group, secondary_muscles, equipment, is_default")
        .order("name")
        .throwOnError(),
      db.rpc("get_exercise_session_counts").throwOnError(),
      db
        .from("workout_sessions")
        .select(
          `id, started_at, ended_at,
           session_exercises(exercises(muscle_group), sets(weight, reps, is_warmup))`
        )
        .eq("user_id", user.id)
        .eq("status", "completed")
        .gte("started_at", since14d)
        .order("started_at", { ascending: false })
        .throwOnError(),
    ]);

  const initialSchedule = (schedule ?? []).map((s) => ({
    dayOfWeek: s.day_of_week,
    templateId: s.template_id,
    templateName: (s.workout_templates as any)?.name ?? "",
  }));

  const countMap: Record<string, number> = {};
  for (const row of (seRows ?? []) as any[]) {
    countMap[row.exercise_id] = row.session_count;
  }

  const recoveryMap: Record<string, RecoveryEntry> = {};
  for (const muscle of MUSCLE_GROUPS) {
    recoveryMap[muscle] = computeRecovery(muscle, recentSessions ?? []);
  }

  return (
    <PlannerClient
      initialSchedule={initialSchedule}
      exercises={exercises ?? []}
      countMap={countMap}
      recoveryMap={recoveryMap}
    />
  );
}

