import { create } from "zustand";
import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";

export type TemplateExerciseInput = {
  exerciseId: string;
  name: string;
  muscleGroup: string;
  equipment: string;
  order: number;
  supersetGroup: number | null;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
};

export type TemplateExercise = TemplateExerciseInput & { id: string };

export type Template = {
  id: string;
  name: string;
  randomizeOrder: boolean;
  exercises: TemplateExercise[];
};

type State = {
  templates: Template[];
  loaded: boolean;
};

type Actions = {
  loadTemplates: () => Promise<void>;
  createTemplate: (
    name: string,
    exercises: TemplateExerciseInput[],
    randomizeOrder?: boolean
  ) => Promise<Template | null>;
  updateTemplate: (
    id: string,
    name: string,
    exercises: TemplateExerciseInput[],
    randomizeOrder?: boolean
  ) => Promise<void>;
  deleteTemplate: (id: string) => Promise<void>;
  syncFromSession: (templateId: string, sessionId: string) => Promise<void>;
  createFromSession: (
    name: string,
    sessionId: string
  ) => Promise<Template | null>;
};

// Adds the new rows before removing the old ones, so a dropped connection never
// leaves a template empty. Saving again cleans up any leftovers.
async function replaceExercises(
  db: ReturnType<typeof createClient>,
  templateId: string,
  rows: object[]
) {
  const { data: old } = await db
    .from("template_exercises")
    .select("id")
    .eq("template_id", templateId)
    .throwOnError();
  if (rows.length > 0) await db.from("template_exercises").insert(rows).throwOnError();
  if (old.length > 0) {
    await db.from("template_exercises").delete().in("id", old.map((row) => row.id)).throwOnError();
  }
}

export const useTemplateStore =create<State & Actions>()((set, get) => ({
  templates: [],
  loaded: false,

  loadTemplates: async () => {
    const db = createClient();
    const { data } = await db
      .from("workout_templates")
      .select(
        `id, name, randomize_order,
         template_exercises(
           id, exercise_id, order, superset_group, target_sets, target_reps, rest_seconds,
           exercises(id, name, muscle_group, equipment)
         )`
      )
      .order("created_at", { ascending: false });

    if (!data) return;

    const templates: Template[] = (data as any[]).map((t) => ({
      id: t.id,
      name: t.name,
      randomizeOrder: t.randomize_order ?? false,
      exercises: ((t.template_exercises ?? []) as any[])
        .sort((a: any, b: any) => a.order - b.order)
        .map((te: any) => ({
          id: te.id,
          exerciseId: te.exercise_id,
          name: te.exercises?.name ?? "",
          muscleGroup: te.exercises?.muscle_group ?? "",
          equipment: te.exercises?.equipment ?? "",
          order: te.order,
          supersetGroup: te.superset_group,
          targetSets: te.target_sets,
          targetReps: te.target_reps,
          restSeconds: te.rest_seconds,
        })),
    }));

    set({ templates, loaded: true });
  },

  createTemplate: async (name, exercises, randomizeOrder = false) => {
    const db = createClient();
    const user = await getCurrentUser();
    if (!user) return null;

    const { data: template, error } = await db
      .from("workout_templates")
      .insert({ user_id: user.id, name, randomize_order: randomizeOrder })
      .select("id, name, randomize_order")
      .single();

    if (error || !template) return null;
    const templateId = (template as any).id;

    if (exercises.length > 0) {
      const { error: exercisesError } = await db.from("template_exercises").insert(
        exercises.map((e) => ({
          template_id: templateId,
          exercise_id: e.exerciseId,
          order: e.order,
          superset_group: e.supersetGroup,
          target_sets: e.targetSets,
          target_reps: e.targetReps,
          rest_seconds: e.restSeconds,
        }))
      );
      if (exercisesError) {
        await db.from("workout_templates").delete().eq("id", templateId);
        return null;
      }
    }

    const newTemplate: Template = {
      id: templateId,
      name: (template as any).name,
      randomizeOrder: (template as any).randomize_order ?? false,
      exercises: exercises.map((e, i) => ({ ...e, id: `local-${i}` })),
    };

    set((state) => ({ templates: [newTemplate, ...state.templates] }));
    return newTemplate;
  },

  updateTemplate: async (id, name, exercises, randomizeOrder = false) => {
    const db = createClient();
    await db
      .from("workout_templates")
      .update({ name, randomize_order: randomizeOrder })
      .eq("id", id)
      .throwOnError();
    await replaceExercises(
      db,
      id,
      exercises.map((e) => ({
        template_id: id,
        exercise_id: e.exerciseId,
        order: e.order,
        superset_group: e.supersetGroup,
        target_sets: e.targetSets,
        target_reps: e.targetReps,
        rest_seconds: e.restSeconds,
      }))
    );

    await get().loadTemplates();
  },

  deleteTemplate: async (id) => {
    const db = createClient();
    await db.from("workout_templates").delete().eq("id", id).throwOnError();
    set((state) => ({ templates: state.templates.filter((t) => t.id !== id) }));
  },

  syncFromSession: async (templateId, sessionId) => {
    const db = createClient();
    const { data: ses } = await db
      .from("session_exercises")
      .select("exercise_id, order, superset_group")
      .eq("session_id", sessionId)
      .order("order")
      .throwOnError();

    await replaceExercises(
      db,
      templateId,
      (ses as any[]).map((se) => ({
        template_id: templateId,
        exercise_id: se.exercise_id,
        order: se.order,
        superset_group: se.superset_group,
        target_sets: 3,
        target_reps: "8-12",
        rest_seconds: 60,
      }))
    );

    await get().loadTemplates();
  },

  createFromSession: async (name, sessionId) => {
    const db = createClient();
    const { data: ses } = await db
      .from("session_exercises")
      .select(
        "exercise_id, order, superset_group, exercises(name, muscle_group, equipment)"
      )
      .eq("session_id", sessionId)
      .order("order");

    if (!ses) return null;

    const exercises: TemplateExerciseInput[] = (ses as any[]).map((se) => ({
      exerciseId: se.exercise_id,
      name: se.exercises?.name ?? "",
      muscleGroup: se.exercises?.muscle_group ?? "",
      equipment: se.exercises?.equipment ?? "",
      order: se.order,
      supersetGroup: se.superset_group,
      targetSets: 3,
      targetReps: "8-12",
      restSeconds: 60,
    }));

    return get().createTemplate(name, exercises);
  },
}));
