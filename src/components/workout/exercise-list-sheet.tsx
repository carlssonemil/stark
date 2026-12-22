"use client";

import { BottomSheet } from "@/components/stark/bottom-sheet";
import { Group, Row } from "@/components/stark/group";
import { nextStep, workingSets, type WorkoutItem } from "@/lib/workout/items";
import { useWorkoutStore } from "@/stores/workout-store";
import { ItemRow } from "./item-row";

type ExerciseListSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: WorkoutItem[];
  currentKey: string;
  rest: { key: string; remaining: number } | null;
  onGo: (item: WorkoutItem) => void;
  onAdd: () => void;
  onEnd: () => void;
};

export function ExerciseListSheet({
  open,
  onOpenChange,
  items,
  currentKey,
  rest,
  onGo,
  onAdd,
  onEnd,
}: ExerciseListSheetProps) {
  const name = useWorkoutStore((s) => s.templateName);
  const sets = items.flatMap((i) => i.members).flatMap(workingSets);
  const left = items.filter((i) => nextStep(i) !== null);
  const done = items.filter((i) => nextStep(i) === null);

  const rows = (list: WorkoutItem[]) => (
    <Group>
      {list.map((item) => (
        <ItemRow
          key={item.key}
          item={item}
          isCurrent={item.key === currentKey}
          resting={rest?.key === item.key ? rest.remaining : null}
          onClick={() => onGo(item)}
        />
      ))}
    </Group>
  );

  return (
    <BottomSheet
      open={open}
      onOpenChange={onOpenChange}
      title={name ?? "Workout"}
      aside={`${sets.filter((s) => s.completed).length} of ${sets.length} sets`}
    >
      {left.length > 0 && rows(left)}
      {done.length > 0 && (
        <>
          <h2 className="mx-1 mt-5 mb-2 font-semibold">Done</h2>
          {rows(done)}
        </>
      )}
      <Group className="mt-3.5">
        <Row label="Add exercise" onClick={onAdd} />
        <Row label="End workout" onClick={onEnd} />
      </Group>
    </BottomSheet>
  );
}
