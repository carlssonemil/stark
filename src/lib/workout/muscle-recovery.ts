import type { NeonPostgrestClient } from "@neon/postgrest-js";

export type RecoveryEntry = {
  muscle: string;
  /** 0 is fresh, 1 as tired as it gets. */
  fatigueScore: number;
  status: "fresh" | "recovering" | "fatigued" | "overtrained";
  lastTrainedAt: string | null;
  hoursSince: number | null;
};

export const MUSCLE_GROUPS = [
  "back",
  "biceps",
  "calves",
  "chest",
  "core",
  "glutes",
  "hamstrings",
  "legs",
  "shoulders",
  "triceps",
] as const;

export type RecentWorkout = {
  started_at: string;
  ended_at: string | null;
  session_exercises: {
    exercises: { muscle_group: string } | null;
    sets: { weight: number; reps: number; is_warmup: boolean; completed_at: string | null }[];
  }[];
};

const DAYS_BACK = 14;
const HALF_LIFE_HOURS = 48;

const statusOf = (fatigue: number): RecoveryEntry["status"] =>
  fatigue > 0.55 ? "overtrained" : fatigue > 0.3 ? "fatigued" : fatigue > 0.08 ? "recovering" : "fresh";

/**
 * Computes fatigue/recovery status for a single muscle group.
 *
 * - Accumulates fatigue from all recent workouts, capped at 1
 * - Exponential decay over about 48 hours
 * - Combines volume load and set count, so bodyweight work registers
 */
export function computeRecovery(muscle: string, recent: RecentWorkout[], now: number): RecoveryEntry {
  let fatigue = 0;
  let lastTrainedAt: string | null = null;
  let latest: number | null = null;

  for (const workout of recent) {
    const sets = workout.session_exercises
      .filter((se) => se.exercises?.muscle_group === muscle)
      .flatMap((se) => se.sets)
      .filter((s) => !s.is_warmup && s.completed_at !== null);
    if (sets.length === 0) continue;

    const endedAt = workout.ended_at ?? workout.started_at;
    const hoursSince = Math.max(0, (now - Date.parse(endedAt)) / 3_600_000);
    if (latest === null || hoursSince < latest) {
      latest = hoursSince;
      lastTrainedAt = endedAt;
    }

    // About 3000 kg in total, or a bit more than 4 sets, is as hard as it gets
    const volume = sets.reduce((sum, s) => sum + Number(s.weight) * Number(s.reps), 0);
    const intensity = Math.max(Math.min(1, volume / 3000), Math.min(1, sets.length / 4) * 0.6);
    fatigue += intensity * Math.exp(-hoursSince / HALF_LIFE_HOURS);
  }

  const fatigueScore = Math.min(1, fatigue);
  return { muscle, fatigueScore, status: statusOf(fatigueScore), lastTrainedAt, hoursSince: latest };
}

/** How a muscle will be on a weekday, 0 being Sunday. That's within the coming week, or today. */
export function projectRecoveryForDay(
  entry: RecoveryEntry | undefined,
  weekday: number,
  today: number,
): RecoveryEntry["status"] {
  if (!entry) return "fresh";
  const days = (weekday - today + 7) % 7;
  return statusOf(entry.fatigueScore * Math.exp((-days * 24) / HALF_LIFE_HOURS));
}

/** How every muscle is right now. Rejects when it can't be loaded. */
export async function loadRecovery(db: NeonPostgrestClient, userId: string): Promise<RecoveryEntry[]> {
  const now = Date.now();
  const { data } = await db
    .from("workout_sessions")
    .select(
      `started_at, ended_at,
       session_exercises(exercises(muscle_group), sets(weight, reps, is_warmup, completed_at))`,
    )
    .eq("user_id", userId)
    .eq("status", "completed")
    .gte("started_at", new Date(now - DAYS_BACK * 24 * 3_600_000).toISOString())
    .throwOnError();
  return MUSCLE_GROUPS.map((muscle) => computeRecovery(muscle, data as unknown as RecentWorkout[], now));
}
