import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import type { Preferences } from "@/lib/preferences";

/** Where each setting is kept: in a column of its own, or in `preferences`. */
const COLUMNS: Partial<Record<keyof Preferences, string>> = {
  weightUnit: "preferred_unit",
  distanceUnit: "preferred_distance_unit",
};
const KEYS: Partial<Record<keyof Preferences, string>> = {
  defaultRestSeconds: "default_rest_seconds",
  progressionRepTarget: "progression_rep_target",
  restAlerts: "rest_alerts",
};

/** Changes your row in `profiles`. Rejects when that fails. */
export async function saveProfile(values: Record<string, unknown>): Promise<void> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Can't save without a login");
  await createClient().from("profiles").update(values).eq("id", user.id).throwOnError();
}

/** Saves one setting. Rejects when that fails. */
export async function savePreference<K extends keyof Preferences>(key: K, value: Preferences[K]): Promise<void> {
  const column = COLUMNS[key];
  if (column) return saveProfile({ [column]: value });
  await createClient().rpc("set_profile_preference", { p_key: KEYS[key], p_value: value }).throwOnError();
}
