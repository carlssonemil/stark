"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";

import { BottomSheet } from "@/components/stark/bottom-sheet";
import { Group, Row } from "@/components/stark/group";
import { MainButton, MainLink } from "@/components/stark/main-button";
import { StartSheet } from "@/components/workout/start-sheet";
import { useStartWorkout } from "@/components/workout/use-start-workout";
import { joinNames } from "@/lib/format";
import { listStart, type HomeState, type PlannedExercise, type PlannedTemplate, type WeekDay } from "@/lib/home";
import { cn } from "@/lib/utils";

const TEXT_BUTTON =
  "flex min-h-12 w-full items-center justify-center rounded-full font-medium outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:text-muted-foreground";

type HomeViewProps = {
  state: HomeState;
  /** Above the headline: today's date, or something about the workout. */
  detail: string;
  /** Below the headline. Left out when the state says enough. */
  text?: ReactNode;
};

export function HomeView({ state, detail, text }: HomeViewProps) {
  const { starting, start } = useStartWorkout();
  const [sheet, setSheet] = useState<"start" | "exercises" | null>(null);
  const close = (open: boolean) => !open && setSheet(null);
  const planned = state.kind === "planned" ? state.template : null;

  const startPlanned = () => planned && start({ templateId: planned.id });
  const chooseWorkout = () => setSheet("start");

  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col px-5 pt-[calc(28px+env(safe-area-inset-top))] pb-2 lg:max-w-[640px] lg:pb-12">
      <WeekDots week={state.week} />
      <div className="min-h-8 flex-1" />
      <p className="text-muted-foreground">{detail}</p>
      <Headline>{headline(state)}</Headline>
      <div className="text-[17px] leading-[1.45] text-pretty">{text ?? <Explanation state={state} />}</div>

      {state.kind === "planned" && (
        <>
          <button
            type="button"
            aria-haspopup="dialog"
            onClick={() => setSheet("exercises")}
            className="-ml-1 flex min-h-11 items-center gap-1 self-start rounded-lg px-1 font-medium outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            See all exercises
            <ChevronRight aria-hidden className="size-[18px] text-muted-foreground" />
          </button>
          <div className="mt-2.5">
            <MainButton pending={starting === state.template.id} disabled={starting !== null} onClick={startPlanned}>
              Start workout
            </MainButton>
          </div>
          <button type="button" aria-haspopup="dialog" disabled={starting !== null} onClick={chooseWorkout} className={cn(TEXT_BUTTON, "mt-1.5")}>
            Do something else
          </button>
        </>
      )}
      {state.kind === "active" && (
        <div className="mt-6 mb-4">
          <MainLink href={`/workout/${state.session.id}`}>Continue workout</MainLink>
        </div>
      )}
      {state.kind === "done" && (
        <div className="mt-6">
          <MainLink tone="grey" href={`/workout/summary/${state.session.id}`}>
            See summary
          </MainLink>
          <button type="button" aria-haspopup="dialog" onClick={chooseWorkout} className={cn(TEXT_BUTTON, "mt-1.5")}>
            Start another workout
          </button>
        </div>
      )}
      {state.kind === "rest" && (
        <MainButton tone="grey" aria-haspopup="dialog" className="mt-6 mb-4" onClick={chooseWorkout}>
          Start a workout anyway
        </MainButton>
      )}
      {(state.kind === "unplanned" || state.kind === "no-templates") && (
        <>
          <MainButton
            className="mt-6"
            pending={starting === "empty" && sheet === null}
            // Without templates there's nothing to choose from.
            onClick={() => (state.kind === "no-templates" ? start("empty") : chooseWorkout())}
          >
            Start workout
          </MainButton>
          <Link href="/planner" className={cn(TEXT_BUTTON, "mt-1.5")}>
            Plan your week
          </Link>
        </>
      )}
      {/* A thumb reaches the bottom of a phone best, but on a laptop the middle looks better */}
      <div className="hidden flex-1 lg:block" />

      <StartSheet
        open={sheet === "start"}
        onOpenChange={close}
        plannedId={planned?.id ?? null}
        starting={starting}
        onStart={start}
      />
      {planned && (
        <BottomSheet
          open={sheet === "exercises"}
          onOpenChange={close}
          title={planned.name}
          aside={countSets(planned)}
        >
          <Group className="mb-3.5">
            {groups(planned.exercises).map((members, i) => (
              <Row key={i} label={joinNames(members.map((m) => m.name))} detail={describeGroup(members)} />
            ))}
          </Group>
          <MainButton pending={starting === planned.id} disabled={starting !== null} onClick={startPlanned}>
            Start workout
          </MainButton>
        </BottomSheet>
      )}
    </div>
  );
}

