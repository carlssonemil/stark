import { create } from "zustand";
import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import { detectAndSavePRs } from "@/lib/workout/detect-prs";
import { applyDoubleProgression, topSetForProgression, lastSetAtTopWeight, DEFAULT_PROGRESSION_REP_TARGET } from "@/lib/workout/progression";
import { groupExercises } from "@/lib/workout/superset";

function uuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Fallback for non-secure contexts (e.g. HTTP on mobile dev)
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

export type WorkoutSet = {
  localId: string;
  dbId: string | null;
  setNumber: number;
  weight: number;
  reps: number;
  rir: number | null;
  isWarmup: boolean;
  completed: boolean;
  durationSeconds: number | null;
  distance: number | null;
  incline: number | null;
};

export type WorkoutExercise = {
  sessionExerciseId: string;
  exerciseId: string;
  name: string;
  muscleGroup: string;
  equipment: string;
  trackingType: 'weight_reps' | 'duration' | 'cardio';
  order: number;
  supersetGroup: number | null;
  restSeconds: number;
  progressionIncrement: number;
  isMaxedOut: boolean;
  sets: WorkoutSet[];
  previousSets: Array<{ weight: number; reps: number; rir: number | null; durationSeconds: number | null; distance: number | null; incline: number | null }> | null;
};

type WorkoutState = {
  sessionId: string | null;
  exercises: WorkoutExercise[];
  status: "idle" | "active";
  startedAt: Date | null;
  templateId: string | null;
  initialTemplateExerciseIds: string[];
  progressionRepTarget: number;
};

type WorkoutActions = {
  initSession: (sessionId: string) => void;
  loadSession: (sessionId: string) => Promise<void>;
  startFromTemplate: (templateId: string, defaultRestSeconds?: number, progressionRepTarget?: number) => Promise<string | null>;
  addExercise: (exercise: {
    id: string;
    name: string;
    muscle_group: string;
    equipment: string;
  }, restSeconds?: number) => Promise<void>;
  removeExercise: (sessionExerciseId: string) => Promise<void>;
  swapExercise: (
    sessionExerciseId: string,
    newExercise: { id: string; name: string; muscle_group: string; equipment: string; tracking_type?: string },
    restSeconds?: number
  ) => Promise<void>;
  setExerciseRestSeconds: (sessionExerciseId: string, seconds: number) => Promise<void>;
  setExerciseProgressionIncrement: (sessionExerciseId: string, increment: number) => Promise<void>;
  setExerciseMaxedOut: (sessionExerciseId: string, isMaxedOut: boolean) => Promise<void>;
  reorderExercises: (activeId: string, overId: string) => Promise<void>;
  addSet: (sessionExerciseId: string) => Promise<void>;
  addWarmupSet: (sessionExerciseId: string) => Promise<void>;
  toggleWarmup: (sessionExerciseId: string, localId: string) => void;
  updateSet: (
    sessionExerciseId: string,
    localId: string,
    updates: Partial<Pick<WorkoutSet, "weight" | "reps" | "rir" | "isWarmup" | "durationSeconds" | "distance" | "incline">>
  ) => void;
  completeSet: (sessionExerciseId: string, localId: string) => Promise<string | null>;
  uncompleteSet: (sessionExerciseId: string, localId: string) => Promise<void>;
  deleteSet: (sessionExerciseId: string, localId: string) => Promise<void>;
  groupAsSuperset: (ids: string[]) => Promise<void>;
  ungroupSuperset: (sessionExerciseId: string) => Promise<void>;
  cancelWorkout: () => Promise<void>;
  endWorkout: () => Promise<string | null>;
  reset: () => void;
};

const initialState: WorkoutState = {
  sessionId: null,
  exercises: [],
  status: "idle",
  startedAt: null,
  templateId: null,
  initialTemplateExerciseIds: [],
  progressionRepTarget: DEFAULT_PROGRESSION_REP_TARGET,
};

async function fetchPreviousSets(
  db: ReturnType<typeof createClient>,
  exerciseId: string,
  userId: string
): Promise<Array<{ weight: number; reps: number; rir: number | null; durationSeconds: number | null; distance: number | null; incline: number | null }> | null> {
  // sets!inner requires a matching, completed, non-warmup set to exist, so a
  // session_exercise left empty (exercise added but never logged, or an
  // orphaned row from a removed exercise) is skipped in favor of the most
  // recent session that actually has data.
  const { data: ses } = await db
    .from("session_exercises")
    .select("id, workout_sessions!inner(user_id, status, started_at), sets!inner(id)")
    .eq("exercise_id", exerciseId)
    .eq("workout_sessions.user_id", userId)
    .eq("workout_sessions.status", "completed")
    .eq("sets.is_warmup", false)
    .not("sets.completed_at", "is", null)
    .order("started_at", { ascending: false })
    .limit(1);

  if (!ses?.length) return null;

  const { data: sets } = await db
    .from("sets")
    .select("weight, reps, rir, duration_seconds, distance, incline")
    .eq("session_exercise_id", (ses as any[])[0].id)
    .eq("is_warmup", false)
    .not("completed_at", "is", null)
    .order("set_number");

  return sets?.length
    ? (sets as any[]).map((s) => ({
        weight: s.weight,
        reps: s.reps,
        rir: s.rir,
        durationSeconds: s.duration_seconds ?? null,
        distance: s.distance ?? null,
        incline: s.incline ?? null,
      }))
    : null;
}

function roundToIncrement(value: number, increment: number): number {
  if (increment <= 0) return value;
  return Math.round(value / increment) * increment;
}

