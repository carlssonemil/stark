"use client";

import Model, { type IExerciseData } from "react-body-highlighter";

const BODY = "color-mix(in srgb, var(--foreground) 6%, var(--background))";
/** Each strength fades in on its own, see `login-glow` in globals.css. */
const GLOWS = [1, 2, 3].map((n) => `color-mix(in srgb, var(--primary) var(--login-glow-${n}), ${BODY})`);
const PUSH_DAY: IExerciseData[] = [
  { name: "Triceps", muscles: ["triceps"], frequency: 1 },
  { name: "Shoulders", muscles: ["front-deltoids"], frequency: 2 },
  { name: "Chest", muscles: ["chest"], frequency: 3 },
];

/** A dark figure in the space above the name. The muscles of a push day slowly light up. */
export function FaintBody() {
  return (
    <div
      aria-hidden
      className="login-glow pointer-events-none flex flex-1 justify-center overflow-hidden [mask-image:linear-gradient(black_68%,transparent)] [container-type:size]"
    >
      <Model
        data={PUSH_DAY}
        bodyColor={BODY}
        highlightedColors={GLOWS}
        // As wide as a phone, or wider when there's height to fill
        style={{ width: "max(min(100cqw, 480px), 78cqh)", flexShrink: 0 }}
        // The legs run out below, so the figure isn't shrunk to fit
        svgStyle={{ height: "auto" }}
      />
    </div>
  );
}
