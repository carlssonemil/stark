"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { bestLabel, bestValue } from "@/components/exercises/bests";
import { Chip, NewExerciseForm } from "@/components/exercises/new-exercise-form";
import { PeriodControl } from "@/components/exercises/period-control";
import { RecentWorkouts } from "@/components/exercises/recent-workouts";
import { BottomSheet } from "@/components/stark/bottom-sheet";
import { ConfirmSheet } from "@/components/stark/confirm-sheet";
import { Group, Row } from "@/components/stark/group";
import { MainButton } from "@/components/stark/main-button";
import { BackLink } from "@/components/stark/page-title";
import { TrendChart } from "@/components/stark/trend-chart";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { createClient } from "@/lib/db/client";
import type { PickedExercise } from "@/lib/exercise-order";
import { exerciseName, labelOf, midSentence } from "@/lib/format";
import {
  exerciseBests,
  exerciseSeries,
  formatMeasure,
  isDone,
  measureFor,
  PERIOD_LABELS,
  pointsIn,
  trend,
  trendHeadline,
  type ExerciseSession,
  type Measure,
} from "@/lib/workout/progress";
import { useProgressStore } from "@/stores/progress-store";
import type { TrackingType } from "@/stores/workout-store";

const TITLE = "mx-1 mb-2.5 text-[19px] font-semibold tracking-[-0.02em]";
const HEADLINE = "text-[min(33px,8.8vw)] font-semibold tracking-[-0.045em] text-balance wrap-break-word leading-[1.08]";

const MEASURES: { value: Measure; label: string }[] = [
  { value: "e1rm", label: "Estimated max" },
  { value: "heaviest", label: "Heaviest" },
  { value: "lifted", label: "Lifted" },
];

export type ExerciseAbout = PickedExercise & { secondaryMuscles: string[]; /** You created it. */ own: boolean };

type ExerciseClientProps = {
  exercise: ExerciseAbout;
  /** From finished workouts. */
  history: ExerciseSession[];
  /** What keeps it from being deleted. */
  usedIn: { workouts: number; templates: string[] };
  today: string;
};

const and = new Intl.ListFormat("en-GB", { type: "conjunction" });

