"use client";

import { useEffect, useState } from "react";

import { MainButton } from "@/components/stark/main-button";
import { NumberStepper } from "@/components/stark/number-stepper";
import { formatClock, parseClock } from "@/lib/format";
import type { StepViewProps } from "./set-view";
import { StepLayout } from "./step-layout";

const DEFAULT_GOAL = 60;

const secondsSince = (start: number) => Math.max(0, Math.floor((Date.now() - start) / 1000));

/** Counts from the time it was started, so a locked phone doesn't stop it. */
function Stopwatch({ startedAt }: { startedAt: number }) {
  const [seconds, setSeconds] = useState(() => secondsSince(startedAt));

  useEffect(() => {
    const interval = setInterval(() => setSeconds(secondsSince(startedAt)), 250);
    return () => clearInterval(interval);
  }, [startedAt]);

  return (
    <p
      role="timer"
      aria-label="Time held"
      className="text-center text-[min(104px,28vw)] leading-[110px] font-semibold tracking-[-0.06em]"
    >
      {formatClock(seconds)}
    </p>
  );
}

type TimedViewProps = Omit<StepViewProps, "exercise" | "onFinish"> & {
  /** When the stopwatch was started, or null. */
  runningSince: number | null;
  onStart: () => void;
  onStop: (seconds: number) => void;
};

export function TimedView({ set, note, action, runningSince, onChange, onStart, onStop }: TimedViewProps) {
  const goal = set.durationSeconds || DEFAULT_GOAL;

  if (runningSince !== null)
    return (
      <StepLayout button={<MainButton onClick={() => onStop(Math.max(1, secondsSince(runningSince)))}>Stop</MainButton>}>
        <Stopwatch startedAt={runningSince} />
        <p className="text-center text-muted-foreground">Goal {formatClock(goal)}</p>
      </StepLayout>
    );

  return (
    <StepLayout note={note} button={<MainButton onClick={onStart}>{action ?? "Start"}</MainButton>}>
      <NumberStepper
        label="time"
        unit={set.completed ? "time" : "goal"}
        value={goal}
        step={5}
        min={5}
        format={formatClock}
        parse={(text) => parseClock(text, "seconds")}
        onChange={(seconds) => onChange({ durationSeconds: Math.round(seconds) })}
      />
    </StepLayout>
  );
}
