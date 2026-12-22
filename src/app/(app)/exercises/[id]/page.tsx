import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { dayKey } from "@/lib/dates";
import { fetchAll } from "@/lib/db/fetch-all";
import { createClient } from "@/lib/db/server";
import { getTimeZone } from "@/lib/time-zone";
import { toProgressSet } from "@/lib/workout/load-progress";
import type { ExerciseSession } from "@/lib/workout/progress";
import { ExerciseClient } from "./exercise-client";

type SessionRow = {
  session_id: string;
  workout_sessions: { started_at: string; status: string };
  sets: Parameters<typeof toProgressSet>[0][];
};

const UUID = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;

export default async function ExercisePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");
  const db = await createClient();
  const timeZone = await getTimeZone();

  const [{ data: exercise }, rows, { data: templates }] = await Promise.all([
    db
      .from("exercises")
      .select("id, name, muscle_group, secondary_muscles, equipment, tracking_type, is_default")
      .eq("id", id)
      .maybeSingle()
      .throwOnError(),
    fetchAll<SessionRow>(async (from, to) => {
      const { data, error } = await db
        .from("session_exercises")
        .select(
          `session_id, workout_sessions!inner(started_at, status),
           sets(weight, reps, duration_seconds, is_warmup, completed_at)`,
        )
        .eq("exercise_id", id)
        .eq("workout_sessions.user_id", user.id)
        .order("id")
        .range(from, to);
      return { data: data as unknown as SessionRow[] | null, error };
    }),
    db.from("template_exercises").select("workout_templates!inner(name)").eq("exercise_id", id).throwOnError(),
  ]);
  if (!exercise) notFound();

  const history = rows
    .filter((row) => row.workout_sessions.status === "completed")
    .map((row): ExerciseSession => ({
      exerciseId: id,
      day: dayKey(row.workout_sessions.started_at, timeZone),
      sets: row.sets.map(toProgressSet),
    }));
  const names = (templates as unknown as { workout_templates: { name: string } }[]).map((t) => t.workout_templates.name);

  return (
    <ExerciseClient
      exercise={{
        id,
        name: exercise.name,
        muscle_group: exercise.muscle_group,
        equipment: exercise.equipment,
        tracking_type: exercise.tracking_type ?? "weight_reps",
        secondaryMuscles: exercise.secondary_muscles ?? [],
        own: !exercise.is_default,
      }}
      history={history}
      usedIn={{ workouts: new Set(rows.map((r) => r.session_id)).size, templates: [...new Set(names)] }}
      today={dayKey(new Date(), timeZone)}
    />
  );
}
