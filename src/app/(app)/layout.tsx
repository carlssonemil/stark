import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { BottomNav } from "@/components/bottom-nav";
import { SideNav } from "@/components/side-nav";
import { UserPreferencesProvider } from "@/contexts/user-preferences-context";
import { PushSubscriptionSync } from "@/components/push-subscription-sync";
import { SessionKeepAlive } from "@/components/session-keep-alive";
import type { DistanceUnit, WeightUnit } from "@/lib/utils";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");

  const supabase = await createClient();
  const { data: profile, error } = await supabase
    .from("profiles")
    .select("onboarded, preferred_distance_unit, preferred_unit, preferences")
    .eq("id", user.id)
    .maybeSingle();

  // Onboarding overwrites the profile, so only go there when it's truly missing.
  if (error) throw new Error("Couldn't load the profile", { cause: error });
  if (!profile?.onboarded) redirect("/onboarding");

  const distanceUnit: DistanceUnit =
    profile?.preferred_distance_unit === "mi" ? "mi" : "km";
  const weightUnit: WeightUnit =
    profile?.preferred_unit === "lbs" ? "lbs" : "kg";
  const defaultRestSeconds: number =
    (profile?.preferences as any)?.default_rest_seconds ?? 60;
  const progressionRepTarget: number =
    (profile?.preferences as any)?.progression_rep_target ?? 8;

  return (
    <UserPreferencesProvider distanceUnit={distanceUnit} weightUnit={weightUnit} defaultRestSeconds={defaultRestSeconds} progressionRepTarget={progressionRepTarget}>
      <SessionKeepAlive />
      <PushSubscriptionSync />
      <div className="flex h-dvh overflow-hidden">
        <SideNav className="hidden lg:flex" />
        <div className="flex flex-1 flex-col overflow-hidden">
          <main className="flex-1 overflow-y-auto pb-16 lg:pb-0">
            <div className="mx-auto w-full max-w-3xl">{children}</div>
          </main>
          <BottomNav className="lg:hidden" />
        </div>
      </div>
    </UserPreferencesProvider>
  );
}
