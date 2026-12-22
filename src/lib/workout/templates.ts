import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import { uuid } from "@/lib/utils";

/** An exercise in a template, as the editor changes it. */
export type TemplateExercise = {
  /** The row's id in the database. New ones get theirs in the browser. */
  id: string;
  exerciseId: string;
  name: string;
  supersetGroup: number | null;
  sets: number;
};

export type Template = { id: string; name: string; shuffle: boolean; exercises: TemplateExercise[] };

/** What a new exercise starts with. */
export type NewExercisePlan = { reps: string; restSeconds: number };

type Db = ReturnType<typeof createClient>;

const planOf = (e: TemplateExercise, order: number) => ({ order, superset_group: e.supersetGroup, target_sets: e.sets });

const newRow = (templateId: string, e: TemplateExercise, order: number, plan: NewExercisePlan) => ({
  id: e.id,
  template_id: templateId,
  exercise_id: e.exerciseId,
  ...planOf(e, order),
  target_reps: plan.reps,
  rest_seconds: plan.restSeconds,
});

/** Creates a template and returns its id. Rejects when that fails, and then leaves nothing behind. */
export async function createTemplate(
  { name, shuffle, exercises }: Omit<Template, "id">,
  planFor: (exercise: TemplateExercise) => NewExercisePlan,
): Promise<string> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Can't create a template without a login");
  const db = createClient();
  const { data } = await db
    .from("workout_templates")
    .insert({ user_id: user.id, name, randomize_order: shuffle })
    .select("id")
    .single()
    .throwOnError();
  try {
    if (exercises.length > 0)
      await db
        .from("template_exercises")
        .insert(exercises.map((e, i) => newRow(data.id, e, i, planFor(e))))
        .throwOnError();
  } catch (e) {
    await db.from("workout_templates").delete().eq("id", data.id);
    throw e;
  }
  return data.id;
}

/**
 * Saves an edited template. Exercises that stay keep everything the editor
 * doesn't show, such as rest and weight steps. Deletes come last, so a failure
 * halfway loses nothing, and saving again is safe.
 */
export async function updateTemplate(before: Template, after: Template, plan: NewExercisePlan): Promise<void> {
  const db = createClient();
  await db
    .from("workout_templates")
    .update({ name: after.name, randomize_order: after.shuffle })
    .eq("id", after.id)
    .throwOnError();

  const old = new Set(before.exercises.map((e) => e.id));
  const added = after.exercises.flatMap((e, i) => (old.has(e.id) ? [] : [newRow(after.id, e, i, plan)]));
  if (added.length > 0) await db.from("template_exercises").upsert(added).throwOnError();
  for (const [order, e] of after.exercises.entries())
    if (old.has(e.id)) await db.from("template_exercises").update(planOf(e, order)).eq("id", e.id).throwOnError();

  const kept = new Set(after.exercises.map((e) => e.id));
  const gone = before.exercises.map((e) => e.id).filter((id) => !kept.has(id));
  if (gone.length > 0) await db.from("template_exercises").delete().in("id", gone).throwOnError();
}

/** Also clears it from the week. */
export async function deleteTemplate(id: string): Promise<void> {
  await createClient().from("workout_templates").delete().eq("id", id).throwOnError();
}

// Adds the new rows before removing the old ones, so a dropped connection never
// leaves a template empty. Saving again cleans up any leftovers.
async function replaceExercises(db: Db, templateId: string, rows: object[]) {
  const { data: old } = await db.from("template_exercises").select("id").eq("template_id", templateId).throwOnError();
  if (rows.length > 0) await db.from("template_exercises").insert(rows).throwOnError();
  if (old.length > 0)
    await db.from("template_exercises").delete().in("id", old.map((row) => row.id)).throwOnError();
}

/** As many sets as in the workout. */
const plannedSets = (sets: { is_warmup: boolean }[]) => Math.max(1, sets.filter((s) => !s.is_warmup).length);

/** Gives the template the workout's exercises. `skipped` are the template's exercises to keep anyway. */
export async function syncFromSession(templateId: string, sessionId: string, skipped: string[]): Promise<void> {
  const db = createClient();
  const settings = "exercise_id, order, superset_group, rest_seconds, progression_increment, is_maxed_out";
  const [{ data: planned }, { data: done }] = await Promise.all([
    db
      .from("template_exercises")
      .select(`${settings}, target_sets, target_reps, notes`)
      .eq("template_id", templateId)
      .order("order")
      .throwOnError(),
    db
      .from("session_exercises")
      .select(`${settings}, sets(is_warmup)`)
      .eq("session_id", sessionId)
      .order("order")
      .throwOnError(),
  ]);

  const rows = done.map(({ sets, ...se }) => {
    // What you planned for an exercise that stays is left alone
    const plan = planned.find((p) => p.exercise_id === se.exercise_id);
    return {
      ...(plan ?? { ...se, target_sets: plannedSets(sets), target_reps: "8-12", notes: null }),
      order: se.order,
      superset_group: se.superset_group,
    };
  });
  const kept = planned.filter(
    (plan) => skipped.includes(plan.exercise_id) && !done.some((se) => se.exercise_id === plan.exercise_id),
  );

  await replaceExercises(
    db,
    templateId,
    // A workout keeps the template's order numbers, so skipped exercises fall back into place
    [...rows, ...kept].toSorted((a, b) => a.order - b.order).map((row, order) => ({
      template_id: templateId,
      exercise_id: row.exercise_id,
      order,
      superset_group: row.superset_group,
      target_sets: row.target_sets,
      target_reps: row.target_reps,
      rest_seconds: row.rest_seconds,
      progression_increment: row.progression_increment,
      is_maxed_out: row.is_maxed_out,
      notes: row.notes,
    })),
  );
}

/** Makes a template of a workout. Rejects when that fails. */
export async function createFromSession(name: string, sessionId: string): Promise<void> {
  const { data } = await createClient()
    .from("session_exercises")
    .select("exercise_id, superset_group, rest_seconds, sets(is_warmup)")
    .eq("session_id", sessionId)
    .order("order")
    .throwOnError();
  const rest = new Map<string, number>();
  const exercises = data.map((se): TemplateExercise => {
    const id = uuid();
    rest.set(id, se.rest_seconds);
    return { id, exerciseId: se.exercise_id, name: "", supersetGroup: se.superset_group, sets: plannedSets(se.sets) };
  });
  await createTemplate({ name, shuffle: false, exercises }, (e) => ({ reps: "8-12", restSeconds: rest.get(e.id) ?? 120 }));
}
