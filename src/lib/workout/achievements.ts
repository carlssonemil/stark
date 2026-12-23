import { addDays, dayAndMonth, monthName, weekDays } from "@/lib/dates";
import { exerciseName, formatMinutes, formatNumber, formatWeight, midSentence } from "@/lib/format";
import type { WeightUnit } from "@/lib/utils";
import { compareWeight } from "./progress";

/** One finished workout. Days are written "YYYY-MM-DD", in the user's time zone. */
export type AchievementWorkout = {
  id: string;
  day: string;
  lifted: number;
  minutes: number;
  /** The heaviest working set of each weighted exercise. */
  lifts: Lift[];
};
export type Lift = { exerciseId: string; name: string; weight: number };

/** The most telling first, for a workout that earns more than one. */
const KINDS = ["lift", "workouts", "lifted", "hours", "weeks", "years"] as const;
export type AchievementKind = (typeof KINDS)[number];

export type Achievement = {
  key: string;
  kind: AchievementKind;
  /** Kilos or pounds for a lift, thousands of kilos or pounds for "lifted". */
  value: number;
  day: string;
  workoutId: string;
  /** The exercise, for a lift. */
  exercise?: string;
  /** A sentence about how you got there. */
  story: string;
};

/** What you're on your way to. */
export type Goal = { key: string; kind: AchievementKind; now: number; goal: number; exercise?: string };

/** The first few steps, and then one every `then`. Close together at first, for beginners. */
type Steps = { first: number[]; then: number };
type Counted = Exclude<AchievementKind, "lift">;

const COUNTED: Record<Exclude<Counted, "lifted">, Steps> = {
  workouts: { first: [10, 50, 100], then: 100 },
  hours: { first: [50, 100], then: 100 },
  weeks: { first: [10, 20, 30, 40, 52], then: 52 },
  years: { first: [1], then: 1 },
};
const LIFTED: Record<WeightUnit, Steps> = {
  kg: { first: [50, 100, 250, 500, 1000], then: 500 },
  lbs: { first: [100, 250, 500, 1000, 2000], then: 1000 },
};
const LIFTS: Record<WeightUnit, Steps & { /** Counts once, whichever exercise gets there first. */ start: number; /** Within reach of one workout. */ close: number }> = {
  kg: { start: 50, first: [100], then: 50, close: 5 },
  lbs: { start: 100, first: [200], then: 100, close: 10 },
};

/** Before this, you may only have tried an exercise. */
const MIN_WORKOUTS = 10;
/** An exercise you haven't done for this long isn't something you're working towards. */
const ACTIVE_DAYS = 90;

const stepsOf = (kind: Counted, unit: WeightUnit) => (kind === "lifted" ? LIFTED[unit] : COUNTED[kind]);

function nextStep({ first, then }: Steps, value: number): number {
  const early = first.find((step) => step > value);
  if (early !== undefined) return early;
  const last = first[first.length - 1];
  return last + (Math.floor((value - last) / then) + 1) * then;
}

function stepsBetween(steps: Steps, from: number, to: number): number[] {
  const passed: number[] = [];
  for (let step = nextStep(steps, from); step <= to; step = nextStep(steps, step)) passed.push(step);
  return passed;
}

