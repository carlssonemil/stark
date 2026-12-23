"use client";

import { useState } from "react";

import { Group, Row } from "@/components/stark/group";
import { PageColumn } from "@/components/stark/page-columns";
import { PageTitle } from "@/components/stark/page-title";
import { AchievementScreen } from "@/components/workout/achievement-screen";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { achievementTitle, describeGoal, type Achievement, type Goal } from "@/lib/workout/achievements";

const TITLE = "mx-1 mt-6 mb-2 text-[15px] text-muted-foreground";

const dateOf = (day: string, options: Intl.DateTimeFormatOptions) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });

/** What's next, and everything you've earned by year. */
export function AchievementsClient({ earned, next }: { earned: Achievement[]; next: Goal[] }) {
  const { weightUnit } = useUserPreferences();
  const [open, setOpen] = useState<Achievement | null>(null);
  const years = Map.groupBy(earned, (a) => a.day.slice(0, 4));

  return (
    <div className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:pt-7">
      <PageColumn width={640}>
        <PageTitle back={{ href: "/profile", label: "Me" }}>Achievements</PageTitle>
        <h2 className={TITLE}>Next</h2>
        <Group>
          <ul>
            {next.map((goal) => {
              const { label, value } = describeGoal(goal, weightUnit);
              return (
                <li
                  key={goal.key}
                  className="relative px-4 pt-3 pb-4 text-[16px] leading-[1.35] not-first:before:absolute not-first:before:inset-x-4 not-first:before:top-0 not-first:before:h-px not-first:before:bg-border"
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 text-balance wrap-break-word">{label}</span>
                    <span className="shrink-0 text-muted-foreground">{value}</span>
                  </div>
                  <div aria-hidden className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-raised">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, (goal.now / goal.goal) * 100)}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </Group>
        {[...years].map(([year, achievements]) => (
          <section key={year}>
            <h2 className={TITLE}>{year}</h2>
            <Group>
              {achievements.map((achievement) => (
                <Row
                  key={achievement.key}
                  label={achievementTitle(achievement, weightUnit)}
                  value={dateOf(achievement.day, { day: "numeric", month: "short" })}
                  onClick={() => setOpen(achievement)}
                />
              ))}
            </Group>
          </section>
        ))}
      </PageColumn>
      {open && (
        <AchievementScreen
          achievement={open}
          label={dateOf(open.day, { day: "numeric", month: "long", year: "numeric" })}
          text={open.story}
          action="Close"
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
