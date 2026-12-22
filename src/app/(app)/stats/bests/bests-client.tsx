"use client";

import { useState } from "react";

import { BestRow, latestBests } from "@/components/exercises/bests";
import { MuscleFilter } from "@/components/exercises/muscle-filter";
import { Group } from "@/components/stark/group";
import { PageColumn } from "@/components/stark/page-columns";
import { PageTitle } from "@/components/stark/page-title";
import { useExerciseList } from "@/components/exercises/use-exercise-list";
import type { ExerciseProgress } from "@/lib/workout/load-progress";

export function BestsClient({ exercises, today }: { exercises: ExerciseProgress[]; today: string }) {
  useExerciseList("/stats/bests", "Bests");
  const [muscle, setMuscle] = useState<string | null>(null);
  const all = latestBests(exercises);
  const bests = all.filter((b) => muscle === null || b.exercise.muscle === muscle);
  return (
    <div className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:pt-7">
      <PageColumn width={640}>
        <PageTitle back={{ href: "/stats", label: "Progress" }}>Bests</PageTitle>
        {all.length === 0 ? (
          <p className="mt-3 px-1 text-[17px] leading-[1.45] text-pretty">Beat what you did the first time, and it shows up here.</p>
        ) : (
          <>
            <div className="mt-3.5 mb-3">
              <MuscleFilter muscles={all.map((b) => b.exercise.muscle)} value={muscle} onChange={setMuscle} />
            </div>
            <Group>
              {bests.map((b) => (
                <BestRow key={`${b.exercise.id} ${b.best.kind}`} {...b} today={today} />
              ))}
            </Group>
          </>
        )}
      </PageColumn>
    </div>
  );
}