export function ExerciseClient({ exercise, history, usedIn, today }: ExerciseClientProps) {
  const back = useProgressStore((s) => s.list);
  const done = history.some((h) => h.sets.some(isDone));
  const { name, muscle_group, secondaryMuscles, equipment } = exercise;
  const others = secondaryMuscles.filter((m) => m !== muscle_group).map((m) => labelOf(m).toLowerCase());

  return (
    <div className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:px-8 lg:pt-7">
      <div className="flex items-start justify-between gap-3 px-1">
        <BackLink {...back} />
        {done && (
          <div className="-mt-1.5">
            <PeriodControl />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-7 pt-2 lg:grid lg:grid-cols-[1.35fr_1fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-[26px]">
        {done ? (
          <>
            <Chart exercise={exercise} history={history} today={today} />
            <div className="flex min-w-0 flex-col gap-7 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <Bests history={history} type={exercise.tracking_type as TrackingType} />
              <section>
                <h2 className={TITLE}>Recent workouts</h2>
                <RecentWorkouts exerciseId={exercise.id} />
              </section>
            </div>
          </>
        ) : (
          <div className="px-1 lg:col-span-2">
            <h1 className={HEADLINE}>You haven&apos;t done {midSentence(name)} yet.</h1>
            <p className="mt-3 text-[17px] leading-[1.45] text-pretty">
              Add it to a workout and your progress shows up here.
            </p>
          </div>
        )}
        <section className="min-w-0 lg:col-start-1">
          <h2 className={TITLE}>About</h2>
          <Group>
            <Fact
              label="Trains"
              value={others.length > 0 ? `${labelOf(muscle_group)}, also ${and.format(others)}` : labelOf(muscle_group)}
            />
            <Fact label="Equipment" value={labelOf(equipment)} />
          </Group>
          {exercise.own && <Own exercise={exercise} usedIn={usedIn} />}
        </section>
      </div>
    </div>
  );
}

const Fact = ({ label, value }: { label: string; value: string }) => (
  <Row label={label} trailing={<span className="max-w-[210px] text-balance whitespace-normal">{value}</span>} />
);

function Chart({ exercise, history, today }: Pick<ExerciseClientProps, "exercise" | "history" | "today">) {
  const { weightUnit: unit } = useUserPreferences();
  const period = useProgressStore((s) => s.period);
  const { name, tracking_type } = exercise;
  const main = measureFor(tracking_type as TrackingType, history);
  const [chosen, setChosen] = useState<Measure | null>(null);
  const measure = chosen ?? main;
  const points = exerciseSeries(history, measure);
  const shown = pointsIn(points, period, today);

  return (
    <section className="min-w-0 lg:col-start-1 lg:row-start-1">
      <h1 className={`${HEADLINE} min-h-[2.16em] px-1 lg:min-h-0`}>
        {shown.length === 0 && points.length > 0
          ? `No ${midSentence(name)} in the last ${PERIOD_LABELS[period].replace(" ", "\u00a0")}.`
          : trendHeadline({
              name, measure, trend: trend(points, period, today), period, unit, today, cardio: tracking_type === "cardio",
            })}
      </h1>
      <TrendChart
        // Another line starts without a chosen point
        key={`${measure} ${period}`}
        scrub
        points={shown}
        format={(n) => formatMeasure(measure, n, unit)}
        height={160}
        label={exerciseName(name)}
        today={today}
        className="mt-3 px-1 lg:rounded-[22px]"
      />
      {main === "e1rm" && (
        <div role="group" aria-label="What the chart shows" className="no-scrollbar -mx-4 mt-[18px] flex gap-[7px] overflow-x-auto px-4 lg:mx-0 lg:px-0">
          {MEASURES.map(({ value, label }) => (
            <Chip key={value} selected={value === measure} onClick={() => setChosen(value)}>
              {label}
            </Chip>
          ))}
        </div>
      )}
    </section>
  );
}

function Bests({ history, type }: { history: ExerciseSession[]; type: TrackingType }) {
  const { weightUnit } = useUserPreferences();
  const bests = exerciseBests(history, type);
  if (bests.length === 0) return null;
  return (
    <section>
      <h2 className={TITLE}>Your bests</h2>
      <Group>
        {bests.map((best) => (
          <Row
            key={best.kind}
            label={bestLabel(best.kind, type)}
            trailing={<b className="font-semibold text-foreground">{bestValue(best, weightUnit)}</b>}
          />
        ))}
      </Group>
    </section>
  );
}

/** Changes and deletes an exercise you created. */
function Own({ exercise, usedIn }: Pick<ExerciseClientProps, "exercise" | "usedIn">) {
  const router = useRouter();
  const [open, setOpen] = useState<"edit" | "delete" | null>(null);
  const close = () => setOpen(null);
  const name = exerciseName(exercise.name);
  const { workouts, templates } = usedIn;
  const users = [
    ...(workouts > 0 ? [`${workouts} ${workouts === 1 ? "workout" : "workouts"}`] : []),
    ...(templates.length > 0 ? [`your ${and.format(templates)} ${templates.length === 1 ? "template" : "templates"}`] : []),
  ];

  const remove = async () => {
    await createClient().from("exercises").delete().eq("id", exercise.id).throwOnError();
    router.replace("/exercises");
  };

  return (
    <>
      <Group className="mt-3">
        <Row label="Edit exercise" onClick={() => setOpen("edit")} />
        <Row label="Delete exercise" tone="delete" onClick={() => setOpen("delete")} />
      </Group>
      <BottomSheet full open={open === "edit"} onOpenChange={close} title="Edit exercise">
        <NewExerciseForm
          editing={exercise}
          onSaved={() => {
            router.refresh();
            close();
          }}
        />
      </BottomSheet>
      {users.length > 0 ? (
        <BottomSheet
          open={open === "delete"}
          onOpenChange={close}
          title={`${name} can't be deleted`}
          description={`It's part of ${users.join(" and ")}, which would lose it. You can still rename it.`}
        >
          <MainButton tone="grey" className="mt-2" onClick={close}>
            Got it
          </MainButton>
        </BottomSheet>
      ) : (
        <ConfirmSheet
          open={open === "delete"}
          onOpenChange={close}
          title={`Delete ${midSentence(exercise.name)}?`}
          description="You haven't used it in any workout or template."
          keepLabel="Keep it"
          deleteLabel="Delete"
          onConfirm={remove}
        />
      )}
    </>
  );
}
