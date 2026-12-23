"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { MainButton } from "@/components/stark/main-button";
import { SegmentBar } from "@/components/stark/segment-bar";
import { AchievementScreen } from "@/components/workout/achievement-screen";
import { NewBests } from "@/components/workout/new-bests";
import { TemplateQuestion } from "@/components/workout/template-question";
import { WorkoutDetails, WorkoutTotals } from "@/components/workout/workout-details";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { cn } from "@/lib/utils";
import type { earnedIn } from "@/lib/workout/achievements";
import { workoutSegments, workoutVolume, type WorkoutDetail } from "@/lib/workout/fetch-workout";
import { summaryHeadline,summaryText, type Best } from "@/lib/workout/summary";

type SummaryClientProps = {
  workout: WorkoutDetail;
  date: string;
  bests: Best[];
  isFirst: boolean;
  previousVolume: number | null;
  /** How the workout differed from its template. Set when that should be asked about. */
  change: string | null;
  skipped: string[];
  /** Shown before the summary, right after the workout. */
  earned: ReturnType<typeof earnedIn>;
};

export function SummaryClient({
  workout,
  date,
  bests,
  isFirst,
  previousVolume,
  change,
  skipped,
  earned,
}: SummaryClientProps) {
  const router = useRouter();
  const units = useUserPreferences();
  const [showEarned, setShowEarned] = useState(true);
  const volume = workoutVolume(workout);
  const headline = summaryHeadline({
    name: workout.name ?? "Workout", records: bests, isFirst, volume, previousVolume, unit: units.weightUnit,
  });

  // On its own, so the summary's animations wait until you see them
  if (earned && showEarned)
    return (
      <AchievementScreen
        achievement={earned.achievement}
        label="New achievement"
        text={earned.text}
        action="Continue"
        onClose={() => {
          setShowEarned(false);
          // A reload shouldn't show it again.
          const url = new URL(window.location.href);
          url.searchParams.delete("new");
          window.history.replaceState(null, "", url);
        }}
      />
    );

  return (
    <div className="list-page flex h-full flex-col bg-background">
      <main className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-4 pt-[calc(24px+env(safe-area-inset-top))] pb-8">
        <div className="px-1">
          <SegmentBar label="What you finished" segments={workoutSegments(workout)} />
          <p className="mt-[22px] text-muted-foreground">{date}</p>
          <h1
            className={cn(
              "mt-1.5 mb-3.5 font-semibold tracking-[-0.05em] wrap-break-word",
              headline.length < 12
                ? "text-[min(58px,16vw)]"
                : headline.length < 40
                  ? "text-[min(44px,12vw)]"
                  : "text-[min(34px,9.4vw)]",
              // Last, because a text size after it would remove it
              "leading-[1.04]",
            )}
          >
            {headline}
          </h1>
          <p className="text-[17px] leading-[1.45]">
            {summaryText({ workout, bests, isFirst, volume, previousVolume, units })}
          </p>
        </div>
        <WorkoutTotals workout={workout} />

        {!isFirst && bests.length > 0 && <NewBests bests={bests} celebrate />}

        {change && workout.templateId && workout.name && (
          <TemplateQuestion
            templateId={workout.templateId}
            templateName={workout.name}
            sessionId={workout.id}
            change={change}
            skipped={skipped}
          />
        )}

        <WorkoutDetails workout={workout} rateHref={`/workout/rate/${workout.id}?from=summary`} />
      </main>
      <div className="px-4 pt-3 pb-6">
        <MainButton
          onClick={() => {
            router.replace("/");
            router.refresh();
          }}
        >
          Done
        </MainButton>
      </div>
    </div>
  );
}
