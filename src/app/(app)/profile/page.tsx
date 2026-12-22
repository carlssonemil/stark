import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { ProfileClient } from "./profile-client";
import type { BodyWeightLog } from "./profile-client";
import { loadRecovery } from "@/lib/workout/muscle-recovery";

export default async function ProfilePage() {
  const db = await createClient();
  const user = await getCurrentUser();

  if (!user) {
    return (
      <ProfileClient
        email=""
        displayName=""
        preferredUnit="kg"
        bodyWeightLogs={[]}
        recoveryData={[]}
      />
    );
  }

  const [{ data: profile }, { data: rawLogs }, recoveryData] =
    await Promise.all([
      db
        .from("profiles")
        .select("display_name, preferred_unit")
        .eq("id", user.id)
        .single()
        .throwOnError(),
      db
        .from("body_weight_logs")
        .select("id, weight, logged_at")
        .eq("user_id", user.id)
        .order("logged_at", { ascending: false })
        .limit(60)
        .throwOnError(),
      loadRecovery(db, user.id),
    ]);

  const bodyWeightLogs: BodyWeightLog[] = (rawLogs ?? []).map((l: any) => ({
    id: l.id,
    weight: Number(l.weight),
    loggedAt: l.logged_at,
  }));

  return (
    <ProfileClient
      email={user.email ?? ""}
      displayName={profile?.display_name ?? ""}
      preferredUnit={(profile?.preferred_unit as "kg" | "lbs") ?? "kg"}
      bodyWeightLogs={bodyWeightLogs}
      recoveryData={recoveryData}
    />
  );
}
