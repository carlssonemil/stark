import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import { useWorkoutStore } from "@/stores/workout-store";

/** Starts a workout without exercises and returns its id. Rejects when that fails. */
export async function startEmpty(): Promise<string> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Can't start a workout without a login");
  const { data } = await createClient()
    .from("workout_sessions")
    .insert({ user_id: user.id, status: "active" })
    .select("id")
    .single()
    .throwOnError();
  useWorkoutStore.getState().initSession(data.id);
  return data.id;
}

/** Starts a workout from a template and returns its id. Rejects when that fails. */
export const startTemplate = (id: string, options: { restSeconds: number; repTarget: number }): Promise<string> =>
  useWorkoutStore.getState().startFromTemplate(id, options.restSeconds, options.repTarget);
