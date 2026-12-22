"use client";

import { RATING_WORDS } from "@/lib/format";
import { cn } from "@/lib/utils";

type RatingBarsProps = {
  /** 1 to 5, or null when the workout wasn't rated. */
  value: number | null;
  size: "small" | "large";
  onChange?: (value: number) => void;
};

const SMALL = [6, 9, 12, 15, 18];
const LARGE = [24, 42, 60, 80, 100];

export function RatingBars({ value, size, onChange }: RatingBarsProps) {
  if (size === "small") {
    const word = value === null ? undefined : RATING_WORDS[value - 1];
    if (value === null || !word) return null;
    return (
      <span role="img" aria-label={`Felt ${word.toLowerCase()}`} className="inline-flex h-[18px] shrink-0 items-end gap-[3px]">
        {SMALL.map((height, i) => (
          <span key={height} className={cn("w-[5px] rounded-[2px]", i < value ? "bg-primary" : "bg-raised")} style={{ height }} />
        ))}
      </span>
    );
  }

  // Arrow keys move between the bars, as in any radio group.
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const by = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (!by) return;
    e.preventDefault();
    const next = Math.min(5, Math.max(1, (value ?? 0) + by));
    onChange?.(next);
    e.currentTarget.querySelectorAll("button")[next - 1]?.focus();
  };

  return (
    <div>
      <div role="radiogroup" aria-label="How did it feel?" onKeyDown={onKeyDown} className="flex h-[min(210px,33dvh)] items-end gap-[7px]">
        {RATING_WORDS.map((word, i) => (
          <button
            key={word}
            type="button"
            role="radio"
            aria-checked={value === i + 1}
            aria-label={word}
            tabIndex={i + 1 === (value ?? 1) ? 0 : -1}
            onClick={() => onChange?.(i + 1)}
            className="group flex h-full flex-1 items-end rounded-[14px] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
            <span
              className={cn(
                "block w-full rounded-[14px] transition-colors duration-150",
                value !== null && i < value ? "bg-primary" : "bg-secondary group-hover:bg-raised",
              )}
              style={{ height: `${LARGE[i]}%` }}
            />
          </button>
        ))}
      </div>
      <div aria-hidden className="mt-2.5 flex justify-between text-[15px] text-muted-foreground">
        <span>{RATING_WORDS[0]}</span>
        <span>{RATING_WORDS[4]}</span>
      </div>
    </div>
  );
}
