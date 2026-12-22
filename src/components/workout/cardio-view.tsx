"use client";

import { MainButton } from "@/components/stark/main-button";
import { NumberStepper } from "@/components/stark/number-stepper";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { formatClock, parseClock } from "@/lib/format";
import { metersToUnit, unitToMeters } from "@/lib/utils";
import type { StepViewProps } from "./set-view";
import { StepLayout } from "./step-layout";

export function CardioView({ set, note, action = "Finish", onChange, onFinish }: Omit<StepViewProps, "exercise">) {
  const { distanceUnit } = useUserPreferences();
  const time = set.durationSeconds ?? 0;
  return (
    <StepLayout
      note={time > 0 ? note : <p>Add your time to finish</p>}
      button={
        <MainButton disabled={time <= 0} onClick={onFinish}>
          {action}
        </MainButton>
      }
    >
      <NumberStepper
        label="time"
        unit="time"
        value={time}
        step={60}
        min={0}
        format={formatClock}
        parse={(text) => parseClock(text, "minutes")}
        onChange={(seconds) => onChange({ durationSeconds: Math.round(seconds) })}
      />
      <div className="h-5" />
      <NumberStepper
        size="small"
        label="distance"
        unit={distanceUnit}
        value={Math.round(metersToUnit(set.distance ?? 0, distanceUnit) * 100) / 100}
        step={0.1}
        min={0}
        onChange={(distance) => onChange({ distance: unitToMeters(distance, distanceUnit) })}
      />
      <div className="h-3.5" />
      <NumberStepper
        size="small"
        label="incline"
        unit="% incline"
        value={set.incline ?? 0}
        step={0.5}
        min={0}
        onChange={(incline) => onChange({ incline })}
      />
    </StepLayout>
  );
}
