import { cn } from "@/lib/utils";

const SPOKES = 8;
const SECONDS = 0.8;

/** Spokes that light up in turn. Nothing rotates, so it can't wobble. */
export function Spinner({ label, className }: { label?: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      className={cn("size-[20px] shrink-0", className)}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      {Array.from({ length: SPOKES }, (_, i) => (
        <path
          key={i}
          d="M12 2.5v4.5"
          transform={`rotate(${(i * 360) / SPOKES} 12 12)`}
          // Without motion, the spokes stay at these strengths.
          opacity={0.2 + (0.8 * (i + 1)) / SPOKES}
          className="animate-spoke motion-reduce:animate-none"
          style={{ animationDelay: `${((i - SPOKES) * SECONDS) / SPOKES}s`, animationDuration: `${SECONDS}s` }}
        />
      ))}
    </svg>
  );
}
