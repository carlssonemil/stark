import type { NeonPostgrestClient } from "@neon/postgrest-js";

import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import { fetchAll } from "@/lib/db/fetch-all";
import { uuid } from "@/lib/utils";
import { findBests, type RecordType } from "@/lib/workout/detect-prs";

type FitbodSet = {
  weight: number;
  reps: number;
  isWarmup: boolean;
  /** In seconds. */
  duration: number;
  /** In metres. */
  distance: number;
  /** In percent. */
  incline: number;
};

type FitbodWorkout = {
  dateKey: string;
  startedAt: string;
  totalDurationSeconds: number;
  exercises: { name: string; sets: FitbodSet[] }[];
  totalVolume: number;
};

export type FitbodFile = { workouts: FitbodWorkout[]; uniqueExerciseNames: string[]; totalSets: number };
export type NewWorkout = FitbodWorkout & {
  /** Its id in the database. */
  id: string;
  /** What an earlier import saved of it before the app was closed. */
  replaces: string | null;
};
type SavedWorkout = { id: string; started_at: string; session_exercises: { sets: { id: string }[] }[] };
export type KnownExercise = { id: string; name: string };
export type TrackingType = "weight_reps" | "duration" | "cardio";

function parseRow(line: string): string[] {
  const fields: string[] = [];
  let field = "";
  let inQuotes = false;
  for (const ch of line) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (ch === "," && !inQuotes) {
      fields.push(field.trim());
      field = "";
    } else field += ch;
  }
  fields.push(field.trim());
  return fields;
}

const HAMMERSTRENGTH = "hammerstrength ";
const cleanName = (name: string) =>
  name.toLowerCase().startsWith(HAMMERSTRENGTH) ? `Machine ${name.slice(HAMMERSTRENGTH.length)}` : name;

/** Reads Fitbod's export. Sets on the same date become one workout. Throws when it's another kind of file. */
export function parseFitbodCSV(text: string): FitbodFile {
  const lines = text.split("\n").filter((l) => l.trim().length > 0);
  if (lines.length < 2 || !parseRow(lines[0])[0].toLowerCase().includes("date")) throw new Error("Not a Fitbod export");

  const days = new Map<
    string,
    { startedAt: string; first: number; last: number; seconds: number; exercises: Map<string, FitbodSet[]> }
  >();
  for (const line of lines.slice(1)) {
    const cols = parseRow(line);
    if (cols.length < 9) continue;
    const date = cols[0];
    const name = cleanName(cols[1]);
    if (!name || !date) continue;

    // "2026-03-09 10:32:02 +0000" → ISO 8601
    const startedAt = date.replace(" +0000", "Z").replace(" ", "T");
    const at = new Date(startedAt).getTime();
    const dateKey = date.slice(0, 10);
    const day = days.get(dateKey) ?? { startedAt, first: at, last: at, seconds: 0, exercises: new Map<string, FitbodSet[]>() };
    days.set(dateKey, day);

    if (at < day.first) {
      day.first = at;
      day.startedAt = startedAt;
    }
    day.last = Math.max(day.last, at);
    const duration = parseFloat(cols[4]) || 0;
    day.seconds += duration;
    const sets = day.exercises.get(name) ?? [];
    day.exercises.set(name, sets);
    sets.push({
      weight: parseFloat(cols[3]) || 0,
      reps: parseInt(cols[2]) || 0,
      isWarmup: cols[8].toLowerCase() === "true",
      duration,
      distance: parseFloat(cols[5]) || 0,
      incline: parseFloat(cols[6]) || 0,
    });
  }

  const workouts = [...days].map(([dateKey, day]): FitbodWorkout => {
    const exercises = [...day.exercises].map(([name, sets]) => ({ name, sets }));
    const span = (day.last - day.first) / 1000;
    return {
      dateKey,
      startedAt: day.startedAt,
      // Some exports give every set the same time
      totalDurationSeconds: span > 0 ? span : day.seconds,
      exercises,
      totalVolume: exercises
        .flatMap((e) => e.sets)
        .filter((s) => !s.isWarmup && s.reps > 0)
        .reduce((sum, s) => sum + s.weight * s.reps, 0),
    };
  });
  const exercises = workouts.flatMap((w) => w.exercises);
  return {
    workouts,
    uniqueExerciseNames: [...new Set(exercises.map((e) => e.name))],
    totalSets: exercises.reduce((sum, e) => sum + e.sets.length, 0),
  };
}

