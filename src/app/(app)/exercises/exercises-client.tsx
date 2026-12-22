"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search } from "lucide-react";

import { MuscleFilter } from "@/components/exercises/muscle-filter";
import { NewExerciseForm } from "@/components/exercises/new-exercise-form";
import { ProgressRow } from "@/components/exercises/progress-row";
import { BottomSheet } from "@/components/stark/bottom-sheet";
import { Group, Row } from "@/components/stark/group";
import { PageColumn } from "@/components/stark/page-columns";
import { PageTitle } from "@/components/stark/page-title";
import { orderExercises, type PickedExercise } from "@/lib/exercise-order";
import { exerciseName, labelOf } from "@/lib/format";
import { useExerciseList } from "@/components/exercises/use-exercise-list";
import type { ExerciseProgress } from "@/lib/workout/load-progress";
import { useProgressStore } from "@/stores/progress-store";

const TITLE = "mx-1 mt-6 mb-2.5 text-[19px] font-semibold tracking-[-0.02em]";

type ExercisesClientProps = {
  all: PickedExercise[];
  done: ExerciseProgress[];
  /** Ids, the ones in the most workouts first. */
  mostDone: string[];
  today: string;
};

export function ExercisesClient({ all, done, mostDone, today }: ExercisesClientProps) {
  useExerciseList("/exercises", "Exercises");
  const router = useRouter();
  const period = useProgressStore((s) => s.period);
  const [query, setQuery] = useState("");
  const [muscle, setMuscle] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // The most done one gets the highest number.
  const counts = Object.fromEntries(mostDone.map((id, i) => [id, mostDone.length - i]));
  const shown = orderExercises(
    all.filter((e) => muscle === null || e.muscle_group === muscle),
    counts,
    { query },
  );
  const progress = new Map(done.map((e) => [e.id, e]));
  const tried = shown.flatMap((e) => progress.get(e.id) ?? []);
  const untried = shown.filter((e) => !progress.has(e.id));

  return (
    <div className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:pt-7">
      <PageColumn width={640}>
        <PageTitle back={{ href: "/stats", label: "Progress" }}>Exercises</PageTitle>
        <label className="mt-3.5 mb-2 flex h-12 items-center gap-2.5 rounded-[16px] bg-card px-3.5 text-muted-foreground focus-within:ring-2 focus-within:ring-ring focus-within:ring-inset">
          <Search aria-hidden className="size-5 shrink-0" />
          <input
            type="text"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            placeholder="Search exercises"
            aria-label="Search exercises"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-foreground outline-none placeholder:text-muted-foreground"
          />
        </label>
        <MuscleFilter muscles={all.map((e) => e.muscle_group)} value={muscle} onChange={setMuscle} />

        {tried.length > 0 && (
          <>
            <h2 className={TITLE}>You&apos;ve done these</h2>
            <Group>
              {tried.map((e) => (
                <ProgressRow key={e.id} exercise={e} period={period} today={today} />
              ))}
            </Group>
          </>
        )}
        {untried.length > 0 && (
          <>
            <h2 className={TITLE}>Not tried yet</h2>
            <Group>
              {untried.map((e) => (
                <Row
                  key={e.id}
                  href={`/exercises/${e.id}`}
                  label={exerciseName(e.name)}
                  detail={`${labelOf(e.muscle_group)}, ${labelOf(e.equipment).toLowerCase()}`}
                />
              ))}
            </Group>
          </>
        )}
        {shown.length === 0 && (
          <p className="px-1 pt-6 text-[19px] font-semibold tracking-[-0.02em] text-pretty">
            {query.trim() ? `No exercise matches “${query.trim()}”` : "No exercises here yet"}
          </p>
        )}
        <Group className="mt-6">
          <Row
            label={<span className="font-medium">Create new exercise</span>}
            onClick={() => setCreating(true)}
            trailing={<Plus aria-hidden className="size-5" />}
          />
        </Group>
      </PageColumn>
      <BottomSheet full open={creating} onOpenChange={setCreating} title="New exercise">
        <NewExerciseForm initialName={query.trim()} onSaved={({ id }) => router.push(`/exercises/${id}`)} />
      </BottomSheet>
    </div>
  );
}
