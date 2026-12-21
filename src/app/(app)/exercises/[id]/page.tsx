import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Dumbbell } from "lucide-react";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ExerciseProgression,
  type ProgressionPoint,
} from "./exercise-progression";
import { ExerciseHistory } from "./exercise-history";
import { ExerciseEditButton } from "./exercise-edit-button";

function muscleColor(muscle: string): string {
  const map: Record<string, string> = {
    chest: "bg-red-500/10 text-red-400 border-red-500/20",
    back: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    shoulders: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
    legs: "bg-purple-500/10 text-purple-400 border-purple-500/20",
    hamstrings: "bg-purple-500/10 text-purple-400 border-purple-500/20",
    glutes: "bg-pink-500/10 text-pink-400 border-pink-500/20",
    calves: "bg-orange-500/10 text-orange-400 border-orange-500/20",
    biceps: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
    triceps: "bg-teal-500/10 text-teal-400 border-teal-500/20",
    core: "bg-green-500/10 text-green-400 border-green-500/20",
  };
  return map[muscle] ?? "bg-muted text-muted-foreground border-border";
}

export default async function ExerciseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = await createClient();

  const { data: exercise } = await db
    .from("exercises")
    .select("*")
    .eq("id", id)
    .maybeSingle()
    .throwOnError();

  if (!exercise) notFound();

  // Fetch progression data for authenticated users (RLS ensures user's data only)
  const user = await getCurrentUser();

  const progressionData: ProgressionPoint[] = [];

  if (user) {
    const { data: seRows } = await db
      .from("session_exercises")
      .select(
        `session_id, workout_sessions(started_at, status, ended_at), sets(weight, reps, is_warmup)`
      )
      .eq("exercise_id", id)
      .throwOnError();

    // Group sets by session, compute metrics
    const sessionMap = new Map<
      string,
      {
        date: string;
        sets: Array<{ weight: number; reps: number; isWarmup: boolean }>;
      }
    >();

    for (const row of (seRows ?? []) as any[]) {
      const ws = row.workout_sessions;
      if (!ws || ws.status !== "completed") continue;
      const existing = sessionMap.get(row.session_id);
      const rowSets = (row.sets ?? []).map((s: any) => ({
        weight: Number(s.weight),
        reps: Number(s.reps),
        isWarmup: s.is_warmup,
      }));
      if (existing) {
        existing.sets.push(...rowSets);
      } else {
        sessionMap.set(row.session_id, { date: ws.started_at, sets: rowSets });
      }
    }

    for (const { date, sets } of Array.from(sessionMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    )) {
      const working = sets.filter(
        (s) => !s.isWarmup && s.weight > 0 && s.reps > 0
      );
      if (working.length === 0) continue;
      const e1rm =
        Math.round(
          Math.max(...working.map((s) => s.weight * (1 + s.reps / 30))) * 10
        ) / 10;
      const volume = Math.round(
        working.reduce((a, s) => a + s.weight * s.reps, 0)
      );
      const maxWeight = Math.max(...working.map((s) => s.weight));
      progressionData.push({ date, e1rm, volume, maxWeight });
    }
  }

  return (
    <div className="space-y-6 p-4 pt-4">
      <Link
        href="/exercises"
        className="inline-flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Exercises
      </Link>

      <div className="space-y-1">
        <div className="flex items-start justify-between gap-2">
          <h1 className="text-2xl font-bold leading-tight">{exercise.name}</h1>
          {!exercise.is_default ? (
            <ExerciseEditButton
              exerciseId={exercise.id}
              defaultValues={{
                name: exercise.name,
                muscle_group: exercise.muscle_group,
                equipment: exercise.equipment,
                tracking_type: exercise.tracking_type ?? "weight_reps",
              }}
            />
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${muscleColor(exercise.muscle_group)}`}
          >
            {exercise.muscle_group}
          </span>
          <Badge variant="secondary" className="capitalize">
            <Dumbbell className="mr-1 h-3 w-3" />
            {exercise.equipment.replace(/_/g, ' ')}
          </Badge>
        </div>
      </div>

      {exercise.secondary_muscles?.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Secondary muscles
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex flex-wrap gap-1.5">
              {exercise.secondary_muscles.map((m: string) => (
                <Badge key={m} variant="outline" className="capitalize">
                  {m}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            Progression
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-0">
          <ExerciseProgression data={progressionData} />
        </CardContent>
      </Card>

      {user && (
        <ExerciseHistory exerciseId={id} trackingType={exercise.tracking_type ?? "weight_reps"} />
      )}
    </div>
  );
}
