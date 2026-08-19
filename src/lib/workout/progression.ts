export const DEFAULT_PROGRESSION_REP_TARGET = 8;

// Returns the set with the highest weight, normalizing across dropsets / increasesets.
// e.g. 40/50/60 → 60kg set; 60/60/60/40 → 60kg set.
export function topSetForProgression<T extends { weight: number }>(
  sets: T[] | null | undefined
): T | undefined {
  if (!sets?.length) return undefined;
  return sets.reduce((top, s) => (s.weight > top.weight ? s : top));
}

// The most recent set performed at the top (working) weight — e.g. for 60/60/50
// (a drop-set finisher) or 80/70/70 (top set + back-off), this is the last set at
// the heaviest weight, not the literal last set in the array. That's the set whose
// rep count is representative of performance at the actual working weight.
export function lastSetAtTopWeight<T extends { weight: number }>(
  sets: T[] | null | undefined,
  topWeight: number
): T | undefined {
  if (!sets?.length) return undefined;
  const atTopWeight = sets.filter((s) => s.weight === topWeight);
  return atTopWeight[atTopWeight.length - 1];
}

// topSet: source of the weight value (highest-weight set, normalizes dropsets).
// lastSet: governs whether to progress — must have hit repTarget to earn a weight increase.
// Should be the last set at topSet's weight (see lastSetAtTopWeight), not just the
// last set overall, otherwise a lighter back-off/drop-set masks the target being met.
export function applyDoubleProgression(
  topSet: { weight: number; reps: number } | undefined,
  lastSet: { reps: number } | undefined,
  trackingType: 'weight_reps' | 'duration' | 'cardio',
  increment: number,
  repTarget: number = DEFAULT_PROGRESSION_REP_TARGET,
  isMaxedOut: boolean = false
): { weight: number; reps: number } {
  if (!topSet || trackingType !== 'weight_reps' || topSet.reps === 0) {
    return { weight: topSet?.weight ?? 0, reps: topSet?.reps ?? 0 };
  }
  const governingReps = (lastSet ?? topSet).reps;
  // Maxed-out equipment can't take a heavier weight, so never take this branch —
  // fall through to the reps-increase branch below unconditionally instead.
  if (!isMaxedOut && governingReps >= repTarget) {
    return { weight: topSet.weight + increment, reps: topSet.reps };
  }
  // Only climb toward repTarget if the prescribed reps were actually met —
  // falling short (e.g. 6/6/5 against a 6/6/6 prescription) must repeat the
  // same target, not creep upward regardless of the miss.
  if (governingReps >= topSet.reps) {
    return { weight: topSet.weight, reps: topSet.reps + 1 };
  }
  return { weight: topSet.weight, reps: topSet.reps };
}
