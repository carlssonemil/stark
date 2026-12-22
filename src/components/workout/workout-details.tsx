"use client";

import { useState } from "react";

import { Group, Row } from "@/components/stark/group";
import { RatingBars } from "@/components/stark/rating-bars";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { exerciseName, formatMinutes, formatNumber, formatWeight, RATING_WORDS } from "@/lib/format";
import { describeSet } from "@/lib/workout/describe";
import {
  workingSetsOf,
  workoutSeconds,
  workoutVolume,
  type FinishedSetDetail,
  type WorkoutDetail,
  type WorkoutDetailExercise,
} from "@/lib/workout/fetch-workout";

export const SECTION_TITLE = "mx-1 mt-7 mb-2.5 text-[17px] font-semibold tracking-[-0.02em]";

/** Time, weight and sets. */
export function WorkoutTotals({ workout }: { workout: WorkoutDetail }) {
  const { weightUnit } = useUserPreferences();
  const totals = [
    { label: "Time", value: formatMinutes(workoutSeconds(workout)) },
    { label: "Lifted", value: formatWeight(Math.round(workoutVolume(workout)), weightUnit) },
    { label: "Sets", value: formatNumber(workingSetsOf(workout).length) },
  ];
  return (
    <dl className="mt-7 grid grid-cols-[1.15fr_1.35fr_auto] gap-3 px-1">
      {totals.map(({ label, value }) => (
        <div key={label} className="flex min-w-0 flex-col-reverse">
          <dt className="text-[14px] text-muted-foreground">{label}</dt>
          <dd className="text-[min(22px,6vw)] font-semibold tracking-[-0.04em] whitespace-nowrap">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const strength = (s: FinishedSetDetail) => [s.weight, s.reps, s.durationSeconds ?? 0, s.distance ?? 0];

function bestSet(sets: FinishedSetDetail[]) {
  return sets.toSorted((a, b) => {
    const [x, y] = [strength(a), strength(b)];
    const i = x.findIndex((value, at) => value !== y[at]);
    return i === -1 ? 0 : y[i] - x[i];
  })[0];
}

/** An exercise in a finished workout, which opens to show every set. */
export function ExerciseRows({ exercise, label }: { exercise: WorkoutDetailExercise; /** Instead of its name. */ label?: string }) {
  const units = useUserPreferences();
  const [open, setOpen] = useState(false);
  const working = exercise.sets.filter((s) => !s.isWarmup);
  const best = working.length > 0 ? describeSet(exercise.trackingType, bestSet(working), units) : "";
  const count = `${working.length}\u00a0${working.length === 1 ? "set" : "sets"}`;

  return (
    <>
      <Row
        label={label ?? exerciseName(exercise.name)}
        detail={working.length === 0 ? "Only warm-ups" : [count, best && `best ${best}`].filter(Boolean).join(", ")}
        expanded={open}
        onClick={() => setOpen(!open)}
      />
      {open && (
        <ul className="px-4 pb-3 text-[15px]">
          {exercise.sets.map((set, i) => (
            <li key={set.id} className="flex justify-between gap-3 py-1">
              <span className="text-muted-foreground">
                {set.isWarmup ? "Warm-up" : `Set ${i - exercise.sets.length + working.length + 1}`}
              </span>
              <span>
                {[
                  describeSet(exercise.trackingType, set, units) || "Done",
                  set.rir !== null && !set.isWarmup && `${set.rir} left`,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

/** The exercises of a finished workout and how it felt. Shared by the summary and History. */
export function WorkoutDetails({ workout, rateHref }: { workout: WorkoutDetail; rateHref: string }) {
  const { rating, note } = workout;
  return (
    <>
      <h2 className={SECTION_TITLE}>Exercises</h2>
      <Group>
        {workout.exercises.map((e) => (
          <ExerciseRows key={e.id} exercise={e} />
        ))}
      </Group>
      <h2 className={SECTION_TITLE}>How it felt</h2>
      <Group>
        {rating ? (
          <Row
            href={rateHref}
            label={RATING_WORDS[rating - 1]}
            detail={note || undefined}
            trailing={<RatingBars value={rating} size="small" />}
          />
        ) : (
          <Row href={rateHref} label="Add a rating" />
        )}
      </Group>
    </>
  );
}
