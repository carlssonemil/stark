import { addDays, relativeDay, weekDays } from "@/lib/dates";
import { exerciseName, formatClock, formatWeight, midSentence } from "@/lib/format";
import type { WeightUnit } from "@/lib/utils";
import { calcE1RM } from "@/lib/workout-math";
import type { TrackingType } from "@/stores/workout-store";

export type Period = "4w" | "12w" | "6m" | "all";
export type Measure = "e1rm" | "heaviest" | "lifted" | "duration" | "reps";
/** Days are written "YYYY-MM-DD", in the user's time zone. */
export type Point = { day: string; value: number };

export type ProgressSet = {
  weight: number;
  reps: number;
  durationSeconds: number | null;
  isWarmup: boolean;
  completed: boolean;
};

/** One exercise in one finished workout. */
export type ExerciseSession = { exerciseId: string; day: string; sets: ProgressSet[] };

export type ProgressWorkout = {
  day: string;
  lifted: number;
  minutes: number;
  rating: number | null;
  setsByMuscle: Record<string, number>;
};

/** What you did in a week or a month. */
export type Totals = { /** Its first day. */ start: string; workouts: number; lifted: number; minutes: number; rating: number | null };

export type Trend = { first: number; last: number; change: number; average: number; /** The first day compared. */ since: string; /** Of all time. */ best: Point };

const WEEKS: Record<Exclude<Period, "all">, number> = { "4w": 4, "12w": 12, "6m": 26 };
export const PERIOD_LABELS: Record<Period, string> = {
  "4w": "4 weeks", "12w": "12 weeks", "6m": "6 months", all: "All time",
};

/** The first day of the period. Every day comes after the one for "all". */
export const periodStart = (period: Period, today: string) =>
  period === "all" ? "" : addDays(today, 1 - WEEKS[period] * 7);

export const isDone = (set: ProgressSet) => set.completed && !set.isWarmup;

const VALUE: Record<Exclude<Measure, "lifted">, (set: ProgressSet) => number> = {
  e1rm: (s) => calcE1RM(s.weight, s.reps),
  heaviest: (s) => s.weight,
  duration: (s) => s.durationSeconds ?? 0,
  reps: (s) => s.reps,
};

/** What says the most about an exercise. */
export function measureFor(type: TrackingType, history: ExerciseSession[]): Measure {
  if (type !== "weight_reps") return "duration";
  const weighted = history.some((h) => h.sets.some((s) => isDone(s) && s.weight > 0));
  return weighted || history.length === 0 ? "e1rm" : "reps";
}

/** One point per day, oldest first. */
export function exerciseSeries(history: ExerciseSession[], measure: Measure): Point[] {
  const days = new Map<string, ProgressSet[]>();
  for (const { day, sets } of history) days.set(day, [...(days.get(day) ?? []), ...sets.filter(isDone)]);
  return [...days]
    .map(([day, sets]) => ({
      day,
      value:
        measure === "lifted"
          ? sets.reduce((sum, s) => sum + s.weight * s.reps, 0)
          : Math.max(0, ...sets.map(VALUE[measure])),
    }))
    .filter((p) => p.value > 0)
    .toSorted((a, b) => a.day.localeCompare(b.day));
}

export const pointsIn = (points: Point[], period: Period, today: string) =>
  points.filter((p) => p.day >= periodStart(period, today));

/** Null with fewer than two workouts in the period. */
export function trend(points: Point[], period: Period, today: string): Trend | null {
  const shown = pointsIn(points, period, today);
  if (shown.length < 2) return null;
  const first = shown[0];
  const last = shown[shown.length - 1];
  return {
    first: first.value,
    last: last.value,
    change: Math.round((last.value - first.value) * 100) / 100,
    average: shown.reduce((sum, p) => sum + p.value, 0) / shown.length,
    since: first.day,
    best: points.reduce((best, p) => (p.value > best.value ? p : best)),
  };
}

/** A change smaller than this says more about the day than about you. */
const NOTABLE: Record<Measure, number> = { e1rm: 1, heaviest: 1, lifted: 0, duration: 5, reps: 1 };
export const isUp = (measure: Measure, change: number) => change >= NOTABLE[measure];
export const isDown = (measure: Measure, change: number) => -change >= NOTABLE[measure];

export function formatMeasure(measure: Measure, value: number, unit: WeightUnit): string {
  if (measure === "duration") return formatClock(value);
  if (measure === "reps") return `${value}\u00a0${value === 1 ? "rep" : "reps"}`;
  return formatWeight(measure === "lifted" ? Math.round(value) : value, unit);
}

