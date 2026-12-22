"use client";

import { useState } from "react";
import { Plus } from "lucide-react";

import { Group, Row } from "@/components/stark/group";
import { PageColumn } from "@/components/stark/page-columns";
import { PageTitle } from "@/components/stark/page-title";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import type { WeightLog } from "@/lib/body-weight";
import { dayKey, relativeDay } from "@/lib/dates";
import { formatWeight } from "@/lib/format";
import { WeightSheet } from "../weight-sheet";

const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/** Every weight you logged, to change or delete. */
export function WeightList({ logs, timeZone, today }: { logs: WeightLog[]; timeZone: string; today: string }) {
  const { weightUnit } = useUserPreferences();
  const [open, setOpen] = useState(false);
  /** Stays while the sheet closes. Undefined for a new one. */
  const [entry, setEntry] = useState<WeightLog>();

  const show = (chosen?: WeightLog) => {
    setEntry(chosen);
    setOpen(true);
  };

  return (
    <div className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:pt-7">
      <PageColumn width={640}>
        <PageTitle back={{ href: "/profile", label: "Me" }} detail={logs.length > 0 ? "Tap one to change it" : "Nothing logged yet"}>
          Body weight
        </PageTitle>
        <Group className="mt-4">
          <Row
            label={<span className="font-medium">Log weight</span>}
            trailing={<Plus aria-hidden className="size-5" />}
            onClick={() => show()}
          />
          {logs.map((log) => (
            <Row
              key={log.id}
              label={formatWeight(log.weight, weightUnit)}
              value={upperFirst(relativeDay(dayKey(log.loggedAt, timeZone), today).replace(/^on /, ""))}
              onClick={() => show(log)}
            />
          ))}
        </Group>
      </PageColumn>
      <WeightSheet open={open} onOpenChange={setOpen} entry={entry} latest={logs[0]?.weight} timeZone={timeZone} today={today} />
    </div>
  );
}