// Sorts warmup sets to the front and renumbers working sets 1, 2, 3…
function reorderAndRenumber(sets: WorkoutSet[]): WorkoutSet[] {
  const warmups = sets.filter((s) => s.isWarmup);
  const working = sets.filter((s) => !s.isWarmup);
  return [
    ...warmups,
    ...working.map((s, i) => ({ ...s, setNumber: i + 1 })),
  ];
}

const saveTimers = new Map<string, ReturnType<typeof setTimeout>>();

function scheduleSave(localId: string, delay: number, fn: () => void): void {
  const existing = saveTimers.get(localId);
  if (existing) clearTimeout(existing);
  saveTimers.set(localId, setTimeout(() => {
    saveTimers.delete(localId);
    fn();
  }, delay));
}

function cancelSave(localId: string): void {
  const t = saveTimers.get(localId);
  if (t) { clearTimeout(t); saveTimers.delete(localId); }
}

function fisherYates<T>(arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

function shuffleExercisesGrouped(exercises: any[]): any[] {
  // Group into atomic units: standalone exercises or superset blocks
  const supersetMap = new Map<number, any[]>();
  const standalone: any[] = [];
  for (const ex of exercises) {
    if (ex.superset_group !== null && ex.superset_group !== undefined) {
      if (!supersetMap.has(ex.superset_group)) supersetMap.set(ex.superset_group, []);
      supersetMap.get(ex.superset_group)!.push(ex);
    } else {
      standalone.push(ex);
    }
  }
  for (const g of supersetMap.values()) g.sort((a, b) => a.order - b.order);

  type Unit = { equipment: string; exercises: any[] };
  const units: Unit[] = [
    ...standalone.map((ex) => ({ equipment: (ex.exercises?.equipment ?? ex.equipment ?? 'other') as string, exercises: [ex] })),
    ...Array.from(supersetMap.values()).map((g) => ({ equipment: (g[0].exercises?.equipment ?? g[0].equipment ?? 'other') as string, exercises: g })),
  ];

  // Group units by equipment type
  const byEquipment = new Map<string, Unit[]>();
  for (const u of units) {
    if (!byEquipment.has(u.equipment)) byEquipment.set(u.equipment, []);
    byEquipment.get(u.equipment)!.push(u);
  }

  // Shuffle within each equipment group, then shuffle the groups
  for (const group of byEquipment.values()) fisherYates(group);
  const groups = Array.from(byEquipment.values());
  fisherYates(groups);

  return groups.flat().flatMap((u) => u.exercises);
}

export const useWorkoutStore = create<WorkoutState & WorkoutActions>()((set, get) => ({
  ...initialState,

  initSession: (sessionId) => {
    set({ sessionId, status: "active", startedAt: new Date() });
  },

  startFromTemplate: async (templateId, defaultRestSeconds = 60, progressionRepTarget = DEFAULT_PROGRESSION_REP_TARGET) => {
    const db = createClient();
    const user = await getCurrentUser();
    if (!user) return null;

    const { data: session, error } = await db
      .from("workout_sessions")
      .insert({ user_id: user.id, template_id: templateId, status: "active" })
      .select("id")
      .single();

    if (error || !session) return null;
    const sessionId = (session as any).id;

    const [{ data: templateMeta }, { data: templateExercisesRaw }] = await Promise.all([
      db.from("workout_templates").select("randomize_order").eq("id", templateId).single(),
      db
        .from("template_exercises")
        .select(
          "exercise_id, order, superset_group, target_sets, rest_seconds, progression_increment, is_maxed_out, exercises(id, name, muscle_group, equipment, tracking_type)"
        )
        .eq("template_id", templateId)
        .order("order"),
    ]);

    if (!templateExercisesRaw || templateExercisesRaw.length === 0) {
      set({ sessionId, status: "active", startedAt: new Date(), templateId, initialTemplateExerciseIds: [] });
      return sessionId;
    }

    let orderedExercises: any[] = templateExercisesRaw as any[];
    if ((templateMeta as any)?.randomize_order) {
      orderedExercises = shuffleExercisesGrouped(orderedExercises);
    }
    // Reassign order values 0, 1, 2, … after any shuffle
    orderedExercises = orderedExercises.map((te, i) => ({ ...te, order: i }));

    const templateExercises = orderedExercises;

    // Insert session_exercises
    const { data: sessionExercises } = await db
      .from("session_exercises")
      .insert(
        (templateExercises as any[]).map((te) => ({
          session_id: sessionId,
          exercise_id: te.exercise_id,
          order: te.order,
          superset_group: te.superset_group,
          rest_seconds: defaultRestSeconds,
          progression_increment: te.progression_increment ?? 2.5,
          is_maxed_out: te.is_maxed_out ?? false,
        }))
      )
      .select("id, exercise_id, order, superset_group, rest_seconds, progression_increment, is_maxed_out");

    if (!sessionExercises) return null;

    const seByOrder = new Map(
      (sessionExercises as any[]).map((se) => [se.order, se])
    );

    const exercises: WorkoutExercise[] = await Promise.all(
      (templateExercises as any[]).map(async (te) => {
        const se = seByOrder.get(te.order);
        const previousSets = await fetchPreviousSets(db, te.exercise_id, user.id);
        const targetSets: number = te.target_sets ?? 3;
        const trackingType = ((te.exercises as any)?.tracking_type ?? 'weight_reps') as 'weight_reps' | 'duration' | 'cardio';
        const increment: number = se?.progression_increment ?? 2.5;
        const isMaxedOut: boolean = se?.is_maxed_out ?? false;

        const topPrev = topSetForProgression(previousSets);
        const lastPrev = topPrev ? lastSetAtTopWeight(previousSets, topPrev.weight) : undefined;
        const setsBase = Array.from({ length: targetSets }, (_, i) => {
          const { weight, reps } = applyDoubleProgression(topPrev, lastPrev, trackingType, increment, progressionRepTarget, isMaxedOut);
          return {
            localId: uuid(),
            dbId: null as string | null,
            setNumber: i + 1,
            weight,
            reps,
            rir: null,
            isWarmup: false,
            completed: false,
            durationSeconds: previousSets?.[i]?.durationSeconds ?? null,
            distance: previousSets?.[i]?.distance ?? null,
            incline: previousSets?.[i]?.incline ?? null,
          };
        });

        const warmupBase = (trackingType === 'weight_reps' && (setsBase[0]?.weight ?? 0) > 0)
          ? [{
              localId: uuid(),
              dbId: null as string | null,
              setNumber: 0,
              weight: roundToIncrement(setsBase[0].weight * 0.45, increment),
              reps: setsBase[0].reps,
              rir: null,
              isWarmup: true,
              completed: false,
              durationSeconds: null,
              distance: null,
              incline: null,
            }]
          : [];

        const allSetsBase = [...warmupBase, ...setsBase];

        const { data: insertedSets } = await db
          .from("sets")
          .insert(allSetsBase.map((s) => ({
            session_exercise_id: se?.id ?? "",
            set_number: s.setNumber,
            weight: s.weight,
            reps: s.reps,
            rir: s.rir,
            is_warmup: s.isWarmup,
            duration_seconds: s.durationSeconds,
            distance: s.distance,
            incline: s.incline,
            completed_at: null,
          })))
          .select("id, set_number, is_warmup");

        const sets: WorkoutSet[] = allSetsBase.map((s) => ({
          ...s,
          dbId: (insertedSets as any[] | null)?.find(
            (r) => r.set_number === s.setNumber && r.is_warmup === s.isWarmup
          )?.id ?? null,
        }));

        return {
          sessionExerciseId: se?.id ?? "",
          exerciseId: te.exercise_id,
          name: (te.exercises as any)?.name ?? "",
          muscleGroup: (te.exercises as any)?.muscle_group ?? "",
          equipment: (te.exercises as any)?.equipment ?? "",
          trackingType,
          order: te.order,
          supersetGroup: te.superset_group,
          restSeconds: se?.rest_seconds ?? defaultRestSeconds,
          progressionIncrement: increment,
          isMaxedOut,
          sets,
          previousSets,
        };
      })
    );

    const initialTemplateExerciseIds = exercises.map((e) => e.exerciseId);

    set({
      sessionId,
      exercises,
      status: "active",
      startedAt: new Date(),
      templateId,
      initialTemplateExerciseIds,
      progressionRepTarget,
    });

    return sessionId;
  },

  loadSession: async (sessionId) => {
    const db = createClient();

    const { data: sessionData } = await db
      .from("workout_sessions")
      .select("started_at")
      .eq("id", sessionId)
      .single();

    const { data } = await db
      .from("session_exercises")
      .select(
        "id, exercise_id, order, superset_group, rest_seconds, progression_increment, is_maxed_out, exercises(id, name, muscle_group, equipment, tracking_type), sets(id, set_number, weight, reps, rir, is_warmup, duration_seconds, distance, incline, completed_at)"
      )
      .eq("session_id", sessionId)
      .order("order");

    if (!data) return;

    const exercises: WorkoutExercise[] = (data as any[]).map((se) => {
      const rawSets = (se.sets ?? []).slice().sort((a: { is_warmup: boolean; set_number: number }, b: { is_warmup: boolean; set_number: number }) => {
        if (a.is_warmup !== b.is_warmup) return a.is_warmup ? -1 : 1;
        return a.set_number - b.set_number;
      });

      return {
        sessionExerciseId: se.id,
        exerciseId: se.exercise_id,
        name: se.exercises?.name ?? "",
        muscleGroup: se.exercises?.muscle_group ?? "",
        equipment: se.exercises?.equipment ?? "",
        trackingType: (se.exercises?.tracking_type ?? 'weight_reps') as 'weight_reps' | 'duration' | 'cardio',
        order: se.order,
        supersetGroup: se.superset_group,
        restSeconds: se.rest_seconds ?? 120,
        progressionIncrement: se.progression_increment ?? 2.5,
        isMaxedOut: se.is_maxed_out ?? false,
        sets: rawSets.map((s: any) => ({
          localId: s.id,
          dbId: s.id,
          setNumber: s.set_number,
          weight: s.weight,
          reps: s.reps,
          rir: s.rir,
          isWarmup: s.is_warmup,
          completed: s.completed_at !== null,
          durationSeconds: s.duration_seconds ?? null,
          distance: s.distance ?? null,
          incline: s.incline ?? null,
        })),
        previousSets: null,
      };
    });

    set({
      sessionId,
      exercises,
      status: "active",
      startedAt: sessionData ? new Date(sessionData.started_at) : new Date(),
    });
  },

  addExercise: async (exercise, restSeconds = 120) => {
    const { sessionId, exercises } = get();
    if (!sessionId) return;

    const db = createClient();
    const order = exercises.length;

    const { data: se, error } = await db
      .from("session_exercises")
      .insert({ session_id: sessionId, exercise_id: exercise.id, order, rest_seconds: restSeconds })
      .select("id")
      .single();

    if (error || !se) return;

    const user = await getCurrentUser();

    let previousSets: WorkoutExercise["previousSets"] = null;
    if (user) {
      previousSets = await fetchPreviousSets(db, exercise.id, user.id);
    }

    const sessionExerciseId = (se as any).id;
    const addTrackingType = (exercise as any).tracking_type ?? 'weight_reps';
    const addIncrement = 2.5;
    const addIsMaxedOut = false;
    const addRepTarget = get().progressionRepTarget;
    const addTopPrev = topSetForProgression(previousSets);
    const addLastPrev = addTopPrev ? lastSetAtTopWeight(previousSets, addTopPrev.weight) : undefined;
    const setsBase = previousSets
      ? previousSets.map((prev, i) => {
          const { weight, reps } = applyDoubleProgression(addTopPrev, addLastPrev, addTrackingType, addIncrement, addRepTarget, addIsMaxedOut);
          return {
            localId: uuid(),
            dbId: null as string | null,
            setNumber: i + 1,
            weight,
            reps,
            rir: null,
            isWarmup: false,
            completed: false,
            durationSeconds: prev.durationSeconds,
            distance: prev.distance,
            incline: prev.incline,
          };
        })
      : [{
          localId: uuid(),
          dbId: null as string | null,
          setNumber: 1,
          weight: 0,
          reps: 0,
          rir: null,
          isWarmup: false,
          completed: false,
          durationSeconds: null,
          distance: null,
          incline: null,
        }];

    const addWarmupBase = (addTrackingType === 'weight_reps' && (setsBase[0]?.weight ?? 0) > 0)
      ? [{
          localId: uuid(),
          dbId: null as string | null,
          setNumber: 0,
          weight: roundToIncrement(setsBase[0].weight * 0.45, addIncrement),
          reps: setsBase[0].reps,
          rir: null,
          isWarmup: true,
          completed: false,
          durationSeconds: null,
          distance: null,
          incline: null,
        }]
      : [];

    const addAllSetsBase = [...addWarmupBase, ...setsBase];

    const { data: insertedSets } = await db
      .from("sets")
      .insert(addAllSetsBase.map((s) => ({
        session_exercise_id: sessionExerciseId,
        set_number: s.setNumber,
        weight: s.weight,
        reps: s.reps,
        rir: s.rir,
        is_warmup: s.isWarmup,
        duration_seconds: s.durationSeconds,
        distance: s.distance,
        incline: s.incline,
        completed_at: null,
      })))
      .select("id, set_number, is_warmup");

    const sets: WorkoutSet[] = addAllSetsBase.map((s) => ({
      ...s,
      dbId: (insertedSets as any[] | null)?.find(
        (r) => r.set_number === s.setNumber && r.is_warmup === s.isWarmup
      )?.id ?? null,
    }));

    set((state) => ({
      exercises: [
        ...state.exercises,
        {
          sessionExerciseId,
          exerciseId: exercise.id,
          name: exercise.name,
          muscleGroup: exercise.muscle_group,
          equipment: exercise.equipment,
          trackingType: (addTrackingType) as 'weight_reps' | 'duration' | 'cardio',
          order,
          supersetGroup: null,
          restSeconds,
          progressionIncrement: addIncrement,
          isMaxedOut: addIsMaxedOut,
          sets,
          previousSets,
        },
      ],
    }));
  },

  removeExercise: async (sessionExerciseId) => {
    const index = get().exercises.findIndex((e) => e.sessionExerciseId === sessionExerciseId);
    if (index === -1) return;
    const removed = get().exercises[index];
    set((state) => ({
      exercises: state.exercises.filter((e) => e.sessionExerciseId !== sessionExerciseId),
    }));
    const { sessionId } = get();
    const db = createClient();
    const { error } = await db.from("session_exercises").delete().eq("id", sessionExerciseId);
    if (error && get().sessionId === sessionId) {
      set((state) => ({ exercises: state.exercises.toSpliced(index, 0, removed) }));
    }
  },

  swapExercise: async (sessionExerciseId, newExercise, restSeconds = 120) => {
    const db = createClient();

    await Promise.all([
      db
        .from("session_exercises")
        .update({ exercise_id: newExercise.id, rest_seconds: restSeconds, is_maxed_out: false })
        .eq("id", sessionExerciseId),
      db.from("sets").delete().eq("session_exercise_id", sessionExerciseId),
    ]);

    const user = await getCurrentUser();

    let previousSets: WorkoutExercise["previousSets"] = null;
    if (user) {
      previousSets = await fetchPreviousSets(db, newExercise.id, user.id);
    }

    const swapTrackingType = ((newExercise as any).tracking_type ?? 'weight_reps') as 'weight_reps' | 'duration' | 'cardio';
    const swapIncrement = 2.5;
    const swapIsMaxedOut = false;
    const swapRepTarget = get().progressionRepTarget;
    const swapTopPrev = topSetForProgression(previousSets);
    const swapLastPrev = swapTopPrev ? lastSetAtTopWeight(previousSets, swapTopPrev.weight) : undefined;
    const swapSetsBase = previousSets
      ? previousSets.map((prev, i) => {
          const { weight, reps } = applyDoubleProgression(swapTopPrev, swapLastPrev, swapTrackingType, swapIncrement, swapRepTarget, swapIsMaxedOut);
          return {
            localId: uuid(),
            dbId: null as string | null,
            setNumber: i + 1,
            weight,
            reps,
            rir: null,
            isWarmup: false,
            completed: false,
            durationSeconds: prev.durationSeconds,
            distance: prev.distance,
            incline: prev.incline,
          };
        })
      : [{
          localId: uuid(),
          dbId: null as string | null,
          setNumber: 1,
          weight: 0,
          reps: 0,
          rir: null,
          isWarmup: false,
          completed: false,
          durationSeconds: null,
          distance: null,
          incline: null,
        }];

    const swapWarmupBase = (swapTrackingType === 'weight_reps' && (swapSetsBase[0]?.weight ?? 0) > 0)
      ? [{
          localId: uuid(),
          dbId: null as string | null,
          setNumber: 0,
          weight: roundToIncrement(swapSetsBase[0].weight * 0.45, swapIncrement),
          reps: swapSetsBase[0].reps,
          rir: null,
          isWarmup: true,
          completed: false,
          durationSeconds: null,
          distance: null,
          incline: null,
        }]
      : [];

    const swapAllSetsBase = [...swapWarmupBase, ...swapSetsBase];

    const { data: swapInsertedSets } = await db
      .from("sets")
      .insert(swapAllSetsBase.map((s) => ({
        session_exercise_id: sessionExerciseId,
        set_number: s.setNumber,
        weight: s.weight,
        reps: s.reps,
        rir: s.rir,
        is_warmup: s.isWarmup,
        duration_seconds: s.durationSeconds,
        distance: s.distance,
        incline: s.incline,
        completed_at: null,
      })))
      .select("id, set_number, is_warmup");

    const swapSets: WorkoutSet[] = swapAllSetsBase.map((s) => ({
      ...s,
      dbId: (swapInsertedSets as any[] | null)?.find(
        (r) => r.set_number === s.setNumber && r.is_warmup === s.isWarmup
      )?.id ?? null,
    }));

    set((state) => ({
      exercises: state.exercises.map((e) =>
        e.sessionExerciseId === sessionExerciseId
          ? {
              ...e,
              exerciseId: newExercise.id,
              name: newExercise.name,
              muscleGroup: newExercise.muscle_group,
              equipment: newExercise.equipment,
              trackingType: swapTrackingType,
              progressionIncrement: swapIncrement,
              isMaxedOut: swapIsMaxedOut,
              restSeconds,
              sets: swapSets,
              previousSets,
            }
          : e
      ),
    }));
  },

  setExerciseRestSeconds: async (sessionExerciseId, seconds) => {
    set((state) => ({
      exercises: state.exercises.map((e) =>
        e.sessionExerciseId === sessionExerciseId ? { ...e, restSeconds: seconds } : e
      ),
    }));
    const db = createClient();
    await db
      .from("session_exercises")
      .update({ rest_seconds: seconds })
      .eq("id", sessionExerciseId);
  },

  setExerciseProgressionIncrement: async (sessionExerciseId, increment) => {
    const { exercises, progressionRepTarget, templateId } = get();
    const exercise = exercises.find((e) => e.sessionExerciseId === sessionExerciseId);
    if (!exercise) return;

    // Recalculate weights for uncompleted working sets in weight-progression mode
    const setsToUpdate = exercise.sets
      .filter((s) => {
        if (s.isWarmup || s.completed) return false;
        const prev = exercise.previousSets?.[s.setNumber - 1];
        return prev != null && prev.reps >= progressionRepTarget;
      })
      .map((s) => {
        const prev = exercise.previousSets![s.setNumber - 1];
        return { ...s, weight: prev.weight + increment };
      });

    const updatedSetMap = new Map(setsToUpdate.map((s) => [s.localId, s]));

    set((state) => ({
      exercises: state.exercises.map((e) =>
        e.sessionExerciseId !== sessionExerciseId ? e : {
          ...e,
          progressionIncrement: increment,
          sets: e.sets.map((s) => updatedSetMap.get(s.localId) ?? s),
        }
      ),
    }));

    const db = createClient();
    await Promise.all([
      db
        .from("session_exercises")
        .update({ progression_increment: increment })
        .eq("id", sessionExerciseId),
      ...(templateId
        ? [db
            .from("template_exercises")
            .update({ progression_increment: increment })
            .eq("template_id", templateId)
            .eq("exercise_id", exercise.exerciseId)]
        : []),
      ...setsToUpdate
        .filter((s) => s.dbId)
        .map((s) =>
          db.from("sets").update({ weight: s.weight }).eq("id", s.dbId!)
        ),
    ]);
  },

  setExerciseMaxedOut: async (sessionExerciseId, isMaxedOut) => {
    const { exercises, progressionRepTarget, templateId } = get();
    const exercise = exercises.find((e) => e.sessionExerciseId === sessionExerciseId);
    if (!exercise) return;

    // Recalculate both weight and reps for uncompleted working sets — toggling
    // maxed-out can change which branch of the progression governs the outcome,
    // not just the increment amount.
    const setsToUpdate = exercise.sets
      .filter((s) => !s.isWarmup && !s.completed && exercise.previousSets?.[s.setNumber - 1] != null)
      .map((s) => {
        const prev = exercise.previousSets![s.setNumber - 1];
        const { weight, reps } = applyDoubleProgression(
          prev,
          prev,
          exercise.trackingType,
          exercise.progressionIncrement,
          progressionRepTarget,
          isMaxedOut
        );
        return { ...s, weight, reps };
      });

    const updatedSetMap = new Map(setsToUpdate.map((s) => [s.localId, s]));

    set((state) => ({
      exercises: state.exercises.map((e) =>
        e.sessionExerciseId !== sessionExerciseId ? e : {
          ...e,
          isMaxedOut,
          sets: e.sets.map((s) => updatedSetMap.get(s.localId) ?? s),
        }
      ),
    }));

    const db = createClient();
    await Promise.all([
      db
        .from("session_exercises")
        .update({ is_maxed_out: isMaxedOut })
        .eq("id", sessionExerciseId),
      ...(templateId
        ? [db
            .from("template_exercises")
            .update({ is_maxed_out: isMaxedOut })
            .eq("template_id", templateId)
            .eq("exercise_id", exercise.exerciseId)]
        : []),
      ...setsToUpdate
        .filter((s) => s.dbId)
        .map((s) =>
          db.from("sets").update({ weight: s.weight, reps: s.reps }).eq("id", s.dbId!)
        ),
    ]);
  },

  reorderExercises: async (activeId, overId) => {
    const { exercises } = get();
    const oldIndex = exercises.findIndex((e) => e.sessionExerciseId === activeId);
    const newIndex = exercises.findIndex((e) => e.sessionExerciseId === overId);
    if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return;

    const newExercises = [...exercises];
    const [moved] = newExercises.splice(oldIndex, 1);
    newExercises.splice(newIndex, 0, moved);
    const reordered = newExercises.map((e, i) => ({ ...e, order: i }));

    set({ exercises: reordered });

    const db = createClient();
    await Promise.all(
      reordered.map((e) =>
        db
          .from("session_exercises")
          .update({ order: e.order })
          .eq("id", e.sessionExerciseId)
      )
    );
  },

  addSet: async (sessionExerciseId) => {
    const exercise = get().exercises.find((e) => e.sessionExerciseId === sessionExerciseId);
    if (!exercise) return;
    const workingSets = exercise.sets.filter((s) => !s.isWarmup);
    const workingCount = workingSets.length;
    const prevSession = exercise.previousSets?.[workingCount] ?? null;
    const lastCurrentSet = workingSets[workingCount - 1] ?? null;
    const topCurrentSet = topSetForProgression(workingSets);
    const { weight, reps } =
      exercise.trackingType === "weight_reps" && topCurrentSet
        ? applyDoubleProgression(
            topCurrentSet,
            lastSetAtTopWeight(workingSets, topCurrentSet.weight),
            exercise.trackingType,
            exercise.progressionIncrement,
            get().progressionRepTarget,
            exercise.isMaxedOut
          )
        : {
            weight: lastCurrentSet?.weight ?? prevSession?.weight ?? 0,
            reps: lastCurrentSet?.reps ?? prevSession?.reps ?? 0,
          };
    const localId = uuid();
    const newSet: WorkoutSet = {
      localId,
      dbId: null,
      setNumber: workingCount + 1,
      weight,
      reps,
      rir: null,
      isWarmup: false,
      completed: false,
      durationSeconds: lastCurrentSet?.durationSeconds ?? prevSession?.durationSeconds ?? null,
      distance: lastCurrentSet?.distance ?? prevSession?.distance ?? null,
      incline: lastCurrentSet?.incline ?? prevSession?.incline ?? null,
    };

    set((state) => ({
      exercises: state.exercises.map((e) => {
        if (e.sessionExerciseId !== sessionExerciseId) return e;
        return { ...e, sets: reorderAndRenumber([...e.sets, newSet]) };
      }),
    }));

    const db = createClient();
    const { data } = await db
      .from("sets")
      .insert({
        session_exercise_id: sessionExerciseId,
        set_number: newSet.setNumber,
        weight: newSet.weight,
        reps: newSet.reps,
        rir: newSet.rir,
        is_warmup: newSet.isWarmup,
        duration_seconds: newSet.durationSeconds,
        distance: newSet.distance,
        incline: newSet.incline,
        completed_at: null,
      })
      .select("id")
      .single();

    if (data) {
      set((state) => ({
        exercises: state.exercises.map((e) => {
          if (e.sessionExerciseId !== sessionExerciseId) return e;
          return {
            ...e,
            sets: e.sets.map((s) =>
              s.localId === localId ? { ...s, dbId: (data as any).id } : s
            ),
          };
        }),
      }));
    }
  },

  addWarmupSet: async (sessionExerciseId) => {
    const localId = uuid();
    const newSet: WorkoutSet = {
      localId,
      dbId: null,
      setNumber: 0,
      weight: 0,
      reps: 0,
      rir: null,
      isWarmup: true,
      completed: false,
      durationSeconds: null,
      distance: null,
      incline: null,
    };

    set((state) => ({
      exercises: state.exercises.map((e) => {
        if (e.sessionExerciseId !== sessionExerciseId) return e;
        return { ...e, sets: reorderAndRenumber([...e.sets, newSet]) };
      }),
    }));

    const db = createClient();
    const { data } = await db
      .from("sets")
      .insert({
        session_exercise_id: sessionExerciseId,
        set_number: newSet.setNumber,
        weight: newSet.weight,
        reps: newSet.reps,
        rir: newSet.rir,
        is_warmup: newSet.isWarmup,
        duration_seconds: newSet.durationSeconds,
        distance: newSet.distance,
        incline: newSet.incline,
        completed_at: null,
      })
      .select("id")
      .single();

    if (data) {
      set((state) => ({
        exercises: state.exercises.map((e) => {
          if (e.sessionExerciseId !== sessionExerciseId) return e;
          return {
            ...e,
            sets: e.sets.map((s) =>
              s.localId === localId ? { ...s, dbId: (data as any).id } : s
            ),
          };
        }),
      }));
    }
  },

  toggleWarmup: (sessionExerciseId, localId) => {
    set((state) => ({
      exercises: state.exercises.map((e) => {
        if (e.sessionExerciseId !== sessionExerciseId) return e;
        const updated = e.sets.map((s) =>
          s.localId === localId ? { ...s, isWarmup: !s.isWarmup } : s
        );
        return { ...e, sets: reorderAndRenumber(updated) };
      }),
    }));
  },

  updateSet: (sessionExerciseId, localId, updates) => {
    const cascadedLocalIds: string[] = [];

    set((state) => ({
      exercises: state.exercises.map((e) => {
        if (e.sessionExerciseId !== sessionExerciseId) return e;

        const currentIndex = e.sets.findIndex((s) => s.localId === localId);
        const currentSet = e.sets[currentIndex];
        const cascadeFields: Partial<WorkoutSet> = {};
        if ("weight" in updates) cascadeFields.weight = updates.weight;
        if ("reps" in updates) cascadeFields.reps = updates.reps;
        const hasCascade = Object.keys(cascadeFields).length > 0 && !currentSet?.isWarmup;

        return {
          ...e,
          sets: e.sets.map((s, idx) => {
            if (s.localId === localId) return { ...s, ...updates };
            if (hasCascade && idx > currentIndex && !s.completed) {
              cascadedLocalIds.push(s.localId);
              return { ...s, ...cascadeFields };
            }
            return s;
          }),
        };
      }),
    }));

    const saveSet = async (targetLocalId: string) => {
      const { exercises } = get();
      const exercise = exercises.find((e) => e.sessionExerciseId === sessionExerciseId);
      const s = exercise?.sets.find((s) => s.localId === targetLocalId);
      if (!s || s.completed) return;

      const db = createClient();

      if (s.dbId) {
        await db
          .from("sets")
          .update({
            weight: s.weight,
            reps: s.reps,
            rir: s.rir,
            is_warmup: s.isWarmup,
            duration_seconds: s.durationSeconds ?? null,
            distance: s.distance ?? null,
            incline: s.incline ?? null,
          })
          .eq("id", s.dbId);
      } else {
        const { data, error } = await db
          .from("sets")
          .insert({
            session_exercise_id: sessionExerciseId,
            set_number: s.setNumber,
            weight: s.weight,
            reps: s.reps,
            rir: s.rir,
            is_warmup: s.isWarmup,
            duration_seconds: s.durationSeconds ?? null,
            distance: s.distance ?? null,
            incline: s.incline ?? null,
            completed_at: null,
          })
          .select("id")
          .single();

        if (!error && data) {
          set((state) => ({
            exercises: state.exercises.map((e) => {
              if (e.sessionExerciseId !== sessionExerciseId) return e;
              return {
                ...e,
                sets: e.sets.map((s) =>
                  s.localId === targetLocalId
                    ? { ...s, dbId: (data as { id: string }).id }
                    : s
                ),
              };
            }),
          }));
        }
      }
    };

    scheduleSave(localId, 300, () => saveSet(localId));

    for (const cascadedId of cascadedLocalIds) {
      scheduleSave(cascadedId, 300, () => saveSet(cascadedId));
    }
  },

  completeSet: async (sessionExerciseId, localId) => {
    const { exercises } = get();
    const exercise = exercises.find((e) => e.sessionExerciseId === sessionExerciseId);
    const s = exercise?.sets.find((s) => s.localId === localId);
    if (!s) return null;

    // Cancel any pending debounced save — this write is authoritative
    cancelSave(localId);

    // Optimistic update — mark completed immediately
    set((state) => ({
      exercises: state.exercises.map((e) => {
        if (e.sessionExerciseId !== sessionExerciseId) return e;
        return {
          ...e,
          sets: e.sets.map((s) =>
            s.localId === localId ? { ...s, completed: true } : s
          ),
        };
      }),
    }));

    const db = createClient();
    const now = new Date().toISOString();

    if (s.dbId) {
      // Row already exists (saved as incomplete) — UPDATE to mark completed
      const { error } = await db
        .from("sets")
        .update({
          completed_at: now,
          weight: s.weight,
          reps: s.reps,
          rir: s.rir,
          is_warmup: s.isWarmup,
          duration_seconds: s.durationSeconds ?? null,
          distance: s.distance ?? null,
          incline: s.incline ?? null,
        })
        .eq("id", s.dbId);

      if (error) {
        set((state) => ({
          exercises: state.exercises.map((e) => {
            if (e.sessionExerciseId !== sessionExerciseId) return e;
            return {
              ...e,
              sets: e.sets.map((s) =>
                s.localId === localId ? { ...s, completed: false } : s
              ),
            };
          }),
        }));
        return null;
      }

      return s.dbId;
    }

    // No existing DB row — INSERT as completed
    const { data, error } = await db
      .from("sets")
      .insert({
        session_exercise_id: sessionExerciseId,
        set_number: s.setNumber,
        weight: s.weight,
        reps: s.reps,
        rir: s.rir,
        is_warmup: s.isWarmup,
        duration_seconds: s.durationSeconds ?? null,
        distance: s.distance ?? null,
        incline: s.incline ?? null,
        completed_at: now,
      })
      .select("id")
      .single();

    if (error || !data) {
      set((state) => ({
        exercises: state.exercises.map((e) => {
          if (e.sessionExerciseId !== sessionExerciseId) return e;
          return {
            ...e,
            sets: e.sets.map((s) =>
              s.localId === localId ? { ...s, completed: false } : s
            ),
          };
        }),
      }));
      return null;
    }

    set((state) => ({
      exercises: state.exercises.map((e) => {
        if (e.sessionExerciseId !== sessionExerciseId) return e;
        return {
          ...e,
          sets: e.sets.map((s) =>
            s.localId === localId ? { ...s, dbId: (data as any).id } : s
          ),
        };
      }),
    }));

    return (data as any).id;
  },

  uncompleteSet: async (sessionExerciseId, localId) => {
    const { exercises } = get();
    const exercise = exercises.find((e) => e.sessionExerciseId === sessionExerciseId);
    const s = exercise?.sets.find((s) => s.localId === localId);
    if (!s?.dbId) return;

    // Optimistic update — keep dbId, the row stays in DB as incomplete
    set((state) => ({
      exercises: state.exercises.map((e) => {
        if (e.sessionExerciseId !== sessionExerciseId) return e;
        return {
          ...e,
          sets: e.sets.map((s) =>
            s.localId === localId ? { ...s, completed: false } : s
          ),
        };
      }),
    }));

    const db = createClient();
    const { error } = await db
      .from("sets")
      .update({ completed_at: null })
      .eq("id", s.dbId);

    if (error) {
      set((state) => ({
        exercises: state.exercises.map((e) => {
          if (e.sessionExerciseId !== sessionExerciseId) return e;
          return {
            ...e,
            sets: e.sets.map((s) =>
              s.localId === localId ? { ...s, completed: true } : s
            ),
          };
        }),
      }));
    }
  },

  deleteSet: async (sessionExerciseId, localId) => {
    cancelSave(localId);

    const { exercises } = get();
    const exercise = exercises.find((e) => e.sessionExerciseId === sessionExerciseId);
    const s = exercise?.sets.find((s) => s.localId === localId);

    // Optimistic update
    set((state) => ({
      exercises: state.exercises.map((e) => {
        if (e.sessionExerciseId !== sessionExerciseId) return e;
        const newSets = e.sets
          .filter((s) => s.localId !== localId)
          .map((s, i) => ({ ...s, setNumber: i + 1 }));
        return { ...e, sets: newSets };
      }),
    }));

    if (s?.dbId) {
      const db = createClient();
      await db.from("sets").delete().eq("id", s.dbId);
    }
  },

  groupAsSuperset: async (ids) => {
    const { exercises } = get();
    // Find the highest existing superset_group and use the next number
    const maxGroup = exercises.reduce(
      (max, e) => Math.max(max, e.supersetGroup ?? 0),
      0
    );
    const nextGroup = maxGroup + 1;

    const grouped = groupExercises(exercises, ids, nextGroup);
    set({ exercises: grouped });

    // Moving members together can shift every exercise's position
    const db = createClient();
    await Promise.all(
      grouped.map((e) =>
        db
          .from("session_exercises")
          .update({ order: e.order, superset_group: e.supersetGroup })
          .eq("id", e.sessionExerciseId)
      )
    );
  },

  ungroupSuperset: async (sessionExerciseId) => {
    const { exercises } = get();
    const exercise = exercises.find((e) => e.sessionExerciseId === sessionExerciseId);
    if (!exercise?.supersetGroup) return;

    const groupId = exercise.supersetGroup;
    const groupMembers = exercises.filter((e) => e.supersetGroup === groupId);

    // If only 2 members, ungroup both; otherwise just remove this one from the group
    const idsToUngroup =
      groupMembers.length <= 2
        ? groupMembers.map((e) => e.sessionExerciseId)
        : [sessionExerciseId];

    set((state) => ({
      exercises: state.exercises.map((e) =>
        idsToUngroup.includes(e.sessionExerciseId) ? { ...e, supersetGroup: null } : e
      ),
    }));

    const db = createClient();
    await Promise.all(
      idsToUngroup.map((id) =>
        db
          .from("session_exercises")
          .update({ superset_group: null })
          .eq("id", id)
      )
    );
  },

  cancelWorkout: async () => {
    const { sessionId } = get();
    set(initialState);
    if (!sessionId) return;
    const db = createClient();
    try {
      await db.from("workout_sessions").delete().eq("id", sessionId);
    } catch {
      // Network failure — session stays active in DB but HomeRefresher
      // will re-check next time the user returns to the home page.
    }
  },

  endWorkout: async () => {
    const { sessionId, exercises } = get();
    if (!sessionId) return null;

    const db = createClient();

    let totalVolume = 0;
    exercises.forEach((e) => {
      e.sets.forEach((s) => {
        if (!s.isWarmup && s.completed) {
          totalVolume += s.weight * s.reps;
        }
      });
    });

    await db
      .from("workout_sessions")
      .update({
        ended_at: new Date().toISOString(),
        total_volume: totalVolume,
        status: "completed",
      })
      .eq("id", sessionId)
      .throwOnError();

    // Drop any session_exercises with no completed sets — covers exercises
    // removed from the session whose delete never reached the database (e.g. the
    // user finished the workout before a dropped connection retried), as
    // well as exercises added but never actually logged. Only after the workout
    // has ended, so going back to it after a failure still shows everything.
    const keepIds = new Set(
      exercises
        .filter((e) => e.sets.some((s) => s.completed && !s.isWarmup))
        .map((e) => e.sessionExerciseId)
    );
    const { data: existing } = await db
      .from("session_exercises")
      .select("id")
      .eq("session_id", sessionId);
    const emptyIds = (existing ?? [])
      .map((row) => row.id as string)
      .filter((id) => !keepIds.has(id));
    if (emptyIds.length > 0) {
      await db.from("session_exercises").delete().in("id", emptyIds);
    }

    // The summary looks for records again, so a failure here loses nothing.
    try {
      const user = await getCurrentUser();
      if (user) await detectAndSavePRs(sessionId, user.id, db);
    } catch (e) {
      console.error("Couldn't save records", e);
    }

    const completedId = sessionId;
    get().reset();
    return completedId;
  },

  reset: () => set(initialState),
}));
