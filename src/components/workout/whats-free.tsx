"use client";

import { Group } from "@/components/stark/group";
import { MainButton } from "@/components/stark/main-button";
import { midSentence } from "@/lib/format";
import { nextStep, suggestNext, type FinishedSet, type WorkoutItem } from "@/lib/workout/items";
import { ItemRow } from "./item-row";
import { RepsLeft } from "./reps-left";
import { StepLayout } from "./step-layout";

type WhatsFreeProps = {
  items: WorkoutItem[];
  /** The item that was just finished. */
  currentKey: string;
  finished: FinishedSet[];
  rest: { key: string; remaining: number } | null;
  onRepsLeft: (finished: FinishedSet, repsLeft: number | null) => void;
  onGo: (item: WorkoutItem) => void;
  onEnd: () => void;
};

/** After an exercise's last set: what to do next depends on what's free in the gym. */
export function WhatsFree({ items, currentKey, finished, rest, onRepsLeft, onGo, onEnd }: WhatsFreeProps) {
  const suggestion = suggestNext(items, currentKey);
  const repsLeft = <RepsLeft sets={finished} onChange={onRepsLeft} />;

  if (!suggestion)
    return (
      <StepLayout button={<MainButton onClick={onEnd}>End workout</MainButton>}>
        <div className="flex flex-1 flex-col justify-center">
          <h1 className="text-[min(46px,13vw)] leading-[1.05] font-semibold tracking-[-0.05em]">
            That&apos;s every exercise done.
          </h1>
        </div>
        {repsLeft}
      </StepLayout>
    );

  return (
    <>
      {/* Only the list scrolls, so the button is always there. The padding leaves room for focus rings. */}
      <div className="no-scrollbar -mx-1 mb-3 min-h-0 flex-1 overflow-y-auto px-1 pt-3 pb-1">
        {repsLeft}
        <h1 className="mt-6 mb-3 text-[30px] leading-[1.12] font-semibold tracking-[-0.045em]">What&apos;s free?</h1>
        <Group className="bg-secondary">
          {items
            .filter((i) => nextStep(i) !== null)
            .map((i) => (
              <ItemRow
                key={i.key}
                item={i}
                resting={rest?.key === i.key ? rest.remaining : null}
                onClick={() => onGo(i)}
              />
            ))}
        </Group>
      </div>
      <MainButton className="text-[17px] text-balance" onClick={() => onGo(suggestion)}>
        Start {midSentence(suggestion.name)}
      </MainButton>
    </>
  );
}