// Words that are written both together and apart.
const COMPOUND_SPLITS: Record<string, string> = {
  pulldown: "pull down",
  pullup: "pull up",
  pullover: "pull over",
  pushdown: "push down",
  pushup: "push up",
  chinup: "chin up",
  situp: "sit up",
  skullcrusher: "skull crusher",
  deadlift: "dead lift",
};

const tokenize = (name: string): Set<string> =>
  new Set(
    name
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, "")
      .split(/\s+/)
      .filter(Boolean)
      // "curls" and "curl" are the same, "press" stays
      .map((w) => (w.endsWith("s") && !w.endsWith("ss") && w.length > 3 ? w.slice(0, -1) : w))
      .flatMap((w) => (COMPOUND_SPLITS[w] ?? w).split(" ")),
  );

/** The exercise with the most words in common, or null when none has more than `threshold` of them. */
export function fuzzyMatchExercise(name: string, known: KnownExercise[], threshold = 0.6): string | null {
  const words = tokenize(name);
  let bestId: string | null = null;
  let best = threshold;
  for (const exercise of known) {
    const others = tokenize(exercise.name);
    const shared = [...words].filter((w) => others.has(w)).length;
    const score = shared === 0 ? 0 : shared / (words.size + others.size - shared);
    if (score > best) {
      best = score;
      bestId = exercise.id;
    }
  }
  return bestId;
}

/** Ids by name for the names that match, and the closest guess, if any, for the rest. */
export function matchExercises(names: string[], known: KnownExercise[]) {
  const matched: Record<string, string> = {};
  const unmatched: { name: string; guess: string | null }[] = [];
  for (const name of names) {
    const id = known.find((e) => e.name === name)?.id ?? fuzzyMatchExercise(name, known);
    if (id) matched[name] = id;
    else unmatched.push({ name, guess: fuzzyMatchExercise(name, known, 0.4) });
  }
  return { matched, unmatched };
}

/** What Fitbod logged for an exercise. */
export function trackingOf(name: string, file: FitbodFile): TrackingType {
  const all = file.workouts.flatMap((w) => w.exercises).filter((e) => e.name === name);
  const timed = all.filter((e) => e.sets.some((s) => s.duration > 0));
  if (timed.some((e) => e.sets.some((s) => s.distance > 0 || s.incline > 0))) return "cardio";
  return timed.length > 0 ? "duration" : "weight_reps";
}

/** The exercises in Stark, and the workouts in the file that aren't there yet, oldest first. */
export async function prepareImport(file: FitbodFile): Promise<{ known: KnownExercise[]; workouts: NewWorkout[] }> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Can't import without a login");
  const db = createClient();
  const [known, saved] = await Promise.all([
    fetchAll<KnownExercise>((from, to) =>
      // The built-in ones first, so they win when names are the same
      db.from("exercises").select("id, name").order("is_default", { ascending: false }).order("id").range(from, to),
    ),
    fetchAll<SavedWorkout>((from, to) =>
      db
        .from("workout_sessions")
        .select("id, started_at, session_exercises(sets(id))")
        .eq("user_id", user.id)
        .limit(1, { referencedTable: "session_exercises.sets" })
        .order("id")
        .range(from, to),
    ),
  ]);
  // Sets are saved last, so without them the app was closed halfway through that workout.
  const isWhole = (s: SavedWorkout) => s.session_exercises.some((e) => e.sets.length > 0);
  const starts = new Set(saved.filter(isWhole).map((s) => Date.parse(s.started_at)));
  const halves = new Map(saved.filter((s) => !isWhole(s)).map((s) => [Date.parse(s.started_at), s.id]));
  return {
    known,
    workouts: file.workouts
      .filter((w) => !starts.has(Date.parse(w.startedAt)))
      // So a record goes to the first time you reached it
      .toSorted((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt))
      .map((w) => ({ ...w, id: uuid(), replaces: halves.get(Date.parse(w.startedAt)) ?? null })),
  };
}

