import { create } from "zustand";
import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import { detectAndSavePRs } from "@/lib/workout/detect-prs";
import { applyDoubleProgression, topSetForProgression, lastSetAtTopWeight, DEFAULT_PROGRESSION_REP_TARGET } from "@/lib/workout/progression";
import { groupExercises } from "@/lib/workout/superset";
import { createSetSaver } from "./set-saver";
import { useTimerStore } from "./timer-store";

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

export type TrackingType = "weight_reps" | "duration" | "cardio";

export type WorkoutSet = {
  localId: string;
  dbId: string | null;
  setNumber: number;
  weight: number;
  reps: number;
  rir: number | null;
  isWarmup: boolean;
  completed: boolean;
  /** When the set was finished. */
  completedAt?: string | null;
  durationSeconds: number | null;
  distance: number | null;
  incline: number | null;
};

export type PreviousSet = {
  weight: number;
  reps: number;
  rir: number | null;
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
  trackingType: TrackingType;
  order: number;
  supersetGroup: number | null;
  restSeconds: number;
  progressionIncrement: number;
  isMaxedOut: boolean;
  sets: WorkoutSet[];
  previousSets: PreviousSet[] | null;
};

/** An exercise as the database returns it. */
export type ExerciseRow = {
  id: string;
  name: string;
  muscle_group: string;
  equipment: string;
  tracking_type?: string;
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

type SetUpdates = Partial<
  Pick<WorkoutSet, "weight" | "reps" | "rir" | "isWarmup" | "durationSeconds" | "distance" | "incline">
>;

type WorkoutActions = {
  initSession: (sessionId: string) => void;
  /** Rejects when the workout can't be loaded, and then changes nothing. */
  loadSession: (sessionId: string, progressionRepTarget?: number) => Promise<void>;
  startFromTemplate: (templateId: string, defaultRestSeconds?: number, progressionRepTarget?: number) => Promise<string | null>;
  /** Adds all or none. Rejects when they can't be saved. */
  addExercises: (exercises: ExerciseRow[], restSeconds?: number) => Promise<void>;
  removeExercise: (sessionExerciseId: string) => Promise<void>;
  /** Rejects when it can't be saved, and then changes nothing. */
  swapExercise: (sessionExerciseId: string, newExercise: ExerciseRow, restSeconds?: number) => Promise<void>;
  setExerciseRestSeconds: (sessionExerciseId: string, seconds: number) => Promise<void>;
  setExerciseProgressionIncrement: (sessionExerciseId: string, increment: number) => Promise<void>;
  setExerciseMaxedOut: (sessionExerciseId: string, isMaxedOut: boolean) => Promise<void>;
  reorderExercises: (activeId: string, overId: string) => Promise<void>;
  addSet: (sessionExerciseId: string) => Promise<void>;
  addWarmupSet: (sessionExerciseId: string) => Promise<void>;
  toggleWarmup: (sessionExerciseId: string, localId: string) => void;
  updateSet: (sessionExerciseId: string, localId: string, updates: SetUpdates) => void;
  /** Resolves to the set's id, or null when it couldn't be saved and was reopened. */
  completeSet: (sessionExerciseId: string, localId: string) => Promise<string | null>;
  uncompleteSet: (sessionExerciseId: string, localId: string) => Promise<void>;
  /** Resolves to false when it failed and the set was put back. */
  deleteSet: (sessionExerciseId: string, localId: string) => Promise<boolean>;
  /** Waits for every change to a set to reach the database. */
  flushSaves: () => Promise<void>;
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

type Db = ReturnType<typeof createClient>;

async function fetchPreviousSets(db: Db, exerciseId: string, userId: string): Promise<PreviousSet[] | null> {
  // sets!inner requires a matching, completed, non-warmup set to exist, so a
  // session_exercise left empty (exercise added but never logged, or an
  // orphaned row from a removed exercise) is skipped in favor of the most
  // recent session that actually has data. Sorted by the workout's date, since
  // imported rows were all created on the day of the import.
  const { data: ses } = await db
    .from("session_exercises")
    .select("id, workout_sessions!inner(user_id, status, started_at), sets!inner(id)")
    .eq("exercise_id", exerciseId)
    .eq("workout_sessions.user_id", userId)
    .eq("workout_sessions.status", "completed")
    .eq("sets.is_warmup", false)
    .not("sets.completed_at", "is", null)
    .order("workout_sessions(started_at)", { ascending: false })
    .limit(1);

  if (!ses?.length) return null;

  const { data: sets } = await db
    .from("sets")
    .select("weight, reps, rir, duration_seconds, distance, incline")
    .eq("session_exercise_id", ses[0].id)
    .eq("is_warmup", false)
    .not("completed_at", "is", null)
    .order("set_number");

  return sets?.length
    ? sets.map((s) => ({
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

const newSet = (values: Partial<WorkoutSet>): WorkoutSet => ({
  localId: uuid(),
  dbId: null,
  setNumber: 1,
  weight: 0,
  reps: 0,
  rir: null,
  isWarmup: false,
  completed: false,
  completedAt: null,
  durationSeconds: null,
  distance: null,
  incline: null,
  ...values,
});

const warmupFor = (working: WorkoutSet | undefined, increment: number) =>
  newSet({
    setNumber: 0,
    isWarmup: true,
    weight: roundToIncrement((working?.weight ?? 0) * 0.45, increment),
    reps: working?.reps ?? 0,
  });

/** The rest belongs to an exercise, so it goes away with it. */
function endRestOf(sessionExerciseId: string) {
  const timer = useTimerStore.getState();
  if (timer.sessionExerciseId === sessionExerciseId) timer.skip();
}

/** The sets to do today, filled in from last time. */
function planSets(options: {
  previousSets: PreviousSet[] | null;
  count: number;
  trackingType: TrackingType;
  increment: number;
  repTarget: number;
  isMaxedOut: boolean;
}): WorkoutSet[] {
  const { previousSets, count, trackingType, increment, repTarget, isMaxedOut } = options;
  const top = topSetForProgression(previousSets);
  const last = top ? lastSetAtTopWeight(previousSets, top.weight) : undefined;
  const { weight, reps } = applyDoubleProgression(top, last, trackingType, increment, repTarget, isMaxedOut);
  const working = Array.from({ length: count }, (_, i) =>
    newSet({
      setNumber: i + 1,
      weight,
      reps,
      durationSeconds: previousSets?.[i]?.durationSeconds ?? null,
      distance: previousSets?.[i]?.distance ?? null,
      incline: previousSets?.[i]?.incline ?? null,
    })
  );
  return trackingType === "weight_reps" && weight > 0 ? [warmupFor(working[0], increment), ...working] : working;
}

/** Saves planned sets in one go. A set that fails is saved the next time it changes. */
async function insertSets(db: Db, sessionExerciseId: string, sets: WorkoutSet[]): Promise<WorkoutSet[]> {
  const { data } = await db
    .from("sets")
    .insert(sets.map((s) => ({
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
  return sets.map((s) => ({
    ...s,
    dbId: data?.find((r) => r.set_number === s.setNumber && r.is_warmup === s.isWarmup)?.id ?? null,
  }));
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

type TemplateExerciseRow = {
  exercise_id: string;
  order: number;
  superset_group: number | null;
  target_sets: number | null;
  progression_increment: number | null;
  is_maxed_out: boolean | null;
  exercises: { name: string; muscle_group: string; equipment: string; tracking_type: TrackingType } | null;
};

function fisherYates<T>(arr: T[]): void {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

function shuffleExercisesGrouped(exercises: TemplateExerciseRow[]): TemplateExerciseRow[] {
  // Group into atomic units: standalone exercises or superset blocks
  const supersetMap = new Map<number, TemplateExerciseRow[]>();
  const units: { equipment: string; exercises: TemplateExerciseRow[] }[] = [];
  for (const ex of exercises) {
    if (ex.superset_group === null) {
      units.push({ equipment: ex.exercises?.equipment ?? "other", exercises: [ex] });
      continue;
    }
    const members = supersetMap.get(ex.superset_group);
    if (members) {
      members.push(ex);
    } else {
      const group = [ex];
      supersetMap.set(ex.superset_group, group);
      units.push({ equipment: ex.exercises?.equipment ?? "other", exercises: group });
    }
  }

  // Group units by equipment type
  const byEquipment = new Map<string, typeof units>();
  for (const u of units) byEquipment.set(u.equipment, [...(byEquipment.get(u.equipment) ?? []), u]);

  // Shuffle within each equipment group, then shuffle the groups
  for (const group of byEquipment.values()) fisherYates(group);
  const groups = Array.from(byEquipment.values());
  fisherYates(groups);

  return groups.flat().flatMap((u) => u.exercises);
}

export const useWorkoutStore = create<WorkoutState & WorkoutActions>()((set, get) => {
  const findExercise = (sessionExerciseId: string) =>
    get().exercises.find((e) => e.sessionExerciseId === sessionExerciseId);

  const patchExercise = (sessionExerciseId: string, change: (e: WorkoutExercise) => Partial<WorkoutExercise>) =>
    set((state) => ({
      exercises: state.exercises.map((e) =>
        e.sessionExerciseId === sessionExerciseId ? { ...e, ...change(e) } : e
      ),
    }));

  const saver = createSetSaver({
    find: (localId) => {
      for (const e of get().exercises) {
        const found = e.sets.find((s) => s.localId === localId);
        if (found) return { sessionExerciseId: e.sessionExerciseId, set: found };
      }
    },
    patch: (localId, changes) =>
      set((state) => ({
        exercises: state.exercises.map((e) =>
          e.sets.some((s) => s.localId === localId)
            ? { ...e, sets: e.sets.map((s) => (s.localId === localId ? { ...s, ...changes } : s)) }
            : e
        ),
      })),
  });

  const patchSet = (sessionExerciseId: string, localId: string, changes: Partial<WorkoutSet>) =>
    patchExercise(sessionExerciseId, (e) => ({
      sets: e.sets.map((s) => (s.localId === localId ? { ...s, ...changes } : s)),
    }));

  const replaceSets = (sessionExerciseId: string, changed: WorkoutSet[]) => {
    const byId = new Map(changed.map((s) => [s.localId, s]));
    patchExercise(sessionExerciseId, (e) => ({ sets: e.sets.map((s) => byId.get(s.localId) ?? s) }));
  };

  /** After a reload, looks up last time's sets again. The workout works without them. */
  async function loadPreviousSets(sessionId: string) {
    const user = await getCurrentUser();
    if (!user) return;
    const db = createClient();
    await Promise.all(
      get().exercises.map(async ({ sessionExerciseId, exerciseId }) => {
        const previousSets = await fetchPreviousSets(db, exerciseId, user.id);
        if (previousSets && get().sessionId === sessionId && findExercise(sessionExerciseId)?.exerciseId === exerciseId) {
          patchExercise(sessionExerciseId, () => ({ previousSets }));
        }
      })
    );
  }

  return {
    ...initialState,

    initSession: (sessionId) => {
      set({ sessionId, status: "active", startedAt: new Date() });
    },

    startFromTemplate: async (templateId, defaultRestSeconds = 120, progressionRepTarget = DEFAULT_PROGRESSION_REP_TARGET) => {
      const db = createClient();
      const user = await getCurrentUser();
      if (!user) return null;

      const { data: session, error } = await db
        .from("workout_sessions")
        .insert({ user_id: user.id, template_id: templateId, status: "active" })
        .select("id")
        .single();

      if (error || !session) return null;
      const sessionId: string = session.id;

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
        set({ sessionId, exercises: [], status: "active", startedAt: new Date(), templateId, initialTemplateExerciseIds: [], progressionRepTarget });
        return sessionId;
      }

      let templateExercises = templateExercisesRaw as unknown as TemplateExerciseRow[];
      if (templateMeta?.randomize_order) templateExercises = shuffleExercisesGrouped(templateExercises);
      // Reassign order values 0, 1, 2, … after any shuffle
      templateExercises = templateExercises.map((te, i) => ({ ...te, order: i }));

      const { data: sessionExercises } = await db
        .from("session_exercises")
        .insert(
          templateExercises.map((te) => ({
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

      const seByOrder = new Map(sessionExercises.map((se) => [se.order, se]));

      const exercises: WorkoutExercise[] = await Promise.all(
        templateExercises.map(async (te) => {
          const se = seByOrder.get(te.order);
          const sessionExerciseId: string = se?.id ?? "";
          const previousSets = await fetchPreviousSets(db, te.exercise_id, user.id);
          const trackingType = te.exercises?.tracking_type ?? "weight_reps";
          const increment: number = se?.progression_increment ?? 2.5;
          const isMaxedOut: boolean = se?.is_maxed_out ?? false;
          const planned = planSets({
            previousSets, count: te.target_sets ?? 3, trackingType, increment, repTarget: progressionRepTarget, isMaxedOut,
          });

          return {
            sessionExerciseId,
            exerciseId: te.exercise_id,
            name: te.exercises?.name ?? "",
            muscleGroup: te.exercises?.muscle_group ?? "",
            equipment: te.exercises?.equipment ?? "",
            trackingType,
            order: te.order,
            supersetGroup: te.superset_group,
            restSeconds: se?.rest_seconds ?? defaultRestSeconds,
            progressionIncrement: increment,
            isMaxedOut,
            sets: await insertSets(db, sessionExerciseId, planned),
            previousSets,
          };
        })
      );

      set({
        sessionId,
        exercises,
        status: "active",
        startedAt: new Date(),
        templateId,
        initialTemplateExerciseIds: exercises.map((e) => e.exerciseId),
        progressionRepTarget,
      });

      return sessionId;
    },

    loadSession: async (sessionId, progressionRepTarget = DEFAULT_PROGRESSION_REP_TARGET) => {
      const db = createClient();

      const [{ data: session }, { data }] = await Promise.all([
        db
          .from("workout_sessions")
          .select("started_at, template_id")
          .eq("id", sessionId)
          .single()
          .throwOnError(),
        db
          .from("session_exercises")
          .select(
            "id, exercise_id, order, superset_group, rest_seconds, progression_increment, is_maxed_out, exercises(id, name, muscle_group, equipment, tracking_type), sets(id, set_number, weight, reps, rir, is_warmup, duration_seconds, distance, incline, completed_at)"
          )
          .eq("session_id", sessionId)
          .order("order")
          .throwOnError(),
      ]);

      let initialTemplateExerciseIds: string[] = [];
      if (session.template_id) {
        const { data: rows } = await db
          .from("template_exercises")
          .select("exercise_id")
          .eq("template_id", session.template_id)
          .order("order")
          .throwOnError();
        initialTemplateExerciseIds = rows.map((r) => r.exercise_id);
      }

      const exercises: WorkoutExercise[] = data.map((se) => {
        const exercise = se.exercises as unknown as ExerciseRow | null;
        return {
          sessionExerciseId: se.id,
          exerciseId: se.exercise_id,
          name: exercise?.name ?? "",
          muscleGroup: exercise?.muscle_group ?? "",
          equipment: exercise?.equipment ?? "",
          trackingType: (exercise?.tracking_type ?? "weight_reps") as TrackingType,
          order: se.order,
          supersetGroup: se.superset_group,
          restSeconds: se.rest_seconds ?? 120,
          progressionIncrement: se.progression_increment ?? 2.5,
          isMaxedOut: se.is_maxed_out ?? false,
          sets: se.sets
            .toSorted((a, b) =>
              a.is_warmup !== b.is_warmup ? (a.is_warmup ? -1 : 1) : a.set_number - b.set_number
            )
            .map((s) => ({
              localId: s.id,
              dbId: s.id,
              setNumber: s.set_number,
              weight: s.weight,
              reps: s.reps,
              rir: s.rir,
              isWarmup: s.is_warmup,
              completed: s.completed_at !== null,
              completedAt: s.completed_at,
              durationSeconds: s.duration_seconds ?? null,
              distance: s.distance ?? null,
              incline: s.incline ?? null,
            })),
          previousSets: null,
        };
      });

      saver.clear();
      set({
        sessionId,
        exercises,
        status: "active",
        startedAt: new Date(session.started_at),
        templateId: session.template_id,
        initialTemplateExerciseIds,
        progressionRepTarget,
      });

      void loadPreviousSets(sessionId).catch(() => {});
    },

    addExercises: async (added, restSeconds = 120) => {
      const { sessionId, exercises } = get();
      if (!sessionId) return;

      const db = createClient();
      const firstOrder = Math.max(-1, ...exercises.map((e) => e.order)) + 1;

      // All in one request, so trying again after a failure never adds one twice
      const { data: rows } = await db
        .from("session_exercises")
        .insert(
          added.map((exercise, i) => ({
            session_id: sessionId,
            exercise_id: exercise.id,
            order: firstOrder + i,
            rest_seconds: restSeconds,
          }))
        )
        .select("id, order")
        .throwOnError();
      const idByOrder = new Map(rows.map((row) => [row.order, row.id as string]));

      const user = await getCurrentUser();
      const complete = await Promise.all(
        added.map(async (exercise, i): Promise<WorkoutExercise> => {
          const order = firstOrder + i;
          const sessionExerciseId = idByOrder.get(order)!;
          const previousSets = user ? await fetchPreviousSets(db, exercise.id, user.id) : null;
          const trackingType = (exercise.tracking_type ?? "weight_reps") as TrackingType;
          const increment = 2.5;
          const planned = planSets({
            previousSets,
            count: previousSets?.length ?? 1,
            trackingType,
            increment,
            repTarget: get().progressionRepTarget,
            isMaxedOut: false,
          });
          return {
            sessionExerciseId,
            exerciseId: exercise.id,
            name: exercise.name,
            muscleGroup: exercise.muscle_group,
            equipment: exercise.equipment,
            trackingType,
            order,
            supersetGroup: null,
            restSeconds,
            progressionIncrement: increment,
            isMaxedOut: false,
            sets: await insertSets(db, sessionExerciseId, planned),
            previousSets,
          };
        })
      );

      if (get().sessionId === sessionId) {
        set((state) => ({ exercises: [...state.exercises, ...complete] }));
      }
    },

    removeExercise: async (sessionExerciseId) => {
      const index = get().exercises.findIndex((e) => e.sessionExerciseId === sessionExerciseId);
      if (index === -1) return;
      const removed = get().exercises[index];
      set((state) => ({
        exercises: state.exercises.filter((e) => e.sessionExerciseId !== sessionExerciseId),
      }));
      endRestOf(sessionExerciseId);
      const { sessionId } = get();
      const db = createClient();
      const { error } = await db.from("session_exercises").delete().eq("id", sessionExerciseId);
      if (error && get().sessionId === sessionId) {
        set((state) => ({ exercises: state.exercises.toSpliced(index, 0, removed) }));
      }
    },

    swapExercise: async (sessionExerciseId, newExercise, restSeconds = 120) => {
      const old = findExercise(sessionExerciseId);
      if (!old) return;
      const db = createClient();
      // A set still being saved would otherwise end up under the new exercise.
      await saver.flush();

      const change = (values: Record<string, unknown>) =>
        db.from("session_exercises").update(values).eq("id", sessionExerciseId);
      await change({ exercise_id: newExercise.id, rest_seconds: restSeconds, is_maxed_out: false }).throwOnError();
      const { error } = await db.from("sets").delete().eq("session_exercise_id", sessionExerciseId);
      if (error) {
        await change({ exercise_id: old.exerciseId, rest_seconds: old.restSeconds, is_maxed_out: old.isMaxedOut });
        throw error;
      }
      endRestOf(sessionExerciseId);

      const user = await getCurrentUser();
      const previousSets = user ? await fetchPreviousSets(db, newExercise.id, user.id) : null;
      const trackingType = (newExercise.tracking_type ?? "weight_reps") as TrackingType;
      const increment = 2.5;
      const sets = await insertSets(db, sessionExerciseId, planSets({
        previousSets,
        count: previousSets?.length ?? 1,
        trackingType,
        increment,
        repTarget: get().progressionRepTarget,
        isMaxedOut: false,
      }));

      patchExercise(sessionExerciseId, () => ({
        exerciseId: newExercise.id,
        name: newExercise.name,
        muscleGroup: newExercise.muscle_group,
        equipment: newExercise.equipment,
        trackingType,
        progressionIncrement: increment,
        isMaxedOut: false,
        restSeconds,
        sets,
        previousSets,
      }));
    },

    setExerciseRestSeconds: async (sessionExerciseId, seconds) => {
      patchExercise(sessionExerciseId, () => ({ restSeconds: seconds }));
      const db = createClient();
      await db
        .from("session_exercises")
        .update({ rest_seconds: seconds })
        .eq("id", sessionExerciseId);
    },

    setExerciseProgressionIncrement: async (sessionExerciseId, increment) => {
      const { progressionRepTarget, templateId } = get();
      const exercise = findExercise(sessionExerciseId);
      if (!exercise) return;

      // Recalculate weights for uncompleted working sets in weight-progression mode
      const changed = exercise.sets.flatMap((s) => {
        const prev = exercise.previousSets?.[s.setNumber - 1];
        if (s.isWarmup || s.completed || !prev || prev.reps < progressionRepTarget) return [];
        return [{ ...s, weight: prev.weight + increment }];
      });

      patchExercise(sessionExerciseId, () => ({ progressionIncrement: increment }));
      replaceSets(sessionExerciseId, changed);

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
        ...changed.map((s) => saver.save(s.localId)),
      ]);
    },

    setExerciseMaxedOut: async (sessionExerciseId, isMaxedOut) => {
      const { progressionRepTarget, templateId } = get();
      const exercise = findExercise(sessionExerciseId);
      if (!exercise) return;

      // Recalculate both weight and reps for uncompleted working sets — toggling
      // maxed-out can change which branch of the progression governs the outcome,
      // not just the increment amount.
      const changed = exercise.sets.flatMap((s) => {
        const prev = exercise.previousSets?.[s.setNumber - 1];
        if (s.isWarmup || s.completed || !prev) return [];
        const { weight, reps } = applyDoubleProgression(
          prev,
          prev,
          exercise.trackingType,
          exercise.progressionIncrement,
          progressionRepTarget,
          isMaxedOut
        );
        return [{ ...s, weight, reps }];
      });

      patchExercise(sessionExerciseId, () => ({ isMaxedOut }));
      replaceSets(sessionExerciseId, changed);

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
        ...changed.map((s) => saver.save(s.localId)),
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
      const exercise = findExercise(sessionExerciseId);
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
      const added = newSet({
        setNumber: workingCount + 1,
        weight,
        reps,
        durationSeconds: lastCurrentSet?.durationSeconds ?? prevSession?.durationSeconds ?? null,
        distance: lastCurrentSet?.distance ?? prevSession?.distance ?? null,
        incline: lastCurrentSet?.incline ?? prevSession?.incline ?? null,
      });

      patchExercise(sessionExerciseId, (e) => ({ sets: reorderAndRenumber([...e.sets, added]) }));
      await saver.save(added.localId);
    },

    addWarmupSet: async (sessionExerciseId) => {
      const exercise = findExercise(sessionExerciseId);
      if (!exercise) return;
      const added = warmupFor(exercise.sets.find((s) => !s.isWarmup), exercise.progressionIncrement);
      patchExercise(sessionExerciseId, (e) => ({ sets: reorderAndRenumber([...e.sets, added]) }));
      await saver.save(added.localId);
    },

    toggleWarmup: (sessionExerciseId, localId) => {
      patchExercise(sessionExerciseId, (e) => ({
        sets: reorderAndRenumber(
          e.sets.map((s) => (s.localId === localId ? { ...s, isWarmup: !s.isWarmup } : s))
        ),
      }));
    },

    updateSet: (sessionExerciseId, localId, updates) => {
      const exercise = findExercise(sessionExerciseId);
      const index = exercise?.sets.findIndex((s) => s.localId === localId) ?? -1;
      if (!exercise || index === -1) return;

      // A new weight or rep count carries over to later sets that aren't done.
      const carried: Partial<WorkoutSet> = {};
      if (updates.weight !== undefined) carried.weight = updates.weight;
      if (updates.reps !== undefined) carried.reps = updates.reps;
      const carries = Object.keys(carried).length > 0 && !exercise.sets[index].isWarmup;
      const later = carries ? exercise.sets.slice(index + 1).filter((s) => !s.completed) : [];

      replaceSets(sessionExerciseId, [
        { ...exercise.sets[index], ...updates },
        ...later.map((s) => ({ ...s, ...carried })),
      ]);

      for (const s of [exercise.sets[index], ...later]) saver.saveSoon(s.localId);
    },

    completeSet: async (sessionExerciseId, localId) => {
      const found = findExercise(sessionExerciseId)?.sets.find((s) => s.localId === localId);
      if (!found) return null;
      saver.rememberFinished(found);

      // Optimistic: the saver reopens the set if this fails
      patchSet(sessionExerciseId, localId, { completed: true, completedAt: new Date().toISOString() });
      if (!(await saver.save(localId))) return null;

      return findExercise(sessionExerciseId)?.sets.find((s) => s.localId === localId)?.dbId ?? null;
    },

    uncompleteSet: async (sessionExerciseId, localId) => {
      const found = findExercise(sessionExerciseId)?.sets.find((s) => s.localId === localId);
      if (!found) return;
      saver.rememberFinished(found);
      patchSet(sessionExerciseId, localId, { completed: false, completedAt: null });
      await saver.save(localId);
    },

    deleteSet: async (sessionExerciseId, localId) => {
      const { sessionId } = get();
      const before = findExercise(sessionExerciseId)?.sets ?? [];
      const index = before.findIndex((s) => s.localId === localId);
      if (index === -1) return true;

      patchExercise(sessionExerciseId, (e) => ({
        sets: reorderAndRenumber(e.sets.filter((s) => s.localId !== localId)),
      }));

      if (!(await saver.remove(before[index]))) {
        if (get().sessionId === sessionId) {
          patchExercise(sessionExerciseId, (e) => ({
            sets: reorderAndRenumber(e.sets.toSpliced(index, 0, before[index])),
          }));
        }
        return false;
      }

      // Later sets moved up a number. Saved too, so the order survives a reload.
      const numbers = new Map(before.map((s) => [s.localId, s.setNumber]));
      for (const s of findExercise(sessionExerciseId)?.sets ?? []) {
        if (numbers.get(s.localId) !== s.setNumber) saver.saveSoon(s.localId);
      }
      return true;
    },

    flushSaves: () => saver.flush(),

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
      const exercise = findExercise(sessionExerciseId);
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
      get().reset();
      useTimerStore.getState().reset();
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
      const { sessionId } = get();
      if (!sessionId) return null;

      await saver.flush();

      const db = createClient();
      const { exercises } = get();
      const totalVolume = exercises
        .flatMap((e) => e.sets)
        .filter((s) => !s.isWarmup && s.completed)
        .reduce((sum, s) => sum + s.weight * s.reps, 0);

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

      get().reset();
      useTimerStore.getState().reset();
      return sessionId;
    },

    reset: () => {
      saver.clear();
      set(initialState);
    },
  };
});
