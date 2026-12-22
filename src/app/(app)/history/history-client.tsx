"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

import { Group, Row } from "@/components/stark/group";
import { MainLink } from "@/components/stark/main-button";
import { PageTitle } from "@/components/stark/page-title";
import { RatingBars } from "@/components/stark/rating-bars";
import { addDays, dayAndMonth, weekday, weekDays, weekStreaks } from "@/lib/dates";
import { formatMinutes } from "@/lib/format";
import { useKeptScroll } from "@/lib/kept-scroll";
import { cn } from "@/lib/utils";
import type { HistoryWorkout } from "@/lib/workout/load-history";
import { useHistoryStore } from "@/stores/history-store";

type HistoryClientProps = {
  /** Newest first. */
  workouts: HistoryWorkout[];
  today: string;
};

const written = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
const weekdayName = (day: string) => written(day, { weekday: "long" });

export function HistoryClient({ workouts, today }: HistoryClientProps) {
  if (workouts.length === 0) return <NothingYet />;
  return <Months workouts={workouts} today={today} />;
}

function NothingYet() {
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col justify-center gap-3.5 px-5 py-10">
      <h1 className="text-[min(46px,12vw)] font-semibold tracking-[-0.05em] leading-[1.05]">Your workouts will be here</h1>
      <p className="mb-3 text-[17px] leading-[1.45]">Used Fitbod before? You can bring your history along.</p>
      <MainLink tone="grey" href="/profile/settings/import">
        Import from Fitbod
      </MainLink>
    </div>
  );
}

function Months({ workouts, today }: HistoryClientProps) {
  useKeptScroll("/history");
  const params = useSearchParams();
  const thisMonth = today.slice(0, 7);
  const firstMonth = workouts[workouts.length - 1].day.slice(0, 7);
  const asked = params.get("month") ?? "";
  const month = /^\d{4}-(0\d|1[0-2])$/.test(asked) && asked >= firstMonth && asked <= thisMonth ? asked : thisMonth;
  const askedDay = params.get("day") ?? "";
  const day = askedDay.startsWith(`${month}-`) && askedDay <= today ? askedDay : null;

  // In the address, so going back from a workout ends up in the same place.
  const go = (nextMonth: string, nextDay: string | null = null) =>
    window.history.replaceState(null, "", `/history?month=${nextMonth}${nextDay ? `&day=${nextDay}` : ""}`);
  useEffect(
    () => useHistoryStore.setState({ href: `/history?month=${month}${day ? `&day=${day}` : ""}` }),
    [month, day],
  );

  const inMonth = workouts.filter((w) => w.day.startsWith(month));
  const shown = day ? inMonth.filter((w) => w.day === day) : inMonth;
  const monthName = written(`${month}-01`, { month: "long" });
  const count = inMonth.length;

  return (
    <div className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:grid lg:grid-cols-[1.35fr_1fr] lg:items-start lg:gap-x-[26px] lg:px-8 lg:pt-7">
      <div className="min-w-0">
        <PageTitle>History</PageTitle>
        <Streak days={workouts.map((w) => w.day)} today={today} />
        <Calendar
          month={month}
          days={new Map(inMonth.map((w) => [w.day, w.name ?? "Workout"]))}
          selected={day}
          today={today}
          onSelect={(next) => go(month, next === day ? null : next)}
          onPrevious={month > firstMonth ? () => go(addDays(`${month}-01`, -1).slice(0, 7)) : null}
          onNext={month < thisMonth ? () => go(addDays(`${month}-01`, 31).slice(0, 7)) : null}
        />
      </div>
      <section className="min-w-0 pt-6 lg:pt-1.5">
        <div className="mb-2.5 flex min-h-11 items-center justify-between gap-3 px-1">
          <h2 aria-live="polite" className="text-[min(19px,5.3vw)] font-semibold tracking-[-0.02em]">
            {day
              ? `${weekdayName(day)} ${dayAndMonth(day, today)}`
              : count === 0
                ? `No workouts in ${monthName}`
                : `${count} ${count === 1 ? "workout" : "workouts"}`}
          </h2>
          {day && (
            <button
              type="button"
              onClick={() => go(month)}
              className="-mr-1 h-11 shrink-0 rounded-lg px-2 text-[15px] font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              Show all
            </button>
          )}
        </div>
        {day && shown.length === 0 && (
          <p className="px-1 text-muted-foreground">{day === today ? "Nothing yet today" : "Rest day"}</p>
        )}
        {shown.length > 0 && (
          <Group>
            {shown.map((w) => (
              <Row
                key={w.id}
                href={`/history/${w.id}`}
                label={w.name ?? "Workout"}
                detail={[
                  `${weekdayName(w.day)} ${Number(w.day.slice(8))}`,
                  w.seconds > 0 && formatMinutes(w.seconds),
                  w.bests > 0 && `${w.bests} new ${w.bests === 1 ? "best" : "bests"}`,
                ]
                  .filter(Boolean)
                  .join(", ")}
                trailing={w.rating ? <RatingBars value={w.rating} size="small" /> : null}
              />
            ))}
          </Group>
        )}
      </section>
    </div>
  );
}

