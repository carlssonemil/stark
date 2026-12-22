"use client";

import { useEffect, useState } from "react";

import { SECTION_TITLE } from "@/components/workout/workout-details";
import { useUserPreferences } from "@/contexts/user-preferences-context";
import { cn } from "@/lib/utils";
import { describeBest, type Best } from "@/lib/workout/summary";

const COUNT_MS = 900;
/** The next best starts while the one before is still counting. */
const STAGGER_MS = 220;

type NewBestsProps = {
  bests: Best[];
  /** Right after the workout: the cards pop in and the numbers count up from your old best. */
  celebrate?: boolean;
};

/** What a workout did better than ever before. */
export function NewBests({ bests, celebrate = false }: NewBestsProps) {
  const units = useUserPreferences();
  return (
    <>
      <h2 className={SECTION_TITLE}>{bests.length === 1 ? "New best" : `${bests.length} new bests`}</h2>
      <ul className="flex flex-col gap-2">
        {bests.map((best, i) => {
          const { name, value, detail, gain, valueAt } = describeBest(best, units);
          const delay = i * STAGGER_MS;
          return (
            <li
              key={best.exerciseId}
              style={celebrate ? { animationDelay: `${delay}ms` } : undefined}
              className={cn(
                "rounded-[20px] bg-card px-4 pt-3.5 pb-4 text-card-foreground",
                celebrate && "motion-safe:animate-in motion-safe:fade-in-0 motion-safe:zoom-in-90 motion-safe:slide-in-from-bottom-4 motion-safe:fill-mode-both motion-safe:duration-500 ease-sheet",
              )}
            >
              <p className="text-[16px] leading-[1.35] font-medium text-balance">{name}</p>
              <div className="mt-1 flex items-end justify-between gap-3">
                <p className={cn("font-semibold tracking-[-0.05em] whitespace-nowrap", valueAt ? "text-[min(44px,12vw)]" : "text-[min(34px,9.4vw)]", "leading-[1.1]")}>
                  {celebrate && valueAt ? (
                    <CountUp from={best.before} to={best.value} delay={delay} show={valueAt} />
                  ) : (
                    value
                  )}
                </p>
                <div className="flex flex-col items-end gap-1 text-right text-[14px] leading-[1.35]">
                  {gain && (
                    <span className="rounded-full bg-primary px-2.5 py-0.5 text-[15px] font-semibold whitespace-nowrap text-primary-foreground">{gain}</span>
                  )}
                  <span className="text-muted-foreground">{detail}</span>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}

type CountUpProps = { from: number; to: number; delay: number; show: (value: number) => string };

/** Screen readers get the final number right away. */
function CountUp({ from, to, delay, show }: CountUpProps) {
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now() + delay;
    let frame = requestAnimationFrame(function step(now) {
      const passed = still ? 1 : Math.min(1, Math.max(0, (now - start) / COUNT_MS));
      setProgress(passed);
      if (passed < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [delay]);

  // Fast at first, then it settles.
  const eased = 1 - (1 - progress) ** 3;
  return (
    <>
      <span className="sr-only">{show(to)}</span>
      <span aria-hidden>{show(progress === 1 ? to : Math.round(from + (to - from) * eased))}</span>
    </>
  );
}
