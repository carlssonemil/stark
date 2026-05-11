export type RecoveryEntry = {
  muscle: string;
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

/**
 * Computes fatigue/recovery status for a single muscle group.
 *
 * Improvements over the naive "most recent session only" model:
 * - Accumulates fatigue from ALL sessions in the window (not just latest)
 * - Exponential decay with ~48h half-life (resistance training norm)
 * - Intensity combines volume load AND set count so bodyweight work registers
 * - Multiple sessions on the same muscle accumulate, capped at 1.0
 */
export function computeRecovery(muscle: string, recentSessions: any[]): RecoveryEntry {
  let totalFatigue = 0;
  let mostRecentAt: string | null = null;
  let mostRecentHours: number | null = null;

  for (const session of recentSessions) {
    let muscleVolume = 0;
    let workingSets = 0;

    for (const se of session.session_exercises ?? []) {
      if (se.exercises?.muscle_group === muscle) {
        for (const s of se.sets ?? []) {
          if (!s.is_warmup) {
            workingSets++;
            if (Number(s.weight) > 0 && Number(s.reps) > 0) {
              muscleVolume += Number(s.weight) * Number(s.reps);
            }
          }
        }
      }
    }

    if (workingSets === 0) continue;

    const endedAt: string = session.ended_at ?? session.started_at;
    const hoursSince = (Date.now() - new Date(endedAt).getTime()) / 3_600_000;

    if (mostRecentHours === null || hoursSince < mostRecentHours) {
      mostRecentHours = hoursSince;
      mostRecentAt = endedAt;
    }

    // Exponential decay: ~48h half-life suits resistance training recovery
    const decay = Math.exp(-hoursSince / 48);

    // Intensity: combine volume load and set count (handles bodyweight where weight=0)
    // ~3000 kg-reps = moderate session (3×10 @ 100 kg)
    // ~4 working sets = moderate volume
    const volumeIntensity = Math.min(1, muscleVolume / 3000);
    const setIntensity = Math.min(1, workingSets / 4);
    const intensity = Math.max(volumeIntensity, setIntensity * 0.6);

    totalFatigue += intensity * decay;
  }

  // Cap at 1.0 — multiple sessions accumulate but saturate at peak fatigue
  const fatigueScore = Math.min(1, totalFatigue);

  let status: RecoveryEntry["status"];
  if (fatigueScore > 0.55) status = "overtrained";
  else if (fatigueScore > 0.3) status = "fatigued";
  else if (fatigueScore > 0.08) status = "recovering";
  else status = "fresh";

  return { muscle, fatigueScore, status, lastTrainedAt: mostRecentAt, hoursSince: mostRecentHours };
}

/**
 * Projects the recovery status of a muscle for a specific future day of week.
 * Applies the same exponential decay model forward in time.
 */
export function projectRecoveryForDay(entry: RecoveryEntry | undefined, targetDow: number): RecoveryEntry["status"] {
  if (!entry || entry.hoursSince === null) return "fresh";
  if (entry.status === "fresh" && entry.fatigueScore <= 0.08) return "fresh";

  const today = new Date().getDay();
  let daysAway = (targetDow - today + 7) % 7;
  if (daysAway === 0) daysAway = 7; // same weekday → next week occurrence

  const hoursFromNow = daysAway * 24;
  const futureHours = entry.hoursSince + hoursFromNow;

  // Ratio of future decay to current decay gives fraction of fatigue remaining
  const decayRatio = Math.exp(-futureHours / 48) / Math.exp(-entry.hoursSince / 48);
  const projectedFatigue = entry.fatigueScore * decayRatio;

  if (projectedFatigue > 0.55) return "overtrained";
  if (projectedFatigue > 0.3) return "fatigued";
  if (projectedFatigue > 0.08) return "recovering";
  return "fresh";
}
