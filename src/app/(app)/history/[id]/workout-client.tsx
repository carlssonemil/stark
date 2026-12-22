"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { ConfirmSheet } from "@/components/stark/confirm-sheet";
import { Group, Row } from "@/components/stark/group";
import { PageColumn } from "@/components/stark/page-columns";
import { BackLink } from "@/components/stark/page-title";
import { NewBests } from "@/components/workout/new-bests";
import { WorkoutDetails, WorkoutTotals } from "@/components/workout/workout-details";
import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import { cn } from "@/lib/utils";
import type { WorkoutDetail } from "@/lib/workout/fetch-workout";
import { deleteWorkout } from "@/lib/workout/save-workout";
import type { Best } from "@/lib/workout/summary";
import { useHistoryStore } from "@/stores/history-store";

type WorkoutClientProps = {
  workout: WorkoutDetail;
  date: string;
  /** "YYYY-MM" */
  month: string;
  bests: Best[];
};

export function WorkoutClient({ workout, date, month, bests }: WorkoutClientProps) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const back = useHistoryStore((s) => s.href) ?? `/history?month=${month}`;
  const name = workout.name ?? "Workout";

  const remove = async () => {
    const user = await getCurrentUser();
    if (!user) throw new Error("Can't delete a workout without a login");
    await deleteWorkout(workout, user.id, createClient());
    router.replace(back);
  };

  return (
    <div className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:pt-7">
      <PageColumn width={640}>
        <div className="px-1">
          <BackLink href={back} label="History" />
          <p className="mt-1.5 text-muted-foreground">{date}</p>
          <h1
            className={cn(
              "mt-1 font-semibold tracking-[-0.05em] wrap-break-word",
              name.length < 12 ? "text-[min(58px,16vw)]" : "text-[min(40px,11vw)]",
              "leading-[1.04]",
            )}
          >
            {name}
          </h1>
        </div>
        <WorkoutTotals workout={workout} />
        {bests.length > 0 && <NewBests bests={bests} />}
        <WorkoutDetails workout={workout} rateHref={`/workout/rate/${workout.id}?from=history`} />
        <Group className="mt-7">
          <Row label="Edit workout" href={`/history/${workout.id}/edit`} />
          <Row label="Delete workout" tone="delete" onClick={() => setDeleting(true)} />
        </Group>
      </PageColumn>
      <ConfirmSheet
        open={deleting}
        onOpenChange={setDeleting}
        title="Delete this workout?"
        description="Its sets are deleted, and your bests are worked out again without it."
        keepLabel="Keep workout"
        deleteLabel="Delete workout"
        onConfirm={remove}
      />
    </div>
  );
}
