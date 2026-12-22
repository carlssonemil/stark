"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus } from "lucide-react";

import { BottomSheet } from "@/components/stark/bottom-sheet";
import { Group, Row } from "@/components/stark/group";
import { SECTION_TITLE } from "@/components/workout/workout-details";
import { dayKey, relativeDay } from "@/lib/dates";
import { createClient } from "@/lib/db/client";

type Choice = { id: string; name: string; exercises: number; lastDone: string | null };

async function fetchChoices(): Promise<Choice[]> {
  const { data } = await createClient()
    .from("workout_templates")
    .select("id, name, template_exercises(id), workout_sessions(started_at)")
    .eq("workout_sessions.status", "completed")
    .order("started_at", { referencedTable: "workout_sessions", ascending: false })
    .limit(1, { referencedTable: "workout_sessions" })
    .order("created_at", { ascending: false })
    .throwOnError();
  return data.map((row) => ({
    id: row.id,
    name: row.name,
    exercises: row.template_exercises.length,
    lastDone: row.workout_sessions[0]?.started_at ?? null,
  }));
}

function describe({ id, exercises, lastDone }: Choice, plannedId: string | null): string {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const count = `${exercises} ${exercises === 1 ? "exercise" : "exercises"}`;
  const ago = lastDone && relativeDay(dayKey(lastDone, zone), dayKey(new Date(), zone));
  if (id === plannedId && ago !== "today") return `${count}, planned today`;
  return ago ? `${count}, last done ${ago}` : count;
}

type StartSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The template planned for today. */
  plannedId: string | null;
  starting: string | null;
  onStart: (what: "empty" | { templateId: string }) => void;
};

/** An empty workout, or any of your templates. */
export function StartSheet({ open, onOpenChange, plannedId, starting, onStart }: StartSheetProps) {
  const [choices, setChoices] = useState<Choice[] | "failed" | null>(null);
  const [attempt, setAttempt] = useState(1);

  useEffect(() => {
    if (!open) return;
    let ignore = false;
    fetchChoices().then(
      (loaded) => !ignore && setChoices(loaded),
      // What was loaded earlier is still good.
      () => !ignore && setChoices((before) => (Array.isArray(before) ? before : "failed")),
    );
    return () => {
      ignore = true;
    };
  }, [open, attempt]);

  const retry = () => {
    setChoices(null);
    setAttempt(attempt + 1);
  };
  const spinner = <Loader2 aria-label="Starting" className="size-5 animate-spin motion-reduce:animate-none" />;

  return (
    <BottomSheet open={open} onOpenChange={onOpenChange} title="Start a workout">
      <Group>
        <Row
          label="Empty workout"
          disabled={starting !== null}
          onClick={() => onStart("empty")}
          trailing={starting === "empty" ? spinner : <Plus aria-hidden className="size-5" />}
        />
      </Group>
      {choices === "failed" && (
        <>
          <p className="mx-1 mt-6 mb-2.5 text-muted-foreground">Couldn&apos;t load your templates.</p>
          <Group>
            <Row label="Try again" onClick={retry} />
          </Group>
        </>
      )}
      {choices === null && (
        <div role="status" aria-label="Loading your templates" className="mt-[52px] h-[162px] animate-pulse rounded-[20px] bg-card motion-reduce:animate-none" />
      )}
      {Array.isArray(choices) && choices.length > 0 && (
        <>
          <h2 className={SECTION_TITLE}>Your templates</h2>
          <Group>
            {choices.map((choice) => (
              <Row
                key={choice.id}
                label={choice.name}
                detail={describe(choice, plannedId)}
                disabled={starting !== null}
                onClick={() => onStart({ templateId: choice.id })}
                trailing={starting === choice.id ? spinner : undefined}
              />
            ))}
          </Group>
        </>
      )}
    </BottomSheet>
  );
}