function headline(state: HomeState): string {
  switch (state.kind) {
    case "active":
      return state.session.name ?? "Workout";
    case "done":
      return "Done";
    case "planned":
      return state.template.name;
    case "rest":
      return "Rest";
    default:
      return "What are you training?";
  }
}

function Headline({ children }: { children: string }) {
  const size =
    children.length < 6 ? "text-[min(96px,25vw)]"
    : children.length < 10 ? "text-[min(64px,16.5vw)]"
    : children.length < 30 ? "text-[min(50px,13vw)]"
    : "text-[min(36px,9.6vw)]";
  return (
    <h1 className={cn("mt-1 mb-3.5 font-semibold tracking-[-0.06em] text-balance wrap-anywhere", children.length < 10 ? "-ml-1" : "-ml-px", size, "leading-[0.98]")}>
      {children}
    </h1>
  );
}

function Explanation({ state }: { state: HomeState }) {
  switch (state.kind) {
    case "planned":
      return listStart(state.template.exercises.map((e) => e.name));
    case "rest":
      return `Nothing planned today. ${state.next.name} is next, ${state.next.when}.`;
    case "unplanned":
      return "Pick a template or start empty. Plan your week and the day's workout shows up here.";
    case "no-templates":
      return "Pick a few exercises and go. Plan your week and the day's workout shows up here.";
    default:
      return null;
  }
}

/** Supersets as one. */
function groups(exercises: PlannedExercise[]): PlannedExercise[][] {
  const found = new Map<string, PlannedExercise[]>();
  exercises.forEach((e, i) => {
    const key = e.supersetGroup === null ? `${i}` : `superset ${e.supersetGroup}`;
    found.set(key, [...(found.get(key) ?? []), e]);
  });
  return [...found.values()];
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const countSets = ({ exercises }: PlannedTemplate) => plural(exercises.reduce((sum, e) => sum + e.sets, 0), "set");
const describeGroup = (members: PlannedExercise[]) =>
  members.length > 1
    ? `Superset, ${plural(Math.max(...members.map((m) => m.sets)), "round")}`
    : plural(members[0].sets, "set");

const DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

/** This week: red is done, a ring is planned and a small dot is a day off. */
function WeekDots({ week }: { week: WeekDay[] }) {
  const named = (state: WeekDay["state"]) => DAY_NAMES.filter((_, i) => week[i].state === state).join(", ") || "none";
  return (
    <div role="img" aria-label={`This week. Trained: ${named("done")}. Planned: ${named("planned")}.`} className="flex justify-between">
      {week.map(({ day, state, isToday }, i) => (
        <span
          key={day}
          className={cn(
            "flex w-9 flex-col items-center gap-[9px] text-[14px] text-muted-foreground",
            isToday && "font-semibold text-foreground",
          )}
        >
          <span className="grid size-3 place-items-center">
            <span
              className={cn(
                "rounded-full",
                state === "done" && "size-3 bg-primary",
                state === "planned" && "size-3 border-2 border-current",
                state === "rest" && "size-1 bg-current",
              )}
            />
          </span>
          {DAY_NAMES[i][0]}
        </span>
      ))}
    </div>
  );
}