/** "March", "March 2025", or the day when it was recent. */
function sinceText(since: string, today: string): string {
  if (since > addDays(today, -45)) return relativeDay(since, today).replace(/^on /, "");
  const month = new Date(`${since}T00:00:00Z`).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  return since.slice(0, 4) === today.slice(0, 4) ? month : `${month} ${since.slice(0, 4)}`;
}

type HeadlineInput = {
  name: string;
  measure: Measure;
  trend: Trend | null;
  period: Period;
  unit: WeightUnit;
  today: string;
  /** Timed, but not something you hold. */
  cardio?: boolean;
};

/** What the chart shows, in a sentence. When it goes down, it gives your best instead. */
export function trendHeadline({ name, measure, trend, period, unit, today, cardio }: HeadlineInput): string {
  const lower = midSentence(name);
  if (!trend) return `One more workout and you'll see how ${lower} is moving.`;
  const { change, last, best, since } = trend;
  const length = PERIOD_LABELS[period].replace(" ", "\u00a0");
  const span = period === "all" ? `since ${sinceText(since, today)}` : `in ${length}`;
  const than = period === "all" ? `than in ${sinceText(since, today)}` : `than ${length} ago`;
  const up = isUp(measure, change);
  const value = (n: number) => formatMeasure(measure, n, unit);

  if (measure === "lifted")
    return `About ${formatWeight(Math.round(trend.average / 10) * 10, unit)} lifted per workout.`;
  if (measure === "reps") {
    if (up) return `You do ${change} more ${lower} ${change === 1 ? "rep" : "reps"} ${than}.`;
    return `Your best is ${best.value} ${lower} ${best.value === 1 ? "rep" : "reps"} in a set.`;
  }
  if (measure === "duration") {
    if (up && cardio) return `Your ${lower} time is up ${formatClock(change)} ${span}.`;
    if (up) return `You can hold a ${lower} ${change < 60 ? `${change} seconds` : `${formatClock(change)} minutes`} longer ${than}.`;
    return `Your longest ${lower}${cardio ? " time" : ""} is ${value(best.value)}.`;
  }
  const subject = measure === "heaviest" ? `Your heaviest ${lower}` : exerciseName(name);
  if (up) return `${subject} is up ${value(change)} ${span}.`;
  if (!isDown(measure, change)) return `${subject} has held at ${value(last)} ${period === "all" ? span : `for ${length}`}.`;
  return `Your ${measure === "heaviest" ? "heaviest" : "best"} ${lower} is ${value(best.value)}.`;
}

/** The exercises in the most workouts, and on a tie the most recent. */
export function topExercises(history: ExerciseSession[], period: Period, today: string, count = 3): string[] {
  const start = periodStart(period, today);
  const seen = new Map<string, { days: Set<string>; latest: string }>();
  for (const { exerciseId, day, sets } of history) {
    if (day < start || !sets.some(isDone)) continue;
    const entry = seen.get(exerciseId) ?? { days: new Set<string>(), latest: "" };
    entry.days.add(day);
    if (day > entry.latest) entry.latest = day;
    seen.set(exerciseId, entry);
  }
  return [...seen]
    .toSorted(([, a], [, b]) => b.days.size - a.days.size || b.latest.localeCompare(a.latest))
    .slice(0, count)
    .map(([id]) => id);
}

const earliest = (sessions: { day: string }[]) => sessions.reduce((min, s) => (s.day < min ? s.day : min), sessions[0].day);
const later = (a: string, b: string) => (a > b ? a : b);

/** Every week in the period, but none from before your first workout. */
export function weeklyTotals(sessions: ProgressWorkout[], period: Period, today: string): Totals[] {
  if (sessions.length === 0) return [];
  const thisWeek = weekDays(today)[0];
  const firstWeek = weekDays(earliest(sessions))[0];
  const start = period === "all" ? firstWeek : later(firstWeek, addDays(thisWeek, -7 * (WEEKS[period] - 1)));

  const weeks: string[] = [];
  for (let week = start; week <= thisWeek; week = addDays(week, 7)) weeks.push(week);
  return totalsOf(sessions, weeks, (day) => weekDays(day)[0]);
}

const monthOf = (day: string) => `${day.slice(0, 7)}-01`;

/** More bars than this are too thin to read or tap. */
const MOST_WEEKS = 30;

/** Per week, or per month when that would be too many bars. */
export function trainingTotals(sessions: ProgressWorkout[], period: Period, today: string): { by: "week" | "month"; totals: Totals[] } {
  const weeks = weeklyTotals(sessions, period, today);
  if (weeks.length <= MOST_WEEKS) return { by: "week", totals: weeks };
  // Only "all" is this long, so the first month is that of your first workout.
  const months: string[] = [];
  for (let month = monthOf(earliest(sessions)); month <= today; month = monthOf(addDays(month, 31))) months.push(month);
  return { by: "month", totals: totalsOf(sessions, months, monthOf) };
}

