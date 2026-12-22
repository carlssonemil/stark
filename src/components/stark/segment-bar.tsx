import { cn } from "@/lib/utils";

type SegmentBarProps = {
  /** `done` goes from 0 to 1. */
  segments: { done: number; current?: boolean }[];
  label: string;
};

export function SegmentBar({ segments, label }: SegmentBarProps) {
  return (
    <span role="img" aria-label={label} className="flex h-1.5 w-full items-center gap-[5px]">
      {segments.map(({ done, current }, i) => (
        <span
          key={i}
          // Thicker as well as brighter, so it still stands out when it's all red
          className={cn(
            "min-w-0 flex-1 overflow-hidden rounded-full",
            current ? "h-2.5 bg-foreground" : "h-1.5 bg-raised",
          )}
        >
          <span
            className="block h-full bg-primary transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${Math.min(1, Math.max(0, done)) * 100}%` }}
          />
        </span>
      ))}
    </span>
  );
}
