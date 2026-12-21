import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { StatsClient } from "./stats-client";

export type SessionSummary = {
  id: string;
  startedAt: string;
  durationMinutes: number;
  rating: number | null;
  volumeByMuscle: Record<string, number>;
  setsByMuscle: Record<string, number>;
  totalVolume: number;
  totalReps: number;
  exerciseCount: number;
  exerciseNames: string[];
};

export type PREntry = {
  exerciseName: string;
  muscle: string;
  recordType: "max_weight" | "max_reps" | "max_volume" | "max_e1rm";
  value: number;
  achievedAt: string;
  isRecent: boolean;
};

export type ExerciseOption = { id: string; name: string };

// ─── helpers (run server-side) ────────────────────────────────────────────────

export default async function StatsPage() {
  const db = await createClient();
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");

  const [{ data: rawSessions }, { data: rawPRs }] = await Promise.all([
    db
      .from("workout_sessions")
      .select(
        `id, started_at, ended_at, rating, total_volume,
         session_exercises(
           exercises(name, muscle_group),
           sets(weight, reps, is_warmup)
         )`
      )
      .eq("user_id", user.id)
      .eq("status", "completed")
      .order("started_at")
      .throwOnError(),
    db
      .from("personal_records")
      .select(
        `exercise_id, record_type, value, achieved_at,
         exercises(name, muscle_group)`
      )
      .eq("user_id", user.id)
      .order("achieved_at", { ascending: false })
      .throwOnError(),
  ]);

  // Map sessions to compact summaries
  const sessions: SessionSummary[] = (rawSessions ?? []).map((s: any) => {
    const volumeByMuscle: Record<string, number> = {};
    const setsByMuscle: Record<string, number> = {};
    let totalReps = 0;

    for (const se of s.session_exercises ?? []) {
      const muscle: string = se.exercises?.muscle_group ?? "other";
      for (const set of se.sets ?? []) {
        if (!set.is_warmup && set.weight != null && set.reps != null) {
          const vol = Number(set.weight) * Number(set.reps);
          volumeByMuscle[muscle] = (volumeByMuscle[muscle] ?? 0) + vol;
          setsByMuscle[muscle] = (setsByMuscle[muscle] ?? 0) + 1;
          totalReps += Number(set.reps);
        }
      }
    }

    const durationMinutes = s.ended_at
      ? Math.round(
          (new Date(s.ended_at).getTime() - new Date(s.started_at).getTime()) /
            60000
        )
      : 0;

    return {
      id: s.id,
      startedAt: s.started_at,
      durationMinutes,
      rating: s.rating,
      volumeByMuscle,
      setsByMuscle,
      totalVolume: Number(s.total_volume ?? 0),
      totalReps,
      exerciseCount: (s.session_exercises ?? []).length,
      exerciseNames: (s.session_exercises ?? [])
        .map((se: any) => se.exercises?.name)
        .filter(Boolean) as string[],
    };
  });

  // PR board
  const recentCutoff = new Date(
    Date.now() - 30 * 24 * 60 * 60 * 1000
  ).toISOString();
  const prs: PREntry[] = (rawPRs ?? []).map((pr: any) => ({
    exerciseName: pr.exercises?.name ?? "Unknown",
    muscle: pr.exercises?.muscle_group ?? "other",
    recordType: pr.record_type,
    value: Number(pr.value),
    achievedAt: pr.achieved_at,
    isRecent: pr.achieved_at >= recentCutoff,
  }));

  // Unique exercises that have any personal record (for e1RM progression picker)
  const exerciseMap = new Map<string, ExerciseOption>();
  for (const pr of rawPRs ?? []) {
    if (pr.exercise_id && !exerciseMap.has(pr.exercise_id)) {
      exerciseMap.set(pr.exercise_id, {
        id: pr.exercise_id,
        name: (pr as any).exercises?.name ?? "Unknown",
      });
    }
  }
  const exerciseOptions = [...exerciseMap.values()].sort((a, b) =>
    a.name.localeCompare(b.name)
  );

  return <StatsClient sessions={sessions} prs={prs} exerciseOptions={exerciseOptions} />;
}

