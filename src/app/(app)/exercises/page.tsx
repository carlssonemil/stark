import { createClient } from "@/lib/db/server";
import { ExerciseList } from "@/components/exercises/exercise-list";

export default async function ExercisesPage() {
  const db = await createClient();

  const [{ data: exercises, error }, { data: seRows }] = await Promise.all([
    db
      .from("exercises")
      .select("id, name, muscle_group, secondary_muscles, equipment, is_default")
      .order("name"),
    db.rpc("get_exercise_session_counts"),
  ]);

  const countMap: Record<string, number> = {};
  for (const row of (seRows ?? []) as any[]) {
    countMap[row.exercise_id] = row.session_count;
  }

  if (error) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center p-4 text-center">
        <div>
          <p className="font-medium text-destructive">Failed to load exercises</p>
          <p className="mt-1 text-sm text-muted-foreground">{error.message}</p>
        </div>
      </div>
    );
  }

  return <ExerciseList exercises={exercises ?? []} countMap={countMap} />;
}
