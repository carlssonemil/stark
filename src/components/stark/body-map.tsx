"use client";

import Model, { type IExerciseData } from "react-body-highlighter";

import type { RecoveryEntry } from "@/lib/workout/muscle-recovery";
import { recoverySentence } from "@/lib/workout/recovery-text";

const PARTS: Record<string, IExerciseData["muscles"]> = {
  back: ["upper-back", "lower-back", "trapezius"],
  biceps: ["biceps"],
  calves: ["calves"],
  chest: ["chest"],
  core: ["abs", "obliques"],
  glutes: ["gluteal"],
  hamstrings: ["hamstring"],
  legs: ["quadriceps"],
  shoulders: ["front-deltoids", "back-deltoids"],
  triceps: ["triceps"],
};
const RED = [24, 62, 100].map((percent) => `color-mix(in srgb, var(--primary) ${percent}%, var(--raised))`);
/** Which of the reds, counted from 1. */
const LEVEL: Record<RecoveryEntry["status"], number> = { fresh: 0, recovering: 1, fatigued: 2, overtrained: 3 };

/** The front and back of a body. The stronger the red, the more tired. */
export function BodyMap({ entries }: { entries: RecoveryEntry[] }) {
  const data = entries
    .filter((e) => LEVEL[e.status] > 0 && PARTS[e.muscle])
    .map((e) => ({ name: e.muscle, muscles: PARTS[e.muscle], frequency: LEVEL[e.status] }));
  return (
    <div role="img" aria-label={`Body map. ${recoverySentence(entries)}`} className="flex justify-center gap-10">
      {(["anterior", "posterior"] as const).map((type) => (
        <Model
          key={type}
          type={type}
          data={data}
          bodyColor="var(--raised)"
          highlightedColors={RED}
          style={{ width: "36%", maxWidth: 150 }}
          svgStyle={{ cursor: "default" }}
        />
      ))}
    </div>
  );
}
