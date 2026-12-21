import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { SettingsClient } from "./settings-client";

export default async function SettingsPage() {
  const supabase = await createClient();
  const user = await getCurrentUser();

  let preferredUnit: "kg" | "lbs" = "kg";
  let preferredDistanceUnit: "km" | "mi" = "km";
  let defaultRestSeconds = 120;
  let progressionRepTarget = 8;
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("preferred_unit, preferred_distance_unit, preferences")
      .eq("id", user.id)
      .single();
    if (profile?.preferred_unit === "lbs") preferredUnit = "lbs";
    if (profile?.preferred_distance_unit === "mi") preferredDistanceUnit = "mi";
    const prefs = profile?.preferences as any;
    if (typeof prefs?.default_rest_seconds === "number") defaultRestSeconds = prefs.default_rest_seconds;
    if (typeof prefs?.progression_rep_target === "number") progressionRepTarget = prefs.progression_rep_target;
  }

  return <SettingsClient preferredUnit={preferredUnit} preferredDistanceUnit={preferredDistanceUnit} defaultRestSeconds={defaultRestSeconds} progressionRepTarget={progressionRepTarget} />;
}
