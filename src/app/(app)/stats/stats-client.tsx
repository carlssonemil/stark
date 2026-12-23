"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { BestRow, latestBests } from "@/components/exercises/bests";
import { Chip } from "@/components/exercises/new-exercise-form";
import { PeriodControl } from "@/components/exercises/period-control";
import { ProgressRow } from "@/components/exercises/progress-row";
import { useExerciseList } from "@/components/exercises/use-exercise-list";
import { Group, Row } from "@/components/stark/group";
import { MainLink } from "@/components/stark/main-button";
import { TrendChart } from "@/components/stark/trend-chart";
import { WeekChart, type WeekMeasure } from "@/components/stark/week-chart";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { dayAndMonth, monthName } from "@/lib/dates";
import { exerciseName, formatMinutes, formatNumber, formatWeight, labelOf, RATING_WORDS } from "@/lib/format";
import type { WeightUnit } from "@/lib/utils";
import type { ExerciseProgress, Progress } from "@/lib/workout/load-progress";
import {
  compareWeight,
  formatMeasure,
  PERIOD_LABELS,
  periodStart,
  pointsIn,
  averageOf,
  setsPerMuscle,
  trainingTotals,
  trend,
  trendHeadline,
  type Period,
  type Totals,
  type ProgressWorkout,
} from "@/lib/workout/progress";
import { cn } from "@/lib/utils";
import { useProgressStore } from "@/stores/progress-store";

const TITLE = "mx-1 mb-2.5 text-[19px] font-semibold tracking-[-0.02em]";
const HEADLINE = "text-[min(33px,8.8vw)] font-semibold tracking-[-0.045em] text-balance wrap-break-word";
/** On a laptop, two cards next to each other end at the same height. */
const SECTION = "flex min-w-0 flex-col";
/** The rows share the extra height, up to a point. */
const ROWS = "flex flex-1 flex-col lg:*:max-h-[76px] lg:*:flex-1";

type StatsClientProps = { progress: Progress; /** "YYYY-MM-DD" */ today: string };

export function StatsClient({ progress, today }: StatsClientProps) {
  useExerciseList("/stats", "Progress");
  const period = useProgressStore((s) => s.period);
  const { workouts, exercises, top } = progress;
  const days = new Set(workouts.map((w) => w.day)).size;
  if (days < 2) return <NothingYet days={days} />;

  const ranked = top[period].flatMap((id) => exercises.find((e) => e.id === id) ?? []);
  const others = ranked.slice(3, 8);
  const bests = latestBests(exercises).slice(0, 3);
  const inPeriod = workouts.some((w) => w.day >= periodStart(period, today));

  return (
    <div className="list-page flex-1 bg-background pt-[calc(20px+env(safe-area-inset-top))] pb-8 lg:px-8 lg:pt-7">
      <header className="flex items-center justify-between gap-3 pr-4 pl-5 lg:mb-5 lg:px-1">
        <h1 className="font-medium text-muted-foreground lg:text-[34px] lg:leading-tight lg:font-semibold lg:tracking-[-0.045em] lg:text-foreground">
          <span className="lg:hidden">Your top lifts</span>
          <span className="hidden lg:inline">Progress</span>
        </h1>
        <PeriodControl />
      </header>

      {inPeriod ? (
        <TopLifts key={period} exercises={ranked.slice(0, 3)} period={period} today={today} />
      ) : (
        <p className={cn(HEADLINE, "px-5 pt-6 pb-4 leading-[1.08] lg:px-1")}>No workouts in the last {PERIOD_LABELS[period].replace(" ", "\u00a0")}.</p>
      )}

      {/* Rows of two on a laptop, where your training goes first */}
      <div className="flex flex-col gap-7 px-4 pt-7 lg:grid lg:grid-cols-[1.35fr_1fr] lg:gap-x-[26px] lg:px-0">
        <section className={cn(SECTION, "lg:order-2")}>
          <h2 className={TITLE}>{others.length > 0 ? "Other exercises" : "Exercises"}</h2>
          <Group className={ROWS}>
            {others.map((e) => (
              <ProgressRow key={e.id} exercise={e} period={period} today={today} />
            ))}
            <Row href="/exercises" label={<span className="font-medium">All exercises</span>} />
          </Group>
        </section>
        {inPeriod && (
          <section className={cn(SECTION, "lg:order-1")}>
            <h2 className={TITLE}>Your training</h2>
            <Training key={period} workouts={workouts} period={period} today={today} />
          </section>
        )}
        {inPeriod && <Muscles rows={setsPerMuscle(workouts, period, today)} />}
        {bests.length > 0 && (
          <section className={cn(SECTION, "lg:order-4")}>
            <h2 className={TITLE}>Latest bests</h2>
            <Group className={ROWS}>
              {bests.map((b) => (
                <BestRow key={`${b.exercise.id} ${b.best.kind}`} {...b} today={today} />
              ))}
              <Row href="/stats/bests" label={<span className="font-medium">All bests</span>} />
            </Group>
          </section>
        )}
      </div>
    </div>
  );
}

