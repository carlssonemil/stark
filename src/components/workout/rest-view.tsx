"use client";

import { MainButton } from "@/components/stark/main-button";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { formatClock } from "@/lib/format";
import { describeSet } from "@/lib/workout/describe";
import type { FinishedSet, Step } from "@/lib/workout/items";
import { RepsLeft } from "./reps-left";
import { StepLayout } from "./step-layout";

const STEP_SECONDS = 30;

type RestViewProps = {
  remaining: number;
  next: Step;
  /** The round that was just finished. */
  finished: FinishedSet[];
  onAddTime: (seconds: number) => void;
  onRepsLeft: (finished: FinishedSet, repsLeft: number | null) => void;
  onUndo: (finished: FinishedSet) => void;
  onStart: () => void;
};

export function RestView({ remaining, next, finished, onAddTime, onRepsLeft, onUndo, onStart }: RestViewProps) {
  const units = useUserPreferences();
  const last = finished.at(-1);
  const upNext = describeSet(next.exercise.trackingType, next.set, units);

  const step = (seconds: number) => (
    <button
      type="button"
      aria-label={`${STEP_SECONDS} seconds ${seconds < 0 ? "less" : "more"}`}
      onClick={() => onAddTime(seconds)}
      className="size-[58px] shrink-0 rounded-full bg-secondary font-semibold outline-none transition-colors hover:bg-raised active:bg-raised focus-visible:ring-2 focus-visible:ring-ring"
    >
      {seconds < 0 ? "−" : "+"}
      {STEP_SECONDS}
    </button>
  );

  return (
    <StepLayout
      note={
        last && (
          <button
            type="button"
            onClick={() => onUndo(last)}
            className="min-h-11 rounded-lg px-2 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
          >
            {describeSet(last.exercise.trackingType, last.set, units) || "Set"} saved.{" "}
            <b className="font-semibold text-foreground">Undo</b>
          </button>
        )
      }
      button={<MainButton onClick={onStart}>Start {upNext || "next set"}</MainButton>}
    >
      <div className="flex flex-1 flex-col justify-center">
        <p className="mb-1.5 text-center text-muted-foreground">Rest</p>
        <div className="flex items-center justify-between gap-2.5">
          {step(-STEP_SECONDS)}
          <p
            role="timer"
            aria-label="Rest left"
            className="min-w-0 text-[min(72px,19vw)] leading-[74px] font-semibold tracking-[-0.06em]"
          >
            {formatClock(remaining)}
          </p>
          {step(STEP_SECONDS)}
        </div>
      </div>
      <RepsLeft sets={finished} onChange={onRepsLeft} />
      <div className="flex-1" />
    </StepLayout>
  );
}
