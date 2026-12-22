import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { PREFERENCE_COLUMNS, readPreferences } from "@/lib/preferences";
import { getTimeZone } from "@/lib/time-zone";
import { BottomNav } from "@/components/bottom-nav";
import { SideNav } from "@/components/side-nav";
import { UserPreferencesProvider } from "@/contexts/user-preferences-context";
import { PushSubscriptionSync } from "@/components/push-subscription-sync";
import { SessionKeepAlive } from "@/components/session-keep-alive";
import { TimeZoneSync } from "@/components/time-zone-sync";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/auth/login");

  const db = await createClient();
  const { data: profile, error } = await db
    .from("profiles")
    .select(`onboarded, ${PREFERENCE_COLUMNS}`)
    .eq("id", user.id)
    .maybeSingle();

  // Onboarding overwrites the profile, so only go there when it's truly missing.
  if (error) throw new Error("Couldn't load the profile", { cause: error });
  if (!profile?.onboarded) redirect("/onboarding");

  return (
    <UserPreferencesProvider value={readPreferences(profile)}>
      <SessionKeepAlive />
      <PushSubscriptionSync />
      <TimeZoneSync saved={await getTimeZone()} />
      <div className="flex h-dvh overflow-hidden">
        <SideNav className="hidden lg:flex" />
        <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
          <main className="min-h-0 flex-1 overflow-y-auto">
            <div className="mx-auto flex min-h-full w-full flex-col max-w-[480px] lg:max-w-[1200px]">{children}</div>
          </main>
          <BottomNav className="lg:hidden" />
        </div>
      </div>
    </UserPreferencesProvider>
  );
}
