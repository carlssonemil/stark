import type { NeonPostgrestClient } from "@neon/postgrest-js";

import { toLocalInput } from "@/lib/dates";
import { fetchAll } from "@/lib/db/fetch-all";
import { metersToUnit, type DistanceUnit, type WeightUnit } from "@/lib/utils";

type ExportedSet = {
  set_number: number;
  weight: number;
  reps: number;
  rir: number | null;
  is_warmup: boolean;
  duration_seconds: number | null;
  distance_meters: number | null;
  incline: number | null;
  completed_at: string | null;
  notes: string | null;
};
type ExportedWorkout = {
  started_at: string;
  status: string;
  template: { name: string } | null;
  exercises: { order: number; exercise: { name: string; tracking_type: string }; sets: ExportedSet[] }[];
};
type ExportedTemplate = { exercises: { order: number }[] };
type ExportedProfile = { preferred_unit: WeightUnit; preferred_distance_unit: DistanceUnit };
export type ExportedData = {
  profile: ExportedProfile;
  body_weight: object[];
  own_exercises: object[];
  templates: ExportedTemplate[];
  week: object[];
  workouts: ExportedWorkout[];
  bests: object[];
};

const EXERCISE = "exercise:exercises(name, muscle_group, equipment, tracking_type)";
const WORKOUT = `started_at, ended_at, status, total_volume, rating, rating_comment, notes, template:workout_templates(name),
  exercises:session_exercises(order, superset_group, rest_seconds, progression_increment, is_maxed_out, started_at, completed_at, ${EXERCISE},
    sets(set_number, weight, reps, rir, is_warmup, duration_seconds, distance_meters:distance, incline, completed_at, notes))`
  .replace(/\s+/g, "");
const TEMPLATE = `name, randomize_order, created_at, updated_at,
  exercises:template_exercises(order, superset_group, target_sets, target_reps, rest_seconds, progression_increment, is_maxed_out, notes, ${EXERCISE})`
  .replace(/\s+/g, "");

/**
 * Everything the user has put into Stark. Leaves out what only makes the app
 * work: logins, and which phones get alerts. Rejects when any of it can't be loaded.
 */
export async function loadExport(db: NeonPostgrestClient, userId: string): Promise<ExportedData> {
  const all = <T extends object>(table: string, columns: string, owner: string, order: string) =>
    fetchAll<T>(async (from, to) => {
      const { data, error } = await db
        .from(table)
        .select(columns)
        .eq(owner, userId)
        .order(order)
        .order("id")
        .range(from, to);
      return { data: data as unknown as T[] | null, error };
    });

  const [profile, body_weight, own_exercises, templates, week, workouts, bests] = await Promise.all([
    db
      .from("profiles")
      .select("display_name, preferred_unit, preferred_distance_unit, preferences, created_at")
      .eq("id", userId)
      .single()
      .throwOnError(),
    all("body_weight_logs", "weight, logged_at, notes", "user_id", "logged_at"),
    all("exercises", "name, muscle_group, secondary_muscles, equipment, tracking_type, created_at", "created_by", "name"),
    all<ExportedTemplate>("workout_templates", TEMPLATE, "user_id", "name"),
    all("weekly_schedule", "day_of_week, template:workout_templates(name)", "user_id", "day_of_week"),
    all<ExportedWorkout>("workout_sessions", WORKOUT, "user_id", "started_at"),
    all("personal_records", "record_type, value, achieved_at, exercise:exercises(name)", "user_id", "achieved_at"),
  ]);
  // The database returns what's inside a row in any order.
  for (const { exercises } of [...templates, ...workouts]) exercises.sort((a, b) => a.order - b.order);
  for (const { exercises } of workouts)
    for (const { sets } of exercises)
      sets.sort((a, b) => Number(b.is_warmup) - Number(a.is_warmup) || a.set_number - b.set_number);
  return { profile: profile.data as ExportedProfile, body_weight, own_exercises, templates, week, workouts, bests };
}

/** Everything, for moving it to another app. */
export function toJson(data: ExportedData, email: string): string {
  return JSON.stringify({ exported_at: new Date().toISOString(), email, ...data }, null, 2);
}

const cell = (value: string | number | null) => {
  const text = String(value ?? "");
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};

/** One row for each finished set. Values that don't belong to the kind of exercise stay empty. */
export function toCsv({ profile, workouts }: ExportedData, timeZone: string): string {
  const { preferred_unit: weightUnit, preferred_distance_unit: distanceUnit } = profile;
  const rows: (string | number | null)[][] = [
    ["Date", "Workout", "Exercise", "Set", "Warm-up", `Weight (${weightUnit})`, "Reps", "Reps left", "Seconds", `Distance (${distanceUnit})`, "Incline (%)", "Notes"],
  ];
  for (const { started_at, status, template, exercises } of workouts) {
    if (status !== "completed") continue;
    const date = toLocalInput(started_at, timeZone).replace("T", " ");
    for (const { exercise, sets } of exercises)
      for (const set of sets) {
        if (set.completed_at === null) continue;
        const lifted = exercise.tracking_type === "weight_reps";
        rows.push([
          date,
          template?.name ?? null,
          exercise.name,
          set.set_number,
          set.is_warmup ? "yes" : "no",
          lifted ? set.weight : null,
          lifted ? set.reps : null,
          set.rir,
          set.duration_seconds,
          set.distance_meters === null ? null : Number(metersToUnit(set.distance_meters, distanceUnit).toFixed(3)),
          set.incline,
          set.notes,
        ]);
      }
  }
  // Without the mark at the start, Excel gets letters such as "å" wrong.
  return `\ufeff${rows.map((row) => row.map(cell).join(",")).join("\r\n")}\r\n`;
}
