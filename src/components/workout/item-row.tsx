"use client";

import { Row } from "@/components/stark/group";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { formatClock } from "@/lib/format";
import { describeItem } from "@/lib/workout/describe";
import { nextStep, type WorkoutItem } from "@/lib/workout/items";
import { Tick } from "./exercise-picker";

type ItemRowProps = {
  item: WorkoutItem;
  /** Seconds of rest left, if this is the one resting. */
  resting: number | null;
  isCurrent?: boolean;
  onClick: () => void;
};

/** An exercise or superset in a list. */
export function ItemRow({ item, resting, isCurrent, onClick }: ItemRowProps) {
  const units = useUserPreferences();
  const status = () => {
    if (nextStep(item) === null)
      return (
        <>
          <span className="sr-only">Done</span>
          <Tick on />
        </>
      );
    if (resting !== null)
      return (
        <span className="rounded-full bg-foreground px-2.5 py-1 text-[13px] font-semibold text-background">
          Rest {formatClock(resting)}
        </span>
      );
    if (isCurrent) return <span className="font-semibold text-foreground">Now</span>;
    return item.done > 0 ? `${item.done} of ${item.total}` : null;
  };
  return <Row label={item.name} detail={describeItem(item, units)} trailing={status()} onClick={onClick} />;
}
