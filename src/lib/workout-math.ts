/**
 * Pure workout math utilities — safe to import in tests with no side effects.
 */

/**
 * Epley formula: estimated one-rep max from a working set.
 * Returns 0 for invalid inputs.
 */
export function calcE1RM(weight: number, reps: number): number {
  if (weight <= 0 || reps <= 0) return 0;
  if (reps === 1) return weight;
  return Math.round((weight * (1 + reps / 30)) * 10) / 10;
}

/** Volume for a single set (weight × reps). */
export function calcSetVolume(weight: number, reps: number): number {
  return weight * reps;
}

/** Total volume across multiple sets. */
export function calcTotalVolume(sets: Array<{ weight: number; reps: number }>): number {
  return sets.reduce((sum, s) => sum + s.weight * s.reps, 0);
}

/** Returns true when newValue is a new personal record. */
export function isNewPR(newValue: number, existing: number | undefined): boolean {
  return existing === undefined || newValue > existing;
}

/**
 * Fatigue decay score for a muscle group: 0 (fully fresh) → 1 (maximally fatigued).
 * @param hoursSince  Hours elapsed since the last training session for this muscle.
 * @param volume      Total volume (kg × reps) done in that last session.
 */
export function calcFatigueScore(hoursSince: number, volume: number): number {
  // Full recovery assumed at 72 h; diminishes linearly before that.
  const decay = Math.max(0, 1 - hoursSince / 72);
  // Volume effect saturates at 3000 kg total volume.
  const volumeFactor = Math.min(1, volume / 3000);
  return decay * volumeFactor;
}

export type FatigueStatus = "fresh" | "recovering" | "fatigued" | "overtrained";

/** Categorical fatigue label from a 0–1 score. */
export function fatigueStatus(score: number): FatigueStatus {
  if (score > 0.6) return "overtrained";
  if (score > 0.35) return "fatigued";
  if (score > 0.1) return "recovering";
  return "fresh";
}
