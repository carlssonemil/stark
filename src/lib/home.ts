import { addDays, weekday, weekDays, weekStreaks } from "@/lib/dates";
import { exerciseName, formatClock, formatWeight, midSentence } from "@/lib/format";
import type { Units } from "@/lib/workout/describe";
import { getItems, nextStep, startingItem, workingSets } from "@/lib/workout/items";
import type { WorkoutExercise } from "@/stores/workout-store";

export type PlannedExercise = { exerciseId: string; name: string; supersetGroup: number | null; sets: number };
export type PlannedTemplate = { id: string; name: string; exercises: PlannedExercise[] };
export type ScheduleDay = { /** 0 is Sunday. */ weekday: number; template: PlannedTemplate };
export type ActiveSession = { id: string; name: string | null; startedAt: string; exercises: WorkoutExercise[] };
export type CompletedSession = {
  id: string;
  name: string | null;
  startedAt: string;
  endedAt: string | null;
  volume: number;
};

export type HomeInput = {
  /** Days are written "YYYY-MM-DD", in the user's time zone. */
  today: string;
  active: ActiveSession | null;
  completedToday: CompletedSession | null;
  schedule: ScheduleDay[];
  /** Days with a finished workout, this week. */
  sessionDays: string[];
  templateCount: number;
};

export type WeekDay = { day: string; state: "done" | "planned" | "rest"; isToday: boolean };

export type HomeState = { week: WeekDay[] } & (
  | { kind: "active"; session: ActiveSession }
  | { kind: "done"; session: CompletedSession }
  | { kind: "planned"; template: PlannedTemplate }
  | { kind: "rest"; next: { name: string; when: string } }
  | { kind: "unplanned" }
  | { kind: "no-templates" }
);

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function homeState({ today, active, completedToday, schedule, sessionDays, templateCount }: HomeInput): HomeState {
  const planOn = (day: string) => schedule.find((s) => s.weekday === weekday(day))?.template;
  const week = weekDays(today).map((day): WeekDay => ({
    day,
    // A planned day that has passed looks like any other day off
    state: sessionDays.includes(day) ? "done" : day >= today && planOn(day) ? "planned" : "rest",
    isToday: day === today,
  }));

  if (active) return { kind: "active", week, session: active };
  if (completedToday) return { kind: "done", week, session: completedToday };
  const template = planOn(today);
  if (template) return { kind: "planned", week, template };
  for (let ahead = 1; ahead < 7; ahead++) {
    const day = addDays(today, ahead);
    const next = planOn(day);
    if (next)
      return { kind: "rest", week, next: { name: next.name, when: ahead === 1 ? "tomorrow" : `on ${WEEKDAYS[weekday(day)]}` } };
  }
  return { kind: templateCount > 0 ? "unplanned" : "no-templates", week };
}

/** "Squat, leg curl and 2 more." */
export function listStart(names: string[]): string {
  if (names.length === 0) return "This template has no exercises yet.";
  const [first, second, third] = names;
  if (names.length === 1) return `${exerciseName(first)}.`;
  if (names.length === 2) return `${exerciseName(first)} and ${midSentence(second)}.`;
  const rest = names.length === 3 ? midSentence(third) : `${names.length - 2}\u00a0more`;
  return `${exerciseName(first)}, ${midSentence(second)} and ${rest}.`;
}

/** How far you got in a workout, and what's next. */
export function activeText(exercises: WorkoutExercise[], units: Units): string {
  const sets = exercises.flatMap(workingSets);
  if (exercises.length === 0) return "You haven't added any exercises yet.";
  const items = getItems(exercises);
  const item = startingItem(items, null);
  const step = item && nextStep(item);
  const done = sets.filter((s) => s.completed).length;
  if (!step) return "You've done every set.";
  const { exercise, set } = step;
  const how =
    exercise.trackingType === "weight_reps"
      ? set.weight > 0 && ` at ${formatWeight(set.weight, units.weightUnit)}`
      : set.durationSeconds && ` for ${formatClock(set.durationSeconds)}`;
  return `You've done ${done} of ${sets.length} sets. Next is ${midSentence(exercise.name)}${how || ""}.`;
}

type DoneInput = {
  /** "You lifted 6,240 kg" */
  start: string;
  /** The exercise with a new best, if there is one. */
  best?: string;
  days: string[];
  today: string;
};

/** What you did today. The week's first workout also tells how long your streak is. */
export function doneText({ start, best, days, today }: DoneInput): string {
  const { current } = weekStreaks(days, today);
  const monday = weekDays(today)[0];
  const isFirstThisWeek = days.includes(today) && !days.some((day) => day >= monday && day < today);
  const streak = isFirstThisWeek && current > 1;
  const parts = [start, best && `set a new best on ${midSentence(best)}`, streak && "kept your streak going"].filter(Boolean);
  const text = parts.length < 3 ? parts.join(" and ") : `${parts[0]}, ${parts[1]} and ${parts[2]}`;
  return streak ? `${text}. ${current}\u00a0weeks with a workout.` : `${text}.`;
}

export function startedAgo(startedAt: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(startedAt)) / 60_000);
  if (minutes < 1) return "Started just now";
  const [count, unit] =
    minutes < 60 ? [minutes, "minute"] : minutes < 24 * 60 ? [Math.floor(minutes / 60), "hour"] : [Math.floor(minutes / 1440), "day"];
  return `Started ${count} ${unit}${count === 1 ? "" : "s"} ago`;
}
