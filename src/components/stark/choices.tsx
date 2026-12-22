"use client";

import { cn } from "@/lib/utils";

type ChoicesProps<T extends string> = {
  label: string;
  options: { value: T; label: string }[];
  /** An unknown value, such as an old setting, selects nothing. */
  value: T | null;
  onChange: (value: T) => void;
  /** `inline` sits on a row. `grid` is large tiles. */
  layout: "inline" | "grid";
};

export function Choices<T extends string>({ label, options, value, onChange, layout }: ChoicesProps<T>) {
  const inline = layout === "inline";
  return (
    <div
      role="group"
      aria-label={label}
      className={
        inline
          ? "flex shrink-0 rounded-[12px] bg-raised p-[3px]"
          : cn("grid gap-[9px]", options.length % 3 === 0 ? "grid-cols-3" : "grid-cols-2")
      }
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative text-center outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
              // The invisible edge makes the small control 44px high to tap.
              inline
                ? "min-w-11 flex-1 rounded-[9px] px-[13px] py-1.5 text-[15px] font-medium after:absolute after:-inset-y-2 after:inset-x-0"
                : "h-[66px] rounded-[20px] text-[20px] font-semibold tracking-[-0.03em]",
              selected
                ? "bg-foreground text-background"
                : inline
                  ? "text-muted-foreground hover:text-foreground"
                  : "bg-secondary hover:bg-raised",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
