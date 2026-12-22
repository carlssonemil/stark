"use client";

import Link from "next/link";
import { useState } from "react";
import { ChevronsUpDown, Plus } from "lucide-react";
import { toast } from "sonner";

import { BottomSheet } from "@/components/stark/bottom-sheet";
import { Group, Row } from "@/components/stark/group";
import { MainLink } from "@/components/stark/main-button";
import { PageColumns } from "@/components/stark/page-columns";
import { PageTitle } from "@/components/stark/page-title";
import { Tick } from "@/components/workout/exercise-picker";
import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import { labelOf } from "@/lib/format";
import { useKeptScroll } from "@/lib/kept-scroll";
import { cn } from "@/lib/utils";
import { tiredHint } from "@/lib/workout/recovery-text";

export type PlanTemplate = {
  id: string;
  name: string;
  /** How many. */
  exercises: number;
  /** Most trained first. */
  muscles: string[];
};

type PlannerClientProps = {
  templates: PlanTemplate[];
  /** Template ids by weekday, 0 being Sunday. */
  schedule: Record<number, string | null>;
  /** The muscles that may still be tired, by weekday. */
  tired: Record<number, string[]>;
  today: number;
};

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const and = new Intl.ListFormat("en-GB", { type: "conjunction" });

async function saveDay(day: number, templateId: string | null) {
  const user = await getCurrentUser();
  if (!user) throw new Error("Can't change the week without a login");
  const table = createClient().from("weekly_schedule");
  if (templateId)
    await table
      .upsert({ user_id: user.id, day_of_week: day, template_id: templateId }, { onConflict: "user_id,day_of_week" })
      .throwOnError();
  else await table.delete().eq("user_id", user.id).eq("day_of_week", day).throwOnError();
}

function describe({ exercises, muscles }: PlanTemplate): string {
  const trained = and.format(muscles.slice(0, 3).map((m) => labelOf(m).toLowerCase()));
  return [`${exercises}\u00a0${exercises === 1 ? "exercise" : "exercises"}`, trained].filter(Boolean).join(", ");
}

export function PlannerClient(props: PlannerClientProps) {
  if (props.templates.length === 0) return <NothingYet />;
  return <Week {...props} />;
}

function NothingYet() {
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-1 flex-col justify-center gap-3.5 px-5 py-10">
      <h1 className="text-[min(46px,12vw)] font-semibold tracking-[-0.05em] leading-[1.05]">Plan your week once</h1>
      <p className="mb-3 text-[17px] leading-[1.45]">
        Pick workouts for the days you train. Each one is waiting on Home when the day comes.
      </p>
      <MainLink href="/planner/ready-made">Browse ready-made</MainLink>
      <Link
        href="/planner/template/new"
        className="flex min-h-12 items-center justify-center rounded-full font-medium outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        Make my own
      </Link>
    </div>
  );
}

function Week({ templates, schedule: saved, tired, today }: PlannerClientProps) {
  useKeptScroll("/planner");
  const [schedule, setSchedule] = useState(saved);
  const [day, setDay] = useState<number | null>(null);
  // Stays while the sheet closes
  const [lastDay, setLastDay] = useState(today);

  const change = async (templateId: string | null) => {
    if (day === null) return;
    setDay(null);
    const before = schedule[day] ?? null;
    if (before === templateId) return;
    setSchedule((s) => ({ ...s, [day]: templateId }));
    try {
      await saveDay(day, templateId);
    } catch {
      setSchedule((s) => (s[day] === templateId ? { ...s, [day]: before } : s));
      toast.error(`Couldn't change ${DAYS[day]}. Check your connection and try again.`);
    }
  };

  const week = (
    <>
      <PageTitle detail="Repeats every week">Plan</PageTitle>
      <Group className="mt-4">
        {WEEK.map((d) => {
          const template = templates.find((t) => t.id === schedule[d]);
          return (
            <Row
              key={d}
              onClick={() => {
                setDay(d);
                setLastDay(d);
              }}
              label={
                <span className="flex">
                  <span className={cn("w-[104px] shrink-0", d === today ? "font-semibold" : "text-muted-foreground")}>{DAYS[d]}</span>
                  {template ? (
                    <b className="min-w-0 font-semibold wrap-break-word">{template.name}</b>
                  ) : (
                    <span className="text-muted-foreground">Rest</span>
                  )}
                </span>
              }
              trailing={
                <>
                  {d === today && (
                    <span className="rounded-full bg-foreground px-2.5 py-1 text-[13px] font-semibold text-background">Today</span>
                  )}
                  <ChevronsUpDown aria-hidden className="size-[15px]" />
                </>
              }
            />
          );
        })}
      </Group>
    </>
  );

  const list = (
    <>
      <h2 className="mx-1 mt-7 mb-2.5 text-[19px] font-semibold tracking-[-0.02em] lg:mt-0 lg:flex lg:h-[66px] lg:items-end">
        Templates
      </h2>
      <Group className="lg:mt-4">
        {templates.map((t) => (
          <Row key={t.id} href={`/planner/template/${t.id}`} label={t.name} detail={describe(t)} />
        ))}
      </Group>
      <Group className="mt-3">
        <Row
          href="/planner/template/new"
          label={<span className="font-medium">New template</span>}
          trailing={<Plus aria-hidden className="size-5" />}
        />
        <Row href="/planner/ready-made" label={<span className="font-medium">Browse ready-made</span>} />
      </Group>
    </>
  );

  const chosen = schedule[lastDay] ?? null;
  return (
    <div className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:px-8 lg:pt-7">
      <PageColumns left={week} right={list} />
      <BottomSheet open={day !== null} onOpenChange={() => setDay(null)} title={DAYS[lastDay]}>
        <Group>
          {templates.map((t) => (
            <Row
              key={t.id}
              label={t.name}
              detail={tiredHint(t.muscles.filter((m) => tired[lastDay]?.includes(m))) ?? undefined}
              pressed={t.id === chosen}
              trailing={t.id === chosen ? <Tick on /> : null}
              onClick={() => change(t.id)}
            />
          ))}
          <Row
            label="Rest day"
            pressed={chosen === null}
            trailing={chosen === null ? <Tick on /> : null}
            onClick={() => change(null)}
          />
        </Group>
      </BottomSheet>
    </div>
  );
}
