import { SessionKeepAlive } from "@/components/session-keep-alive";
import { TimeZoneSync } from "@/components/time-zone-sync";
import { RestAlertsSync } from "@/components/workout/rest-alerts-sync";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { PREFERENCE_COLUMNS, readPreferences } from "@/lib/preferences";
import { getTimeZone } from "@/lib/time-zone";
import { UserPreferencesProvider } from "@/contexts/user-preferences-context";

export default async function WorkoutLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  const db = await createClient();
  const { data: profile, error } = user
    ? await db.from("profiles").select(PREFERENCE_COLUMNS).eq("id", user.id).maybeSingle()
    : { data: null, error: null };
  // Better a retry than showing kg to someone who lifts in lbs.
  if (error) throw new Error("Couldn't load the profile", { cause: error });

  return (
    <UserPreferencesProvider value={readPreferences(profile)}>
      <SessionKeepAlive />
      <RestAlertsSync />
      <TimeZoneSync saved={await getTimeZone()} />
      <div className="mx-auto flex h-dvh w-full max-w-[480px] flex-col overflow-hidden">{children}</div>
    </UserPreferencesProvider>
  );
}
