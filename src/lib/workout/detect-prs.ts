import type { NeonPostgrestClient } from "@neon/postgrest-js";

export type RecordType = "max_weight" | "max_reps" | "max_volume" | "max_e1rm";

export type PRResult = {
  exerciseId: string;
  exerciseName: string;
  recordType: RecordType;
  value: number;
  setId: string | null;
};

const PAGE_SIZE = 1000;

function e1rm(weight: number, reps: number): number {
  return weight * (1 + reps / 30);
}

/** The best set of each kind. On a tie the earliest in the list wins. */
export function findBests<T extends { weight: number; reps: number }>(sets: T[]): Map<RecordType, { value: number; set: T }> {
  const bests = new Map<RecordType, { value: number; set: T }>();
  for (const set of sets) {
    const weight = Number(set.weight);
    const reps = Number(set.reps);
    if (reps <= 0) continue;
    const values: [RecordType, number][] = [
      ["max_weight", weight],
      ["max_reps", reps],
      ["max_volume", weight * reps],
      ["max_e1rm", e1rm(weight, reps)],
    ];
    for (const [type, value] of values) {
      if (value > (bests.get(type)?.value ?? 0)) bests.set(type, { value, set });
    }
  }
  return bests;
}

/** Saves what the workout did better than ever before. Safe to run again. */
export async function detectAndSavePRs(
  sessionId: string,
  userId: string,
  db: NeonPostgrestClient
): Promise<PRResult[]> {
  const { data: sessionExercises } = await db
    .from("session_exercises")
    .select(
      `id, exercise_id, exercises(id, name), sets(id, weight, reps, is_warmup, completed_at)`
    )
    .eq("session_id", sessionId)
    .throwOnError();

  const newPRs: PRResult[] = [];

  for (const se of sessionExercises) {
    const exercise = se.exercises as unknown as { id: string; name: string } | null;
    if (!exercise) continue;

    const sets = se.sets as { id: string; weight: number; reps: number; is_warmup: boolean; completed_at: string | null }[];
    const bests = findBests(sets.filter((s) => !s.is_warmup && s.completed_at !== null));
    if (bests.size === 0) continue;

    // Fetch existing PRs for this exercise. A failure must stop here: with no
    // records to compare against, a lower value would replace the real one.
    const { data: existingPRs } = await db
      .from("personal_records")
      .select("record_type, value")
      .eq("user_id", userId)
      .eq("exercise_id", exercise.id)
      .throwOnError();
    const current = new Map(existingPRs.map((pr) => [pr.record_type as RecordType, Number(pr.value)]));

    for (const [recordType, { value, set }] of bests) {
      if (value <= (current.get(recordType) ?? 0)) continue;
      await db.from("personal_records").upsert(
        {
          user_id: userId,
          exercise_id: exercise.id,
          record_type: recordType,
          value,
          set_id: set.id,
          achieved_at: new Date().toISOString(),
        },
        { onConflict: "user_id,exercise_id,record_type" }
      ).throwOnError();
      newPRs.push({ exerciseId: exercise.id, exerciseName: exercise.name, recordType, value, setId: set.id });
    }
  }

  return newPRs;
}

/** The saved records that were set in this workout, and haven't been beaten since. */
export async function getSessionRecords(
  sessionId: string,
  userId: string,
  db: NeonPostgrestClient
): Promise<PRResult[]> {
  const { data } = await db
    .from("personal_records")
    .select(
      "exercise_id, record_type, value, set_id, exercises(name), sets!inner(session_exercises!inner(session_id))"
    )
    .eq("user_id", userId)
    .eq("sets.session_exercises.session_id", sessionId)
    .throwOnError();

  return data.map((row) => ({
    exerciseId: row.exercise_id,
    exerciseName: (row.exercises as unknown as { name: string } | null)?.name ?? "",
    recordType: row.record_type,
    value: Number(row.value),
    setId: row.set_id,
  }));
}

/** Works out the records again from all remaining sets, after a workout was edited or deleted. */
export async function recalculateRecords(
  exerciseIds: string[],
  userId: string,
  db: NeonPostgrestClient
): Promise<void> {
  for (const exerciseId of new Set(exerciseIds)) {
    const sets: { id: string; weight: number; reps: number; date: string }[] = [];
    // The database never returns more than one page at a time.
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data } = await db
        .from("sets")
        .select(
          "id, weight, reps, session_exercises!inner(exercise_id, workout_sessions!inner(user_id, status, started_at))"
        )
        .eq("session_exercises.exercise_id", exerciseId)
        .eq("session_exercises.workout_sessions.user_id", userId)
        .eq("session_exercises.workout_sessions.status", "completed")
        .eq("is_warmup", false)
        .not("completed_at", "is", null)
        .order("id")
        .range(from, from + PAGE_SIZE - 1)
        .throwOnError();
      for (const row of data) {
        const { workout_sessions } = row.session_exercises as unknown as {
          workout_sessions: { started_at: string };
        };
        sets.push({ id: row.id, weight: row.weight, reps: row.reps, date: workout_sessions.started_at });
      }
      if (data.length < PAGE_SIZE) break;
    }

    sets.sort((a, b) => a.date.localeCompare(b.date));
    const bests = findBests(sets);

    if (bests.size > 0) {
      await db.from("personal_records").upsert(
        [...bests].map(([recordType, { value, set }]) => ({
          user_id: userId,
          exercise_id: exerciseId,
          record_type: recordType,
          value,
          set_id: set.id,
          achieved_at: set.date,
        })),
        { onConflict: "user_id,exercise_id,record_type" }
      ).throwOnError();
    }

    const outdated = db.from("personal_records").delete().eq("user_id", userId).eq("exercise_id", exerciseId);
    await (bests.size > 0
      ? outdated.not("record_type", "in", `(${[...bests.keys()].join(",")})`)
      : outdated
    ).throwOnError();
  }
}
