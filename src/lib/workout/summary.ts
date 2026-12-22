import type { NeonPostgrestClient } from "@neon/postgrest-js";
import { exerciseName, formatClock, formatWeight, midSentence } from "@/lib/format";
import type { WeightUnit } from "@/lib/utils";
import { describeSet, type Units } from "./describe";
import type { PRResult, RecordType } from "./detect-prs";
import { workingSetsOf, workoutSeconds, type FinishedSetDetail, type WorkoutDetail } from "./fetch-workout";

/** Records are saved for weights. Holding something longer than before counts too, but isn't saved. */
type BestType = RecordType | "max_duration";
type Named = { exerciseId: string; exerciseName: string; recordType: BestType };

/** Something you did better than ever, and what the best was before. */
export type Best = Omit<PRResult, "recordType"> & {
  recordType: BestType;
  before: number;
  set: FinishedSetDetail | null;
};

/** A finished working set from an earlier workout. */
export type EarlierSet = { exerciseId: string; weight: number; reps: number; durationSeconds: number | null };

/** What says the most comes first. */
const RANK: BestType[] = ["max_weight", "max_duration", "max_e1rm", "max_reps", "max_volume"];
const HEADLINES: Record<BestType, (name: string) => string> = {
  max_weight: (name) => `Heaviest ${name} yet`,
  max_duration: (name) => `Longest ${name} yet`,
  max_e1rm: (name) => `Strongest ${name} yet`,
  max_reps: (name) => `Most ${name} reps yet`,
  max_volume: (name) => `Biggest ${name} set yet`,
};
const VALUES: Record<BestType, (set: { weight: number; reps: number; durationSeconds: number | null }) => number> = {
  max_weight: (s) => s.weight,
  max_duration: (s) => s.durationSeconds ?? 0,
  max_e1rm: (s) => s.weight * (1 + s.reps / 30),
  max_reps: (s) => s.reps,
  max_volume: (s) => s.weight * s.reps,
};

export function bestPerExercise<T extends Named>(records: T[]): T[] {
  const picked = new Map<string, T>();
  for (const record of records.toSorted((a, b) => RANK.indexOf(a.recordType) - RANK.indexOf(b.recordType))) {
    if (!picked.has(record.exerciseId)) picked.set(record.exerciseId, record);
  }
  return [...picked.values()];
}

/** The records to show, most telling first. An exercise you've never done before has nothing to beat. */
export function newBests(workout: WorkoutDetail, records: PRResult[], earlier: EarlierSet[]): Best[] {
  const before = (exerciseId: string, type: BestType) =>
    Math.max(0, ...earlier.filter((s) => s.exerciseId === exerciseId).map(VALUES[type]));
  const sets = workingSetsOf(workout);

  const saved = records.map((r): Best => ({
    ...r,
    before: before(r.exerciseId, r.recordType),
    set: sets.find((s) => s.id === r.setId) ?? null,
  }));
  const holds = workout.exercises
    .filter((e) => e.trackingType === "duration")
    .flatMap((e): Best[] => {
      const longest = e.sets.filter((s) => !s.isWarmup).toSorted((a, b) => VALUES.max_duration(b) - VALUES.max_duration(a))[0];
      const value = longest ? VALUES.max_duration(longest) : 0;
      const best = before(e.exerciseId, "max_duration");
      if (value <= best) return [];
      return [{
        exerciseId: e.exerciseId, exerciseName: e.name, recordType: "max_duration", value, setId: longest.id,
        before: best, set: longest,
      }];
    });

  const known = new Set(earlier.map((s) => s.exerciseId));
  return bestPerExercise([...saved, ...holds].filter((b) => known.has(b.exerciseId) && b.value > b.before));
}

type HeadlineInput = {
  /** The template's name, or "Workout". */
  name: string;
  records: Named[];
  isFirst: boolean;
  volume: number;
  /** From the last time you did the same template. */
  previousVolume: number | null;
  unit: WeightUnit;
};

/** The best thing that happened. Never that you did less. */
export function summaryHeadline({ name, records, isFirst, volume, previousVolume, unit }: HeadlineInput): string {
  if (isFirst) return "Your first workout is in the books";
  const [best] = bestPerExercise(records);
  if (best) return HEADLINES[best.recordType](midSentence(best.exerciseName));
  if (previousVolume !== null && liftedMore(volume, previousVolume))
    return `${formatWeight(Math.round(volume - previousVolume), unit)} more than last ${name}`;
  return `${name} done`;
}

const liftedMore = (volume: number, previous: number) => previous > 0 && Math.round(volume - previous) >= 1;

type TextInput = Pick<HeadlineInput, "isFirst" | "volume" | "previousVolume"> & {
  workout: WorkoutDetail;
  bests: Best[];
  units: Units;
};

