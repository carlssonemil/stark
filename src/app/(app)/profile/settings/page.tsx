import { createClient } from "@/lib/supabase/server";
import { SettingsClient } from "./settings-client";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  let preferredUnit: "kg" | "lbs" = "kg";
  let preferredDistanceUnit: "km" | "mi" = "km";
  if (user) {
    const { data: profile } = await supabase
      .from("profiles")
      .select("preferred_unit, preferred_distance_unit")
      .eq("id", user.id)
      .single();
    if (profile?.preferred_unit === "lbs") preferredUnit = "lbs";
    if (profile?.preferred_distance_unit === "mi") preferredDistanceUnit = "mi";
  }

  return <SettingsClient preferredUnit={preferredUnit} preferredDistanceUnit={preferredDistanceUnit} />;
}
