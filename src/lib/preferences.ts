import type { DistanceUnit, WeightUnit } from "@/lib/utils";

export interface Preferences {
  weightUnit: WeightUnit;
  distanceUnit: DistanceUnit;
  defaultRestSeconds: number;
  progressionRepTarget: number;
  restAlerts: boolean;
}

/** The columns `readPreferences` needs. */
export const PREFERENCE_COLUMNS = "preferred_unit, preferred_distance_unit, preferences";

type ProfileRow = {
  preferred_unit?: string | null;
  preferred_distance_unit?: string | null;
  preferences?: unknown;
} | null;

export function readPreferences(profile: ProfileRow): Preferences {
  const saved = (profile?.preferences ?? {}) as Record<string, unknown>;
  const number = (key: string, fallback: number) =>
    typeof saved[key] === "number" ? saved[key] : fallback;
  return {
    weightUnit: profile?.preferred_unit === "lbs" ? "lbs" : "kg",
    distanceUnit: profile?.preferred_distance_unit === "mi" ? "mi" : "km",
    defaultRestSeconds: number("default_rest_seconds", 120),
    progressionRepTarget: number("progression_rep_target", 8),
    restAlerts: saved.rest_alerts !== false,
  };
}
