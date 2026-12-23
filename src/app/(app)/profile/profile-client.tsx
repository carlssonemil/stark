"use client";

import { useState } from "react";

import { BodyMap } from "@/components/stark/body-map";
import { Group, Row } from "@/components/stark/group";
import { MainButton } from "@/components/stark/main-button";
import { PageColumns } from "@/components/stark/page-columns";
import { PageTitle } from "@/components/stark/page-title";
import { TrendChart } from "@/components/stark/trend-chart";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { describeChange, weightPoints, type WeightLog } from "@/lib/body-weight";
import { dayAndMonth } from "@/lib/dates";
import { formatWeight } from "@/lib/format";
import { useKeptScroll } from "@/lib/kept-scroll";
import type { RecoveryEntry } from "@/lib/workout/muscle-recovery";
import { recoverySentence } from "@/lib/workout/recovery-text";
import { WeightSheet } from "./weight-sheet";

type ProfileClientProps = {
  /** Newest first. */
  logs: WeightLog[];
  recovery: RecoveryEntry[];
  timeZone: string;
  today: string;
};

const TITLE = "mx-1 mb-2.5 text-[19px] font-semibold tracking-[-0.02em]";

export function ProfileClient({ logs, recovery, timeZone, today }: ProfileClientProps) {
  useKeptScroll("/profile");
  const { weightUnit } = useUserPreferences();
  const [logging, setLogging] = useState(false);
  const points = weightPoints(logs, timeZone, today);
  const day = (d: string) => (d === today ? "Today" : dayAndMonth(d, today));

  return (
    <div className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:px-8 lg:pt-7">
      <PageTitle>Me</PageTitle>
      <div className="mt-5">
        <PageColumns
          left={
            <section>
              <h2 className={TITLE}>Recovery</h2>
              <p className="mx-1 mb-5 text-[min(30px,8vw)] font-semibold tracking-[-0.04em] leading-[1.12]">
                {recoverySentence(recovery)}
              </p>
              <BodyMap entries={recovery} />
              <p className="mt-4 text-center text-[14px] text-muted-foreground">The stronger the red, the more tired</p>
            </section>
          }
          right={
            <section>
              <h2 className={`${TITLE} mt-8 lg:mt-0`}>Body weight</h2>
              {points.length > 0 && (
                <>
                  <p className="mx-1 text-[46px] font-semibold tracking-[-0.05em] leading-[1.05]">
                    {formatWeight(points[points.length - 1].value, weightUnit)}
                  </p>
                  <p className="mx-1 mt-1 text-muted-foreground">{describeChange(points, weightUnit, today)}</p>
                </>
              )}
              {points.length > 1 && (
                <>
                  <TrendChart
                    className="mt-5"
                    label="Body weight"
                    points={points}
                    format={(value) => formatWeight(value, weightUnit)}
                    height={110}
                    today={today}
                  />
                  <p className="mx-1 mt-1.5 flex justify-between text-[13px] text-muted-foreground">
                    <span>{day(points[0].day)}</span>
                    <span>{day(points[points.length - 1].day)}</span>
                  </p>
                </>
              )}
              <MainButton tone="grey" className={points.length > 0 ? "mt-4" : ""} onClick={() => setLogging(true)}>
                Log weight
              </MainButton>
              <Group className="mt-3.5">
                {logs.length > 0 && <Row label="All entries" href="/profile/weight" />}
                <Row label="Achievements" href="/profile/achievements" />
                <Row label="Settings" href="/profile/settings" />
              </Group>
            </section>
          }
        />
      </div>
      <WeightSheet open={logging} onOpenChange={setLogging} latest={logs[0]?.weight} timeZone={timeZone} today={today} />
    </div>
  );
}
