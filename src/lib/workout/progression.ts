export const DEFAULT_PROGRESSION_REP_TARGET = 8;

// Returns the set with the highest weight, normalizing across dropsets / increasesets.
// e.g. 40/50/60 → 60kg set; 60/60/60/40 → 60kg set.
export function topSetForProgression<T extends { weight: number }>(
  sets: T[] | null | undefined
): T | undefined {
  if (!sets?.length) return undefined;
  return sets.reduce((top, s) => (s.weight > top.weight ? s : top));
}

// topSet: source of the weight value (highest-weight set, normalizes dropsets).
// lastSet: governs whether to progress — must have hit repTarget to earn a weight increase.
export function applyDoubleProgression(
  topSet: { weight: number; reps: number } | undefined,
  lastSet: { reps: number } | undefined,
  trackingType: 'weight_reps' | 'duration' | 'cardio',
  increment: number,
  repTarget: number = DEFAULT_PROGRESSION_REP_TARGET
): { weight: number; reps: number } {
  if (!topSet || trackingType !== 'weight_reps' || topSet.reps === 0) {
    return { weight: topSet?.weight ?? 0, reps: topSet?.reps ?? 0 };
  }
  if ((lastSet ?? topSet).reps >= repTarget) {
    return { weight: topSet.weight + increment, reps: topSet.reps };
  }
  return { weight: topSet.weight, reps: topSet.reps + 1 };
}
