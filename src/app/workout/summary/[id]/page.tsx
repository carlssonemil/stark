import { notFound, redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { detectAndSavePRs } from "@/lib/workout/detect-prs";
import { SummaryClient } from "./summary-client";

export default async function SummaryPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const db = await createClient();

  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");

  // Fetch session
  const { data: session } = await db
    .from("workout_sessions")
    .select("id, started_at, ended_at, total_volume, rating, status")
    .eq("id", id)
    .eq("user_id", user.id)
    .maybeSingle()
    .throwOnError();

  if (!session) notFound();
  if (session.status !== "completed") redirect(`/workout/${id}`);

  // Fetch exercises + sets
  const { data: sessionExercises } = await db
    .from("session_exercises")
    .select(
      `id, order, exercises(id, name, muscle_group), sets(id, weight, reps, rir, is_warmup, set_number)`
    )
    .eq("session_id", id)
    .order("order")
    .throwOnError();

  // Detect & save PRs (idempotent via upsert)
  const newPRs = await detectAndSavePRs(id, user.id, db);

  const exercises = (sessionExercises ?? []).map((se) => ({
    id: se.id,
    order: se.order,
    exercise: se.exercises as unknown as { id: string; name: string; muscle_group: string },
    sets: (
      se.sets as Array<{
        id: string;
        weight: number;
        reps: number;
        rir: number | null;
        is_warmup: boolean;
        set_number: number;
      }>
    ).sort((a, b) => a.set_number - b.set_number),
  }));

  return (
    <SummaryClient
      session={{
        id: session.id,
        startedAt: session.started_at,
        endedAt: session.ended_at,
        totalVolume: session.total_volume,
        rating: session.rating,
      }}
      exercises={exercises}
      newPRs={newPRs}
    />
  );
}
