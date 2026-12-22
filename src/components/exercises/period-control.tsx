"use client";

import { useState } from "react";
import { ChevronDown } from "lucide-react";

import { BottomSheet } from "@/components/stark/bottom-sheet";
import { Choices } from "@/components/stark/choices";
import { Group, Row } from "@/components/stark/group";
import { Tick } from "@/components/workout/exercise-picker";
import { PERIOD_LABELS, type Period } from "@/lib/workout/progress";
import { useProgressStore } from "@/stores/progress-store";

const PERIODS = Object.keys(PERIOD_LABELS) as Period[];

/** A button that opens the choices. From 1024px, all of them side by side. */
export function PeriodControl() {
  const { period, setPeriod } = useProgressStore();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="hidden w-[380px] whitespace-nowrap lg:block">
        <Choices
          layout="inline"
          label="Period"
          options={PERIODS.map((value) => ({ value, label: PERIOD_LABELS[value] }))}
          value={period}
          onChange={setPeriod}
        />
      </div>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={`Period: ${PERIOD_LABELS[period]}`}
        onClick={() => setOpen(true)}
        className="relative flex h-10 shrink-0 items-center gap-1 rounded-full bg-card pr-2.5 pl-[15px] text-[15px] font-medium outline-none after:absolute after:-inset-y-0.5 after:inset-x-0 hover:bg-raised focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
      >
        {PERIOD_LABELS[period]}
        <ChevronDown aria-hidden className="size-4 text-muted-foreground" />
      </button>
      <BottomSheet open={open} onOpenChange={setOpen} title="Period">
        <Group>
          {PERIODS.map((value) => (
            <Row
              key={value}
              label={PERIOD_LABELS[value]}
              pressed={value === period}
              trailing={value === period ? <Tick on /> : null}
              onClick={() => {
                setPeriod(value);
                setOpen(false);
              }}
            />
          ))}
        </Group>
      </BottomSheet>
    </>
  );
}
