export const DEFAULT_PROGRESSION_REP_TARGET = 8;

// Returns the set with the highest weight, normalizing across dropsets / increasesets.
// e.g. 40/50/60 → 60kg set; 60/60/60/40 → 60kg set.
export function topSetForProgression<T extends { weight: number }>(
  sets: T[] | null | undefined
): T | undefined {
  if (!sets?.length) return undefined;
  return sets.reduce((top, s) => (s.weight > top.weight ? s : top));
}

export function applyDoubleProgression(
  prev: { weight: number; reps: number } | undefined,
  trackingType: 'weight_reps' | 'duration' | 'cardio',
  increment: number,
  repTarget: number = DEFAULT_PROGRESSION_REP_TARGET
): { weight: number; reps: number } {
  if (!prev || trackingType !== 'weight_reps' || prev.reps === 0) {
    return { weight: prev?.weight ?? 0, reps: prev?.reps ?? 0 };
  }
  if (prev.reps >= repTarget) {
    return { weight: prev.weight + increment, reps: prev.reps };
  }
  return { weight: prev.weight, reps: prev.reps + 1 };
}