/** The sentence under the headline. */
export function summaryText({ workout, bests, isFirst, volume, previousVolume, units }: TextInput): string {
  if (isFirst) return "Next time, Stark fills in these weights for you and shows how you compare.";
  const minutes = Math.max(1, Math.round(workoutSeconds(workout) / 60));
  const time = `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  const [best] = bests;
  if (best) {
    const before = `Your best before was ${bestValue(best, best.before, units)}.`;
    if (best.recordType === "max_duration") return `You held it for ${formatClock(best.value)}. ${before}`;
    if (best.recordType === "max_reps") return `You did ${bestValue(best, best.value, units)}. ${before}`;
    const did = best.set
      ? `You did ${formatWeight(best.set.weight, units.weightUnit)} for ${best.set.reps} ${best.set.reps === 1 ? "rep" : "reps"}.`
      : "";
    if (best.recordType === "max_weight") return `${did} ${before}`.trim();
    return `${did} You've never lifted more in one set.`.trim();
  }
  if (previousVolume !== null && liftedMore(volume, previousVolume))
    return `That's ${formatWeight(Math.round(volume), units.weightUnit)} in ${time}.`;
  const count = workingSetsOf(workout).length;
  return `You finished ${count} ${count === 1 ? "set" : "sets"} in ${time}.`;
}

function bestValue(best: Best, value: number, units: Units): string {
  if (best.recordType === "max_duration") return formatClock(value);
  if (best.recordType === "max_reps") return `${value}\u00a0${value === 1 ? "rep" : "reps"}`;
  return formatWeight(value, units.weightUnit);
}

type BestDescription = {
  name: string;
  value: string;
  detail: string;
  /** "+2.5 kg" */
  gain: string | null;
  /** Writes a number on the way from the old best to the new one. Null when the value isn't a single number. */
  valueAt: ((value: number) => string) | null;
};

/** One card in the list of new bests. */
export function describeBest(best: Best, units: Units): BestDescription {
  const name = exerciseName(best.exerciseName);
  if (best.recordType === "max_e1rm" || best.recordType === "max_volume")
    return {
      name,
      value: best.set ? describeSet("weight_reps", best.set, units) : "",
      detail: best.recordType === "max_e1rm" ? "Strongest set" : "Biggest set",
      gain: null,
      valueAt: null,
    };
  const valueAt = (value: number) => bestValue(best, value, units);
  return {
    name,
    value: valueAt(best.value),
    detail: `Was ${valueAt(best.before)}`,
    gain: `+${valueAt(Math.round((best.value - best.before) * 100) / 100)}`,
    valueAt,
  };
}

type Exercise = { exerciseId: string; name: string };

/** How the workout differed from its template, or null when it didn't. */
export function changedExercises(done: Exercise[], planned: Exercise[], skipped: string[]): string | null {
  const missing = (from: Exercise[], other: Exercise[]) =>
    from.filter((e) => !other.some((o) => o.exerciseId === e.exerciseId)).map((e) => midSentence(e.name));
  const added = missing(done, planned);
  const removed = missing(planned.filter((p) => !skipped.includes(p.exerciseId)), done);
  const list = (names: string[]) =>
    names.length < 3 ? names.join(" and ") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

  if (added.length === 0 && removed.length === 0) return null;
  if (added.length === 1 && removed.length === 1) return `You swapped ${removed[0]} for ${added[0]}.`;
  if (removed.length === 0) return `You added ${list(added)}.`;
  if (added.length === 0) return `You left out ${list(removed)}.`;
  return `You added ${list(added)}, and left out ${list(removed)}.`;
}

const PAGE_SIZE = 1000;

/** What the workout is compared with. */
export async function fetchComparison(workout: WorkoutDetail, exerciseIds: string[], userId: string, db: NeonPostgrestClient) {
  const earlierWorkouts = () =>
    db
      .from("workout_sessions")
      .select("id, total_volume")
      .eq("user_id", userId)
      .eq("status", "completed")
      .lt("started_at", workout.startedAt)
      .order("started_at", { ascending: false })
      .limit(1);

  const earlierSets = async () => {
    const sets: EarlierSet[] = [];
    if (exerciseIds.length === 0) return sets;
    // The database never returns more than one page at a time.
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data } = await db
        .from("sets")
        .select(
          "id, weight, reps, duration_seconds, session_exercises!inner(exercise_id, workout_sessions!inner(user_id, status, started_at))",
        )
        .in("session_exercises.exercise_id", exerciseIds)
        .eq("session_exercises.workout_sessions.user_id", userId)
        .eq("session_exercises.workout_sessions.status", "completed")
        .lt("session_exercises.workout_sessions.started_at", workout.startedAt)
        .eq("is_warmup", false)
        .not("completed_at", "is", null)
        .order("id")
        .range(from, from + PAGE_SIZE - 1)
        .throwOnError();
      for (const row of data) {
        const { exercise_id } = row.session_exercises as unknown as { exercise_id: string };
        sets.push({
          exerciseId: exercise_id, weight: Number(row.weight), reps: row.reps, durationSeconds: row.duration_seconds,
        });
      }
      if (data.length < PAGE_SIZE) return sets;
    }
  };

  const [{ data: anyEarlier }, { data: sameTemplate }, earlier] = await Promise.all([
    earlierWorkouts().throwOnError(),
    workout.templateId
      ? earlierWorkouts().eq("template_id", workout.templateId).throwOnError()
      : { data: [] as { total_volume: number | null }[] },
    earlierSets(),
  ]);
  return {
    isFirst: anyEarlier.length === 0,
    previousVolume: sameTemplate[0]?.total_volume ?? null,
    earlier,
  };
}