function NothingYet({ days }: { days: number }) {
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col justify-center gap-3.5 px-5 py-10">
      <h1 className="text-[min(46px,12vw)] leading-[1.05] font-semibold tracking-[-0.05em] text-balance">
        {days === 0 ? "Two workouts" : "One workout"} from your first chart
      </h1>
      <p className="mb-3 text-[17px] leading-[1.45] text-pretty">
        Do an exercise twice and you&apos;ll see here how it&apos;s moving.
      </p>
      <MainLink tone="grey" href="/exercises">
        See all exercises
      </MainLink>
    </div>
  );
}

type TopLiftsProps = { exercises: ExerciseProgress[]; period: Period; today: string };

/** Swipe between them. From 1024px they're side by side. */
function TopLifts({ exercises, period, today }: TopLiftsProps) {
  const list = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState(0);
  return (
    <>
      <div
        ref={list}
        onScroll={(e) => setShown(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="no-scrollbar mt-1 flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain lg:mt-0 lg:grid lg:grid-cols-3 lg:gap-3.5 lg:overflow-visible"
      >
        {exercises.map((e) => (
          <TopLift key={e.id} exercise={e} period={period} today={today} />
        ))}
      </div>
      {exercises.length > 1 && (
        <div aria-hidden className="mt-[18px] flex justify-center gap-1.5 lg:hidden">
          {exercises.map((e, i) => (
            <span key={e.id} className={cn("size-[7px] rounded-full", i === shown ? "bg-foreground" : "bg-muted-foreground/45")} />
          ))}
        </div>
      )}
    </>
  );
}

function figures({ measure, points, bests, lastWeight, trackingType }: ExerciseProgress, unit: WeightUnit) {
  const last = points.at(-1)?.value ?? 0;
  if (measure === "e1rm")
    return [
      { value: formatWeight(last, unit), label: "Estimated max" },
      { value: formatWeight(lastWeight, unit), label: "Working weight" },
    ];
  const best = bests[0]?.value ?? last;
  const most = measure === "reps" ? "Most reps" : trackingType === "cardio" ? "Longest time" : "Longest hold";
  const show = (n: number) => (measure === "reps" ? `${n}` : formatMeasure(measure, n, unit));
  return [
    { value: show(best), label: most },
    { value: show(last), label: "Last time" },
  ];
}

function TopLift({ exercise, period, today }: { exercise: ExerciseProgress; period: Period; today: string }) {
  const { weightUnit: unit } = useUserPreferences();
  const { name, measure, points, trackingType } = exercise;
  return (
    <Link
      href={`/exercises/${exercise.id}`}
      className="flex w-full shrink-0 snap-start flex-col rounded-[22px] px-5 pt-3.5 pb-1 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring lg:bg-card lg:p-5 lg:transition-colors lg:hover:bg-raised/60"
    >
      <h2 className={cn(HEADLINE, "min-h-[2.16em] lg:text-[25px] leading-[1.08]")}>
        {trendHeadline({ name, measure, trend: trend(points, period, today), period, unit, today, cardio: trackingType === "cardio" })}
      </h2>
      <TrendChart
        points={pointsIn(points, period, today)}
        format={(n) => formatMeasure(measure, n, unit)}
        height={140}
        label={exerciseName(name)}
        today={today}
        // Clear of the headline, where the value shows on hover
        className="mt-3.5 lg:mt-9"
      />
      <div className="mt-auto grid grid-cols-2 gap-3 pt-5 *:*:whitespace-nowrap lg:text-[14px] xl:text-[16px]">
        {figures(exercise, unit).map(({ value, label }) => (
          <div key={label}>
            <p className="text-[25px] leading-[1.35] font-semibold tracking-[-0.04em]">{value}</p>
            <p className="text-muted-foreground">{label}</p>
          </div>
        ))}
      </div>
    </Link>
  );
}

const MEASURES: { value: WeekMeasure; label: string }[] = [
  { value: "workouts", label: "Workouts" },
  { value: "lifted", label: "Lifted" },
  { value: "minutes", label: "Time" },
  { value: "rating", label: "Rating" },
];

function formatTotal(measure: WeekMeasure, value: number | null, unit: WeightUnit): string {
  if (measure === "rating") return value === null ? "Not rated" : RATING_WORDS[Math.round(value) - 1];
  if (value === null) return "";
  if (measure === "workouts") return `${formatNumber(value)} ${value === 1 ? "workout" : "workouts"}`;
  if (measure === "lifted") return formatWeight(Math.round(value), unit);
  return value === 0 ? "No time" : formatMinutes(value * 60);
}

type WholePeriod = { measure: WeekMeasure; totals: Totals[]; by: "week" | "month"; period: Period; today: string; unit: WeightUnit };

/** The total, with the average below. Ratings can't be added up, so they only have an average. */
function describePeriod({ measure, totals, by, period, today, unit }: WholePeriod): [string, string] {
  const first = totals[0].start;
  const since = `since ${by === "month" ? monthName(first, today) : dayAndMonth(first, today)}`;
  const last = `last ${PERIOD_LABELS[period].replace(" ", "\u00a0")}`;
  const average = averageOf(totals, measure);
  if (measure === "rating")
    return [
      average === null ? "Not rated yet" : `Mostly ${RATING_WORDS[Math.round(average) - 1].toLowerCase()}`,
      `On average, ${period === "all" ? since : last}`,
    ];
  const total = totals.reduce((sum, t) => sum + t[measure], 0);
  const each = measure === "workouts" ? formatNumber(average ?? 0) : formatTotal(measure, average, unit);
  return [formatTotal(measure, total, unit), `${each} a ${by}${period === "all" ? ` ${since}` : `, ${last}`}`];
}

function Training({ workouts, period, today }: { workouts: ProgressWorkout[]; period: Period; today: string }) {
  const { weightUnit: unit } = useUserPreferences();
  const [measure, setMeasure] = useState<WeekMeasure>("workouts");
  const [selected, setSelected] = useState<number | null>(null);
  const { by, totals } = trainingTotals(workouts, period, today);
  const chosen = selected === null ? null : totals[selected];
  const [title, detail] = chosen
    ? [formatTotal(measure, chosen[measure], unit), by === "month" ? monthName(chosen.start, today) : `Week of ${dayAndMonth(chosen.start, today)}`]
    : describePeriod({ measure, totals, by, period, today, unit });
  const isLifetimeTotal = period === "all" && measure === "lifted" && !chosen;
  const comparison = isLifetimeTotal && compareWeight(totals.reduce((sum, t) => sum + t.lifted, 0), unit);
  return (
    <>
      <div className="no-scrollbar -mx-4 mb-2.5 flex gap-[7px] overflow-x-auto px-4 lg:mx-0 lg:px-0">
        {MEASURES.map(({ value, label }) => (
          <Chip key={value} selected={value === measure} onClick={() => setMeasure(value)}>
            {label}
          </Chip>
        ))}
      </div>
      <div className="flex flex-1 flex-col rounded-[20px] bg-card p-4 lg:p-5">
        <div aria-live="polite" className="mb-4">
          <p className="text-[25px] leading-[1.35] font-semibold tracking-[-0.04em]">
            {title}
          </p>
          <p className="text-muted-foreground">{detail}</p>
          {comparison && <p className="mt-2 text-balance">{comparison}</p>}
        </div>
        <WeekChart by={by} totals={totals} measure={measure} format={(n) => formatTotal(measure, n, unit)} selected={selected} onSelect={setSelected} />
      </div>
    </>
  );
}

const SHORT = 5;

function Muscles({ rows }: { rows: { muscle: string; perWeek: number }[] }) {
  const [all, setAll] = useState(false);
  if (rows.length === 0) return null;
  return (
    <section className={cn(SECTION, "lg:order-3")}>
      <h2 className={TITLE}>Sets a week, by muscle</h2>
      <Group className="flex flex-1 flex-col">
        <ul className="flex flex-1 flex-col justify-around px-4 py-2.5">
          {(all ? rows : rows.slice(0, SHORT)).map(({ muscle, perWeek }) => (
            <li key={muscle} className="grid min-h-9 grid-cols-[96px_1fr_36px] items-center gap-2">
              <span>{labelOf(muscle)}</span>
              <span aria-hidden className="h-2.5 rounded-full bg-primary" style={{ width: `max(4px, ${(perWeek / rows[0].perWeek) * 100}%)` }} />
              <b className="text-right font-semibold">{perWeek < 0.5 ? "<1" : Math.round(perWeek)}</b>
            </li>
          ))}
        </ul>
        {rows.length > SHORT && (
          <Row
            label={<span className="font-medium">{all ? "Show less" : "Show all muscles"}</span>}
            expanded={all}
            onClick={() => setAll(!all)}
          />
        )}
      </Group>
    </section>
  );
}
