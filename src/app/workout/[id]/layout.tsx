import { createClient } from "@/lib/supabase/server";
import { UserPreferencesProvider } from "@/contexts/user-preferences-context";
import type { DistanceUnit, WeightUnit } from "@/lib/utils";

export default async function WorkoutLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  let weightUnit: WeightUnit = "kg";
  let distanceUnit: DistanceUnit = "km";
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("preferred_unit, preferred_distance_unit")
      .eq("id", user.id)
      .single();
    if (profile?.preferred_unit === "lbs") weightUnit = "lbs";
    if (profile?.preferred_distance_unit === "mi") distanceUnit = "mi";
  }

  return (
    <UserPreferencesProvider weightUnit={weightUnit} distanceUnit={distanceUnit}>
      <div className="flex h-dvh flex-col items-center overflow-hidden bg-background">
        <div className="flex h-full w-full max-w-3xl flex-col overflow-hidden">
          {children}
        </div>
      </div>
    </UserPreferencesProvider>
  );
}