/** Everything you've earned, newest first, and what's next, closest first. Workouts go in oldest first. */
export function findAchievements(workouts: AchievementWorkout[], unit: WeightUnit, today: string) {
  const earned: Achievement[] = [];
  const totals: Record<Counted, number> = { workouts: 0, lifted: 0, hours: 0, weeks: 0, years: 0 };
  /** The highest so far. Only differs from the total for weeks in a row, which can start over. */
  const reached = { ...totals };
  const exercises = new Map<string, { name: string; start: Lift & { day: string }; best: number; reached: number; count: number; latest: string }>();
  let started = false;
  let week = "";
  let lifted = 0;
  let minutes = 0;

  for (const workout of workouts) {
    const { id: workoutId, day } = workout;
    const first = workouts[0].day;
    lifted += workout.lifted;
    minutes += workout.minutes;
    const [monday] = weekDays(day);
    if (monday !== week) totals.weeks = addDays(week || monday, 7) === monday ? totals.weeks + 1 : 1;
    week = monday;
    totals.workouts += 1;
    totals.lifted = lifted / 1000;
    totals.hours = minutes / 60;
    const years = Number(day.slice(0, 4)) - Number(first.slice(0, 4));
    totals.years = day.slice(5) >= first.slice(5) ? years : years - 1;

    const heaviest = workout.lifts.toSorted((a, b) => b.weight - a.weight)[0];
    const { start } = LIFTS[unit];
    if (!started && heaviest && heaviest.weight >= start) {
      started = true;
      earned.push({
        key: `lift-first-${start}`, kind: "lift", value: start, day, workoutId, exercise: heaviest.name,
        story: `Your first time lifting ${formatWeight(start, unit)}.`,
      });
    }
    for (const lift of new Map(workout.lifts.toSorted((a, b) => a.weight - b.weight).map((l) => [l.exerciseId, l])).values()) {
      const before = exercises.get(lift.exerciseId);
      const exercise = {
        name: lift.name,
        start: before?.start ?? { ...lift, day },
        best: Math.max(before?.best ?? 0, lift.weight),
        reached: before?.reached ?? 0,
        count: (before?.count ?? 0) + 1,
        latest: day,
      };
      exercises.set(lift.exerciseId, exercise);
      if (exercise.count < MIN_WORKOUTS) continue;
      for (const value of stepsBetween(LIFTS[unit], exercise.reached, exercise.best)) {
        const from = exercise.start;
        earned.push({
          key: `lift-${lift.exerciseId}-${value}`, kind: "lift", value, day, workoutId, exercise: lift.name,
          story:
            from.weight > 0 && from.weight < value
              ? `You started at ${formatWeight(from.weight, unit)} in ${monthName(from.day, today)}.`
              : `You've done it in at least ${MIN_WORKOUTS} workouts.`,
        });
      }
      exercise.reached = exercise.best;
    }

    for (const kind of Object.keys(totals) as Counted[]) {
      for (const value of stepsBetween(stepsOf(kind, unit), reached[kind], totals[kind]))
        earned.push({ key: `${kind}-${value}`, kind, value, day, workoutId, story: storyOf(kind, value, first, unit, today) });
      reached[kind] = Math.max(reached[kind], totals[kind]);
    }
  }

  // A streak that ended has to start over.
  if (week && week < addDays(weekDays(today)[0], -7)) totals.weeks = 0;

  const next: Goal[] = (["workouts", "lifted", "hours", "weeks"] as const).map((kind) => ({
    key: kind, kind, now: totals[kind], goal: nextStep(stepsOf(kind, unit), reached[kind]),
  }));
  const lifts = [...exercises]
    .filter(([, e]) => e.count >= MIN_WORKOUTS && e.latest >= addDays(today, -ACTIVE_DAYS))
    .map(([id, e]): Goal => ({
      key: id, kind: "lift", now: e.best, goal: started ? nextStep(LIFTS[unit], e.best) : LIFTS[unit].start, exercise: e.name,
    }))
    .toSorted(byDistance);
  if (lifts.length > 0) next.push(lifts[0]);

  return {
    // Workouts are in order, so only those from the same workout need sorting.
    earned: earned
      .map((a, i) => ({ a, i }))
      .toSorted((x, y) =>
        y.a.day.localeCompare(x.a.day) ||
        (x.a.workoutId === y.a.workoutId
          ? KINDS.indexOf(x.a.kind) - KINDS.indexOf(y.a.kind) || y.a.value - x.a.value
          : y.i - x.i),
      )
      .map(({ a }) => a),
    next: next.toSorted(byDistance),
  };
}

const byDistance = (a: Goal, b: Goal) => b.now / b.goal - a.now / a.goal;

function storyOf(kind: Counted, value: number, first: string, unit: WeightUnit, today: string): string {
  switch (kind) {
    case "lifted":
      return `${compareWeight(value * 1000, unit)}.`;
    case "hours":
      return `That's about ${Math.round(value / 24)} full days of training.`;
    case "weeks":
      return "At least one workout, every single week.";
    default:
      return `Your first workout was on ${dayAndMonth(first, today)}.`;
  }
}

/** The big number, and what it counts: "2,000" and "tonnes lifted". */
export function achievementParts({ kind, value, exercise }: Pick<Achievement, "kind" | "value" | "exercise">, unit: WeightUnit): [string, string] {
  switch (kind) {
    case "lift":
      return [formatNumber(value), `${unit} ${midSentence(exercise ?? "")}`];
    case "lifted":
      return unit === "kg" ? [formatNumber(value), "tonnes lifted"] : [formatNumber(value * 1000), "lbs lifted"];
    case "weeks":
      return [formatNumber(value), "weeks in a row"];
    case "years":
      return [formatNumber(value), value === 1 ? "year of training" : "years of training"];
    default:
      return [formatNumber(value), kind];
  }
}

export const achievementTitle = (achievement: Pick<Achievement, "kind" | "value" | "exercise">, unit: WeightUnit) =>
  achievementParts(achievement, unit).join("\u00a0");