type Records = Map<string, Map<RecordType, number>>;

type ImportInput = {
  workouts: NewWorkout[];
  /** By the name in the file. */
  exerciseIds: Record<string, string>;
  /** How many were saved before it stopped last time. */
  from: number;
  /** Called after each workout with how many are saved. */
  onSaved: (count: number) => void;
};

/** Saves the workouts one at a time. Rejects when one can't be saved; run it again with `from` to continue. */
export async function importWorkouts({ workouts, exerciseIds, from, onSaved }: ImportInput): Promise<void> {
  const user = await getCurrentUser();
  if (!user) throw new Error("Can't import without a login");
  const db = createClient();

  const rows = await fetchAll<{ exercise_id: string; record_type: RecordType; value: number }>((first, last) =>
    db.from("personal_records").select("exercise_id, record_type, value").eq("user_id", user.id).order("id").range(first, last),
  );
  const records: Records = new Map();
  for (const row of rows) {
    const inner = records.get(row.exercise_id) ?? new Map<RecordType, number>();
    records.set(row.exercise_id, inner.set(row.record_type, Number(row.value)));
  }

  for (const [i, workout] of workouts.entries()) {
    if (i < from) continue;
    // Last time may have stopped halfway through this one
    const halfSaved = [i === from ? workout.id : null, workout.replaces].filter((id) => id !== null);
    if (halfSaved.length > 0) await db.from("workout_sessions").delete().in("id", halfSaved).throwOnError();
    await saveWorkout(db, user.id, workout, exerciseIds, records);
    onSaved(i + 1);
  }
}

async function saveWorkout(
  db: NeonPostgrestClient,
  userId: string,
  workout: NewWorkout,
  exerciseIds: Record<string, string>,
  records: Records,
) {
  await db
    .from("workout_sessions")
    .insert({
      id: workout.id,
      user_id: userId,
      started_at: workout.startedAt,
      ended_at: new Date(Date.parse(workout.startedAt) + workout.totalDurationSeconds * 1000).toISOString(),
      total_volume: workout.totalVolume,
      status: "completed",
    })
    .throwOnError();

  const exercises = workout.exercises.map((e, order) => ({ ...e, order, rowId: uuid(), exerciseId: exerciseIds[e.name] }));
  await db
    .from("session_exercises")
    .insert(exercises.map((e) => ({ id: e.rowId, session_id: workout.id, exercise_id: e.exerciseId, order: e.order })))
    .throwOnError();

  const sets = exercises.flatMap((e) => e.sets.map((s, i) => ({ ...s, id: uuid(), number: i + 1, rowId: e.rowId, exerciseId: e.exerciseId })));
  await db
    .from("sets")
    .insert(
      sets.map((s) => ({
        id: s.id,
        session_exercise_id: s.rowId,
        set_number: s.number,
        weight: s.weight,
        reps: s.reps,
        is_warmup: s.isWarmup,
        duration_seconds: s.duration > 0 ? Math.round(s.duration) : null,
        distance: s.distance > 0 ? s.distance : null,
        incline: s.incline > 0 ? s.incline : null,
      })),
    )
    .throwOnError();

  const better = [...new Set(sets.map((s) => s.exerciseId))].flatMap((exerciseId) => {
    const current = records.get(exerciseId);
    const bests = findBests(sets.filter((s) => s.exerciseId === exerciseId && !s.isWarmup));
    return [...bests]
      .filter(([type, { value }]) => value > (current?.get(type) ?? 0))
      .map(([type, { value, set }]) => ({ exerciseId, type, value, setId: set.id }));
  });
  if (better.length === 0) return;
  await db
    .from("personal_records")
    .upsert(
      better.map((b) => ({
        user_id: userId,
        exercise_id: b.exerciseId,
        record_type: b.type,
        value: b.value,
        set_id: b.setId,
        achieved_at: workout.startedAt,
      })),
      { onConflict: "user_id,exercise_id,record_type" },
    )
    .throwOnError();
  for (const b of better) {
    const inner = records.get(b.exerciseId) ?? new Map<RecordType, number>();
    records.set(b.exerciseId, inner.set(b.type, b.value));
  }
}