function Streak({ days, today }: { days: string[]; today: string }) {
  const { current, longest } = weekStreaks(days, today);
  if (current === 0) return null;
  const run = `You've trained ${current}\u00a0${current === 1 ? "week" : "weeks"} in a row.`;
  const compared = longest > current ? ` Your longest run is\u00a0${longest}.` : current > 1 ? " That's your longest run yet." : "";
  return (
    <p className="mt-1.5 px-1 text-[17px] leading-[1.45]">
      {run}
      {compared}
    </p>
  );
}

type CalendarProps = {
  /** "YYYY-MM" */
  month: string;
  /** The month's days with a workout, and its name. */
  days: Map<string, string>;
  selected: string | null;
  today: string;
  onSelect: (day: string) => void;
  onPrevious: (() => void) | null;
  onNext: (() => void) | null;
};

const ARROW =
  "grid size-11 place-items-center rounded-full bg-secondary outline-none transition-colors hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-35 [&_svg]:size-5";

function Calendar({ month, days, selected, today, onSelect, onPrevious, onNext }: CalendarProps) {
  const first = `${month}-01`;
  const length = Number(addDays(`${addDays(first, 31).slice(0, 7)}-01`, -1).slice(8));
  const sameYear = month.slice(0, 4) === today.slice(0, 4);

  return (
    <div className="mt-4 lg:rounded-[22px] lg:bg-card lg:p-5">
      <div className="flex items-center justify-between px-1 pb-3">
        <button type="button" aria-label="Previous month" disabled={!onPrevious} onClick={onPrevious ?? undefined} className={ARROW}>
          <ChevronLeft aria-hidden />
        </button>
        <p aria-live="polite" className="text-[18px] font-semibold tracking-[-0.02em]">
          {written(first, { month: "long", ...(!sameYear && { year: "numeric" }) })}
        </p>
        <button type="button" aria-label="Next month" disabled={!onNext} onClick={onNext ?? undefined} className={ARROW}>
          <ChevronRight aria-hidden />
        </button>
      </div>
      <div className="grid grid-cols-7 text-center">
        {weekDays(today).map((d) => (
          <span key={d} aria-hidden className="pb-1 text-[13px] text-muted-foreground">
            {weekdayName(d)[0]}
          </span>
        ))}
        {Array.from({ length }, (_, i) => {
          const day = addDays(first, i);
          const workout = days.get(day);
          const isSelected = day === selected;
          return (
            <button
              key={day}
              type="button"
              disabled={day > today}
              aria-label={[written(day, { day: "numeric", month: "long" }), workout, day === today && "today"].filter(Boolean).join(", ")}
              aria-pressed={isSelected}
              onClick={() => onSelect(day)}
              style={i === 0 ? { gridColumnStart: ((weekday(first) + 6) % 7) + 1 } : undefined}
              className="group grid h-11 place-items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:text-muted-foreground lg:h-[52px]"
            >
              <span
                className={cn(
                  "grid size-[38px] place-items-center rounded-full text-[15px] font-medium transition-colors lg:size-11",
                  isSelected
                    ? "bg-foreground text-background"
                    : workout
                      ? "bg-primary text-primary-foreground group-hover:brightness-110"
                      : cn("group-enabled:group-hover:bg-raised", day === today && "bg-raised"),
                )}
              >
                {i + 1}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
