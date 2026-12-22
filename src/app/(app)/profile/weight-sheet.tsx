"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { BottomSheet } from "@/components/stark/bottom-sheet";
import { ConfirmSheet } from "@/components/stark/confirm-sheet";
import { MainButton } from "@/components/stark/main-button";
import { NumberStepper } from "@/components/stark/number-stepper";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { getCurrentUser } from "@/lib/auth/browser-session";
import type { WeightLog } from "@/lib/body-weight";
import { dayKey, fromLocalInput } from "@/lib/dates";
import { createClient } from "@/lib/db/client";
import { formatWeight } from "@/lib/format";

type WeightSheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Changes this entry instead of adding one. */
  entry?: WeightLog;
  /** What a new entry starts from. */
  latest?: number;
  timeZone: string;
  today: string;
};

const MAX = 999;

export function WeightSheet({ open, onOpenChange, entry, ...form }: WeightSheetProps) {
  const { weightUnit } = useUserPreferences();
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);

  return (
    <>
      <BottomSheet open={open} onOpenChange={onOpenChange} title={entry ? "Edit weight" : "Log weight"}>
        <Form
          {...form}
          entry={entry}
          onDone={() => {
            onOpenChange(false);
            router.refresh();
          }}
          onDelete={() => {
            onOpenChange(false);
            setDeleting(true);
          }}
        />
      </BottomSheet>
      {entry && (
        <ConfirmSheet
          open={deleting}
          onOpenChange={setDeleting}
          title={`Delete ${formatWeight(entry.weight, weightUnit)}?`}
          description="It disappears from your chart too."
          keepLabel="Keep it"
          deleteLabel="Delete entry"
          onConfirm={async () => {
            await createClient().from("body_weight_logs").delete().eq("id", entry.id).throwOnError();
            router.refresh();
          }}
        />
      )}
    </>
  );
}

type FormProps = Pick<WeightSheetProps, "entry" | "latest" | "timeZone" | "today"> & { onDone: () => void; onDelete: () => void };

/** Only exists while the sheet is open, so it starts fresh every time. */
function Form({ entry, latest, timeZone, today, onDone, onDelete }: FormProps) {
  const { weightUnit } = useUserPreferences();
  const savedDay = entry ? dayKey(entry.loggedAt, timeZone) : today;
  const [weight, setWeight] = useState<number>(entry?.weight ?? latest ?? (weightUnit === "kg" ? 75 : 165));
  const [day, setDay] = useState(savedDay);
  const [state, setState] = useState<"idle" | "saving" | "failed">("idle");
  const valid = weight > 0 && weight <= MAX && day !== "" && day <= today;

  const save = async () => {
    setState("saving");
    try {
      const user = await getCurrentUser();
      if (!user) throw new Error("Can't log a weight without a login");
      // An earlier day has no time of its own, so noon will do
      const at = day === savedDay ? (entry?.loggedAt ?? new Date().toISOString()) : fromLocalInput(`${day}T12:00`, timeZone)!.toISOString();
      const table = createClient().from("body_weight_logs");
      if (entry) await table.update({ weight, logged_at: at }).eq("id", entry.id).throwOnError();
      else await table.insert({ user_id: user.id, weight, logged_at: at }).throwOnError();
      onDone();
    } catch {
      setState("failed");
    }
  };

  return (
    <>
      <NumberStepper value={weight} step={0.1} min={0.1} label="weight" unit={weightUnit} onChange={setWeight} />
      <label className="my-6 flex h-[54px] items-center justify-between gap-3 rounded-[16px] bg-card px-4 focus-within:ring-2 focus-within:ring-ring focus-within:ring-inset">
        Date
        <input
          type="date"
          max={today}
          value={day}
          onChange={(e) => setDay(e.target.value)}
          className="h-full min-w-0 bg-transparent text-right text-muted-foreground outline-none dark:scheme-dark"
        />
      </label>
      {(state === "failed" || weight > MAX) && (
        <p role="alert" className="px-1 pb-3 text-destructive">
          {weight > MAX ? `${MAX} is the most it can be.` : "Couldn't save your weight. Check your connection and try again."}
        </p>
      )}
      <MainButton pending={state === "saving"} disabled={!valid} onClick={save}>
        {entry ? "Save changes" : "Save weight"}
      </MainButton>
      {entry && (
        <button
          type="button"
          disabled={state === "saving"}
          onClick={onDelete}
          className="mt-1.5 block h-12 w-full rounded-full text-center font-semibold text-destructive outline-none hover:bg-raised/50 focus-visible:ring-2 focus-visible:ring-ring"
        >
          Delete entry
        </button>
      )}
    </>
  );
}
