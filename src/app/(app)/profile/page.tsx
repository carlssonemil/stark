import { getCurrentUser } from "@/lib/auth/session";
import { createClient } from "@/lib/db/server";
import { ProfileClient } from "./profile-client";
import type { BodyWeightLog } from "./profile-client";
import { computeRecovery, MUSCLE_GROUPS } from "@/lib/workout/muscle-recovery";
import type { RecoveryEntry } from "@/lib/workout/muscle-recovery";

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

  const since14d = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

  const [{ data: profile }, { data: rawLogs }, { data: recentSessions }] =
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
      db
        .from("workout_sessions")
        .select(
          `id, started_at, ended_at,
           session_exercises(
             exercises(muscle_group),
             sets(weight, reps, is_warmup)
           )`
        )
        .eq("user_id", user.id)
        .eq("status", "completed")
        .gte("started_at", since14d)
        .order("started_at", { ascending: false })
        .throwOnError(),
    ]);

  const bodyWeightLogs: BodyWeightLog[] = (rawLogs ?? []).map((l: any) => ({
    id: l.id,
    weight: Number(l.weight),
    loggedAt: l.logged_at,
  }));

  const recoveryData: RecoveryEntry[] = MUSCLE_GROUPS.map((m) =>
    computeRecovery(m, recentSessions ?? [])
  );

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
