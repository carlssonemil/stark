"use client";

import { useId, useState } from "react";

import { MainButton } from "@/components/stark/main-button";
import { getCurrentUser } from "@/lib/auth/browser-session";
import { createClient } from "@/lib/db/client";
import type { PickedExercise } from "@/lib/exercise-order";
import { labelOf } from "@/lib/format";
import { cn } from "@/lib/utils";

const MUSCLES = [
  "back", "biceps", "calves", "cardio", "chest", "core", "forearms", "glutes",
  "hamstrings", "legs", "shoulders", "traps", "triceps",
].map((value) => ({ value, label: labelOf(value) }));
const EQUIPMENT = [
  "barbell", "dumbbell", "cable", "machine", "smith_machine", "bodyweight", "kettlebell", "band", "other",
].map((value) => ({ value, label: labelOf(value) }));
const TRACKING = [
  { value: "weight_reps", label: "Weight and reps" },
  { value: "duration", label: "Time" },
  { value: "cardio", label: "Time and distance" },
];

type NewExerciseFormProps = {
  initialName?: string;
  initialTracking?: string;
  /** Changes this exercise instead of creating one. */
  editing?: PickedExercise;
  onSaved: (exercise: PickedExercise) => void;
};

/** Fills the rest of a full-height sheet. */
export function NewExerciseForm({ initialName = "", initialTracking = "weight_reps", editing, onSaved }: NewExerciseFormProps) {
  const [name, setName] = useState(editing?.name ?? initialName.charAt(0).toUpperCase() + initialName.slice(1));
  const [muscle, setMuscle] = useState(editing?.muscle_group ?? "");
  const [equipment, setEquipment] = useState(editing?.equipment ?? "");
  const [tracking, setTracking] = useState(editing?.tracking_type ?? initialTracking);
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const save = async () => {
    setPending(true);
    setFailed(false);
    try {
      const user = await getCurrentUser();
      if (!user) throw new Error("No user");
      const values = { name: name.trim(), muscle_group: muscle, equipment, tracking_type: tracking };
      const table = createClient().from("exercises");
      const query = editing
        ? table.update(values).eq("id", editing.id)
        : table.insert({ ...values, is_default: false, created_by: user.id });
      const { data } = await query.select("id, name, muscle_group, equipment, tracking_type").single().throwOnError();
      onSaved(data);
    } catch {
      setFailed(true);
      setPending(false);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="no-scrollbar -mx-4 min-h-0 flex-1 overflow-y-auto px-4 pb-6">
        <input
          type="text"
          aria-label="Name"
          placeholder="Name"
          autoComplete="off"
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="block h-[54px] w-full rounded-[16px] bg-card px-4 text-[16px] outline-none placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:ring-inset"
        />
        <Options label="What it trains" options={MUSCLES} value={muscle} onChange={setMuscle} />
        <Options label="Equipment" options={EQUIPMENT} value={equipment} onChange={setEquipment} />
        <Options label="What you log" options={TRACKING} value={tracking} onChange={setTracking} />
      </div>
      <div className="pt-3 pb-[calc(22px+env(safe-area-inset-bottom))]">
        {failed && (
          <p role="alert" className="px-1 pb-3 text-destructive">
            Couldn&apos;t {editing ? "save" : "create"} the exercise. Check your connection and try again.
          </p>
        )}
        <MainButton disabled={!name.trim() || !muscle || !equipment} pending={pending} onClick={save}>
          {editing ? "Save changes" : "Create exercise"}
        </MainButton>
      </div>
    </div>
  );
}

function Options({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <>
      <h2 id={id} className="mx-1 mt-[18px] mb-2 text-[17px] font-semibold tracking-[-0.02em]">
        {label}
      </h2>
      <div role="group" aria-labelledby={id} className="flex flex-wrap gap-[7px]">
        {options.map((option) => (
          <Chip key={option.value} selected={option.value === value} onClick={() => onChange(option.value)}>
            {option.label}
          </Chip>
        ))}
      </div>
    </>
  );
}

/** A small rounded choice, for filters and forms with many options. */
export function Chip({
  selected,
  onClick,
  onGroup,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  /** One step lighter, to be seen inside a Group. */
  onGroup?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "relative h-10 shrink-0 rounded-full px-[15px] text-[15px] font-medium whitespace-nowrap outline-none transition-colors after:absolute after:-inset-y-0.5 after:inset-x-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
        selected ? "bg-foreground text-background" : onGroup ? "bg-raised" : "bg-card hover:bg-raised",
      )}
    >
      {children}
    </button>
  );
}
