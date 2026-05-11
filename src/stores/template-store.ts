import { create } from "zustand";
import { createClient } from "@/lib/supabase/client";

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
    exercises: TemplateExerciseInput[]
  ) => Promise<Template | null>;
  updateTemplate: (
    id: string,
    name: string,
    exercises: TemplateExerciseInput[]
  ) => Promise<void>;
  deleteTemplate: (id: string) => Promise<void>;
  syncFromSession: (templateId: string, sessionId: string) => Promise<void>;
  createFromSession: (
    name: string,
    sessionId: string
  ) => Promise<Template | null>;
};

export const useTemplateStore = create<State & Actions>()((set, get) => ({
  templates: [],
  loaded: false,

  loadTemplates: async () => {
    const supabase = createClient();
    const { data } = await supabase
      .from("workout_templates")
      .select(
        `id, name,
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

  createTemplate: async (name, exercises) => {
    const supabase = createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return null;

    const { data: template, error } = await supabase
      .from("workout_templates")
      .insert({ user_id: user.id, name })
      .select("id, name")
      .single();

    if (error || !template) return null;
    const templateId = (template as any).id;

    if (exercises.length > 0) {
      await supabase.from("template_exercises").insert(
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
    }

    const newTemplate: Template = {
      id: templateId,
      name: (template as any).name,
      exercises: exercises.map((e, i) => ({ ...e, id: `local-${i}` })),
    };

    set((state) => ({ templates: [newTemplate, ...state.templates] }));
    return newTemplate;
  },

  updateTemplate: async (id, name, exercises) => {
    const supabase = createClient();
    await supabase.from("workout_templates").update({ name }).eq("id", id);
    await supabase.from("template_exercises").delete().eq("template_id", id);

    if (exercises.length > 0) {
      await supabase.from("template_exercises").insert(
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
    }

    await get().loadTemplates();
  },

  deleteTemplate: async (id) => {
    const supabase = createClient();
    await supabase.from("workout_templates").delete().eq("id", id);
    set((state) => ({ templates: state.templates.filter((t) => t.id !== id) }));
  },

  syncFromSession: async (templateId, sessionId) => {
    const supabase = createClient();
    const { data: ses } = await supabase
      .from("session_exercises")
      .select("exercise_id, order, superset_group")
      .eq("session_id", sessionId)
      .order("order");

    if (!ses) return;

    await supabase
      .from("template_exercises")
      .delete()
      .eq("template_id", templateId);

    if (ses.length > 0) {
      await supabase.from("template_exercises").insert(
        (ses as any[]).map((se) => ({
          template_id: templateId,
          exercise_id: se.exercise_id,
          order: se.order,
          superset_group: se.superset_group,
          target_sets: 3,
          target_reps: "8-12",
          rest_seconds: 120,
        }))
      );
    }

    await get().loadTemplates();
  },

  createFromSession: async (name, sessionId) => {
    const supabase = createClient();
    const { data: ses } = await supabase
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
      restSeconds: 120,
    }));

    return get().createTemplate(name, exercises);
  },
}));
