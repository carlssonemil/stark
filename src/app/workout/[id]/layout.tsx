import { SessionKeepAlive } from "@/components/session-keep-alive";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { UserPreferencesProvider } from "@/contexts/user-preferences-context";
import type { DistanceUnit, WeightUnit } from "@/lib/utils";

export default async function WorkoutLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const user = await getCurrentUser();

  let weightUnit: WeightUnit = "kg";
  let distanceUnit: DistanceUnit = "km";
  let defaultRestSeconds = 60;
  let progressionRepTarget = 8;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("preferred_unit, preferred_distance_unit, preferences")
      .eq("id", user.id)
      .single();
    if (profile?.preferred_unit === "lbs") weightUnit = "lbs";
    if (profile?.preferred_distance_unit === "mi") distanceUnit = "mi";
    const prefs = profile?.preferences as any;
    if (typeof prefs?.default_rest_seconds === "number") defaultRestSeconds = prefs.default_rest_seconds;
    if (typeof prefs?.progression_rep_target === "number") progressionRepTarget = prefs.progression_rep_target;
  }

  return (
    <UserPreferencesProvider weightUnit={weightUnit} distanceUnit={distanceUnit} defaultRestSeconds={defaultRestSeconds} progressionRepTarget={progressionRepTarget}>
      <SessionKeepAlive />
      <div className="flex h-dvh flex-col items-center overflow-hidden bg-background">
        <div className="flex h-full w-full max-w-3xl flex-col overflow-hidden">
          {children}
        </div>
      </div>
    </UserPreferencesProvider>
  );
}