/** "Lifted" and "2,263 of 2,500 tonnes". Rounded down, so it never looks finished before it is. */
export function describeGoal({ kind, now, goal, exercise }: Goal, unit: WeightUnit): { label: string; value: string } {
  const of = (scale = 1) => `${formatNumber(kind === "lift" ? now : Math.floor(now * scale))} of ${formatNumber(goal * scale)}`;
  switch (kind) {
    case "lift":
      return { label: exerciseName(exercise ?? ""), value: `${of()} ${unit}` };
    case "lifted":
      return { label: "Lifted", value: unit === "kg" ? `${of()} tonnes` : `${of(1000)} lbs` };
    case "hours":
      return { label: "Time", value: `${of()} hours` };
    case "weeks":
      return { label: "Weeks in a row", value: of() };
    default:
      return { label: "Workouts", value: of() };
  }
}

/** How many of the latest workouts say what a normal one is like. */
const RECENT = 10;

/** What today's workout could earn you, or null when nothing is that close. `exerciseIds` are today's. */
export function closeText(workouts: AchievementWorkout[], exerciseIds: string[], unit: WeightUnit, today: string): string | null {
  if (workouts.length === 0) return null;
  const close = exerciseIds
    .flatMap((id) => {
      const lifts = workouts.flatMap((w) => w.lifts.find((l) => l.exerciseId === id) ?? []);
      // Today's workout counts too
      if (lifts.length < MIN_WORKOUTS - 1) return [];
      const best = Math.max(...lifts.map((l) => l.weight));
      const goal = nextStep(LIFTS[unit], best);
      return [{ name: lifts[0].name, goal, left: goal - best }];
    })
    .filter(({ left }) => left <= LIFTS[unit].close)
    .toSorted((a, b) => a.left - b.left)[0];
  if (close) return `You're ${formatWeight(close.left, unit)} from a ${formatWeight(close.goal, unit)} ${midSentence(close.name)}.`;

  const { next } = findAchievements(workouts, unit, today);
  const left = (kind: Counted) => {
    const { goal, now } = next.find((g) => g.kind === kind)!;
    return { goal, left: goal - now };
  };
  const recent = workouts.slice(-RECENT);
  const normal = (key: "lifted" | "minutes") => recent.reduce((sum, w) => sum + w[key], 0) / recent.length;

  const count = left("workouts");
  if (count.left === 1) return `This will be workout number ${formatNumber(count.goal)}.`;
  const weeks = left("weeks");
  const trainedThisWeek = workouts[workouts.length - 1].day >= weekDays(today)[0];
  if (weeks.left === 1 && !trainedThisWeek) return `Train today to make it ${weeks.goal}\u00a0weeks in a row.`;
  const total = left("lifted");
  if (total.left * 1000 <= normal("lifted"))
    return `You're ${formatWeight(Math.ceil(total.left * 1000), unit)} from ${achievementTitle({ kind: "lifted", value: total.goal }, unit)}.`;
  const hours = left("hours");
  if (hours.left * 60 <= normal("minutes"))
    return `You're ${formatMinutes(hours.left * 3600)} from ${formatNumber(hours.goal)}\u00a0hours of training.`;
  return null;
}

/** What a workout earned: the most telling one, and a text that mentions the others. Null when it earned nothing. */
export function earnedIn(workoutId: string, earned: Achievement[], unit: WeightUnit): { achievement: Achievement; text: string } | null {
  const mine = earned.filter((a) => a.workoutId === workoutId);
  // Only the highest of its kind, when one workout passes several
  const [achievement, ...others] = mine.filter(
    (a) => !mine.some((b) => b.kind === a.kind && b.exercise === a.exercise && b.value > a.value),
  );
  if (!achievement) return null;
  if (others.length > 0) {
    const titles = others.map((a) => `${a.kind === "lift" ? "a " : ""}${achievementTitle(a, unit)}`);
    const list = titles.length === 1 ? titles[0] : `${titles.slice(0, -1).join(", ")} and ${titles.at(-1)}`;
    return { achievement, text: `${achievement.story} You also reached ${list}.` };
  }
  return { achievement, text: `${achievement.story} Next up is ${nextAfter(achievement, unit)}.` };
}

function nextAfter({ kind, value }: Achievement, unit: WeightUnit): string {
  const goal = nextStep(kind === "lift" ? LIFTS[unit] : stepsOf(kind, unit), value);
  if (kind === "lift") return formatWeight(goal, unit);
  if (kind === "lifted") return unit === "kg" ? `${formatNumber(goal)}\u00a0tonnes` : formatWeight(goal * 1000, unit);
  return formatNumber(goal);
}
