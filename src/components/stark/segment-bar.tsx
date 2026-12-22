import { cn } from "@/lib/utils";

type SegmentBarProps = {
  /** `done` goes from 0 to 1. */
  segments: { done: number; current?: boolean }[];
  label: string;
};

export function SegmentBar({ segments, label }: SegmentBarProps) {
  return (
    <span role="img" aria-label={label} className="flex w-full gap-[5px]">
      {segments.map(({ done, current }, i) => (
        <span
          key={i}
          className={cn(
            "h-1.5 min-w-0 flex-1 overflow-hidden rounded-[3px] bg-raised",
            current && "ring-[1.5px] ring-foreground ring-offset-2 ring-offset-background",
          )}
        >
          <span
            className="block h-full rounded-[3px] bg-primary transition-[width] duration-300 motion-reduce:transition-none"
            style={{ width: `${Math.min(1, Math.max(0, done)) * 100}%` }}
          />
        </span>
      ))}
    </span>
  );
}
