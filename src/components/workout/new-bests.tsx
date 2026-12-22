"use client";

import { Group, Row } from "@/components/stark/group";
import { SECTION_TITLE } from "@/components/workout/workout-details";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { describeBest, type Best } from "@/lib/workout/summary";

/** What a workout did better than ever before. */
export function NewBests({ bests }: { bests: Best[] }) {
  const units = useUserPreferences();
  return (
    <>
      <h2 className={SECTION_TITLE}>{bests.length === 1 ? "New best" : "New bests"}</h2>
      <Group>
        {bests.map((best) => {
          const { name, value, detail } = describeBest(best, units);
          return (
            <Row
              key={best.exerciseId}
              label={name}
              detail={detail}
              trailing={<b className="font-semibold text-foreground">{value}</b>}
            />
          );
        })}
      </Group>
    </>
  );
}
