import type { NeonPostgrestClient } from "@neon/postgrest-js";

export type PRResult = {
  exerciseId: string;
  exerciseName: string;
  recordType: "max_weight" | "max_reps" | "max_volume" | "max_e1rm";
  value: number;
  setId: string | null;
};

function e1rm(weight: number, reps: number): number {
  return weight * (1 + reps / 30);
}

export async function detectAndSavePRs(
  sessionId: string,
  userId: string,
  db: NeonPostgrestClient
): Promise<PRResult[]> {
  // Fetch all working sets for the session with exercise info
  const { data: sessionExercises } = await db
    .from("session_exercises")
    .select(
      `id, exercise_id, exercises(id, name), sets(id, weight, reps, is_warmup)`
    )
    .eq("session_id", sessionId)
    .throwOnError();

  const newPRs: PRResult[] = [];

  for (const se of sessionExercises) {
    const exercise = se.exercises as unknown as { id: string; name: string } | null;
    if (!exercise) continue;

    const workingSets = (
      se.sets as Array<{
        id: string;
        weight: number;
        reps: number;
        is_warmup: boolean;
      }>
    ).filter((s) => !s.is_warmup && s.reps > 0);

    if (workingSets.length === 0) continue;

    // Compute session bests per record type
    const candidates: {
      recordType: PRResult["recordType"];
      value: number;
      setId: string;
    }[] = [];

    for (const s of workingSets) {
      const weight = Number(s.weight);
      const reps = Number(s.reps);
      candidates.push({ recordType: "max_weight", value: weight, setId: s.id });
      candidates.push({ recordType: "max_reps", value: reps, setId: s.id });
      candidates.push({
        recordType: "max_volume",
        value: weight * reps,
        setId: s.id,
      });
      candidates.push({
        recordType: "max_e1rm",
        value: e1rm(weight, reps),
        setId: s.id,
      });
    }

    // Group by recordType and take the best per type
    const bestByType = new Map<
      string,
      { value: number; setId: string }
    >();
    for (const c of candidates) {
      const existing = bestByType.get(c.recordType);
      if (!existing || c.value > existing.value) {
        bestByType.set(c.recordType, { value: c.value, setId: c.setId });
      }
    }

    // Fetch existing PRs for this exercise. A failure must stop here: with no
    // records to compare against, a lower value would replace the real one.
    const { data: existingPRs } = await db
      .from("personal_records")
      .select("record_type, value")
      .eq("user_id", userId)
      .eq("exercise_id", exercise.id)
      .throwOnError();

    const currentBests = new Map<string, number>(
      (existingPRs ?? []).map((pr) => [pr.record_type, Number(pr.value)])
    );

    for (const [recordType, { value, setId }] of bestByType.entries()) {
      if (value <= 0) continue;
      const current = currentBests.get(recordType) ?? 0;

      if (value > current) {
        // Upsert new PR
        await db.from("personal_records").upsert(
          {
            user_id: userId,
            exercise_id: exercise.id,
            record_type: recordType,
            value,
            set_id: setId,
            achieved_at: new Date().toISOString(),
          },
          { onConflict: "user_id,exercise_id,record_type" }
        ).throwOnError();

        newPRs.push({
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          recordType: recordType as PRResult["recordType"],
          value,
          setId,
        });
      }
    }
  }

  return newPRs;
}