function totalsOf(sessions: ProgressWorkout[], starts: string[], startOf: (day: string) => string): Totals[] {
  const byStart = new Map<string, ProgressWorkout[]>();
  for (const session of sessions) {
    const start = startOf(session.day);
    byStart.set(start, [...(byStart.get(start) ?? []), session]);
  }
  return starts.map((start) => {
    const done = byStart.get(start) ?? [];
    const ratings = done.flatMap((s) => s.rating ?? []);
    return {
      start,
      workouts: done.length,
      lifted: done.reduce((sum, s) => sum + s.lifted, 0),
      minutes: done.reduce((sum, s) => sum + s.minutes, 0),
      rating: ratings.length > 0 ? ratings.reduce((a, b) => a + b) / ratings.length : null,
    };
  });
}

/** Per week or month. The last one isn't over, so it only counts when it's your first. Null without ratings. */
export function averageOf(totals: Totals[], key: Exclude<keyof Totals, "start">): number | null {
  const weeks = totals.length > 1 && key !== "rating" ? totals.slice(0, -1) : totals;
  const values = weeks.flatMap((w) => w[key] ?? []);
  return values.length > 0 ? values.reduce((a, b) => a + b) / values.length : null;
}

const KG_PER_LB = 0.45359237;

/** In kg, lightest first. Rounded up, so "more than" is always true. */
const HEAVY_THINGS: [number, string][] = [
  [10_000, "an elephant"],
  [20_000, "a city bus"],
  [50_000, "a humpback whale"],
  [80_000, "a Boeing 737"],
  [200_000, "a blue whale"],
  [450_000, "the International Space Station"],
  [600_000, "an Airbus A380"],
  [3_000_000, "a Saturn V rocket"],
  [10_500_000, "the Eiffel Tower"],
];

/** "More than a blue whale weighs". Null until there's something to compare with. */
export function compareWeight(lifted: number, unit: WeightUnit): string | null {
  const kg = unit === "lbs" ? lifted * KG_PER_LB : lifted;
  const thing = HEAVY_THINGS.findLast(([weight]) => kg >= weight)?.[1];
  return thing ? `More than ${thing} weighs` : null;
}

/** Working sets per week, most first. Weeks before your first workout don't count. */
export function setsPerMuscle(sessions: ProgressWorkout[], period: Period, today: string): { muscle: string; perWeek: number }[] {
  if (sessions.length === 0) return [];
  const start = later(earliest(sessions), periodStart(period, today));
  const days = (Date.parse(today) - Date.parse(start)) / 86_400_000 + 1;
  const weeks = Math.max(1, days / 7);
  const totals = new Map<string, number>();
  for (const { day, setsByMuscle } of sessions) {
    if (day < start) continue;
    for (const [muscle, count] of Object.entries(setsByMuscle)) totals.set(muscle, (totals.get(muscle) ?? 0) + count);
  }
  totals.delete("cardio");
  return [...totals].map(([muscle, count]) => ({ muscle, perWeek: count / weeks })).toSorted((a, b) => b.perWeek - a.perWeek);
}

export type BestKind = "heaviest" | "duration" | "e1rm" | "reps" | "set";
export type ExerciseBest = {
  kind: BestKind;
  value: number;
  /** When you did it the first time. */
  day: string;
  set: ProgressSet;
  /** False when it's from the first time you did the exercise. */
  beaten: boolean;
};

const BEST_VALUE: Record<BestKind, (set: ProgressSet) => number> = {
  heaviest: VALUE.heaviest,
  duration: VALUE.duration,
  e1rm: VALUE.e1rm,
  reps: VALUE.reps,
  set: (s) => s.weight * s.reps,
};

/** The best of each kind that says something about the exercise, most telling first. */
export function exerciseBests(history: ExerciseSession[], type: TrackingType): ExerciseBest[] {
  const kinds: BestKind[] = type === "weight_reps" ? ["heaviest", "e1rm", "reps", "set"] : ["duration"];
  const days = history
    .map(({ day, sets }) => ({ day, sets: sets.filter(isDone) }))
    .filter((h) => h.sets.length > 0)
    .toSorted((a, b) => a.day.localeCompare(b.day));

  return kinds.flatMap((kind): ExerciseBest[] => {
    let best: ExerciseBest | null = null;
    for (const { day, sets } of days) {
      for (const set of sets) {
        const value = BEST_VALUE[kind](set);
        if (value > (best?.value ?? 0)) best = { kind, value, day, set, beaten: day !== days[0].day };
      }
    }
    return best ? [best] : [];
  });
}
