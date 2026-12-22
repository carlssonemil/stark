"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { BottomSheet } from "@/components/stark/bottom-sheet";
import { Group, Row } from "@/components/stark/group";
import { MainButton } from "@/components/stark/main-button";
import { PageColumn } from "@/components/stark/page-columns";
import { PageTitle } from "@/components/stark/page-title";
import { exerciseName } from "@/lib/format";
import { PRESET_CATEGORIES, PRESET_TEMPLATES, type PresetTemplate } from "@/lib/preset-templates";
import { uuid } from "@/lib/utils";
import { createTemplate } from "@/lib/workout/templates";

const TITLES: Record<(typeof PRESET_CATEGORIES)[number], string> = {
  "Push / Pull / Legs": "Push, pull, legs",
  "Upper / Lower": "Upper and lower",
  "Full Body": "Full body",
  Specialisation: "One muscle at a time",
};

/** Plans to start from. `exerciseIds` are the built-in exercises by name. */
export function ReadyMade({ exerciseIds }: { exerciseIds: Record<string, string> }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [preset, setPreset] = useState<PresetTemplate>(PRESET_TEMPLATES[0]);
  const [state, setState] = useState<"idle" | "adding" | "failed">("idle");

  const use = async () => {
    setState("adding");
    const planned = preset.exercises.flatMap((e) => (exerciseIds[e.name] ? [{ ...e, id: uuid() }] : []));
    try {
      const id = await createTemplate(
        {
          name: preset.name,
          shuffle: false,
          exercises: planned.map((e) => ({
            id: e.id, exerciseId: exerciseIds[e.name], name: e.name, supersetGroup: null, sets: e.targetSets,
          })),
        },
        ({ id }) => {
          const { targetReps, restSeconds } = planned.find((e) => e.id === id)!;
          return { reps: targetReps, restSeconds };
        },
      );
      router.replace(`/planner/template/${id}`);
    } catch {
      setState("failed");
    }
  };

  return (
    <div className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:pt-7">
      <PageColumn width={640}>
        <PageTitle back={{ href: "/planner", label: "Plan" }}>Ready-made</PageTitle>
        {PRESET_CATEGORIES.map((category) => (
          <section key={category}>
            <h2 className="mx-1 mt-6 mb-2.5 text-[19px] font-semibold tracking-[-0.02em]">{TITLES[category]}</h2>
            <Group>
              {PRESET_TEMPLATES.filter((p) => p.category === category).map((p) => (
                <Row
                  key={p.id}
                  label={p.name}
                  detail={`${p.exercises.length} exercises`}
                  onClick={() => {
                    setPreset(p);
                    setState("idle");
                    setOpen(true);
                  }}
                />
              ))}
            </Group>
          </section>
        ))}
      </PageColumn>

      <BottomSheet
        open={open}
        onOpenChange={(next) => state !== "adding" && setOpen(next)}
        title={preset.name}
        description={preset.description}
      >
        <Group className="mb-3.5">
          {preset.exercises.map((e) => (
            <Row key={e.name} label={exerciseName(e.name)} value={`${e.targetSets} sets`} />
          ))}
        </Group>
        {state === "failed" && (
          <p role="alert" className="px-1 pb-3 text-destructive">
            Couldn&apos;t add it. Check your connection and try again.
          </p>
        )}
        <MainButton pending={state === "adding"} onClick={use}>
          Use this template
        </MainButton>
      </BottomSheet>
    </div>
  );
}
