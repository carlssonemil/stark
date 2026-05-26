export const DEFAULT_PROGRESSION_REP_TARGET = 8;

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
