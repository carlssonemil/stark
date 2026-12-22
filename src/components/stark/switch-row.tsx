"use client";

import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type SwitchRowProps = {
  label: ReactNode;
  detail?: ReactNode;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
};

/** A row in a Group that turns something on or off. */
export function SwitchRow({ label, detail, checked, disabled, onChange }: SwitchRowProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="relative flex min-h-[54px] w-full items-center justify-between gap-3 px-4 py-[7px] text-left text-[16px] leading-[1.35] outline-none transition-colors not-first:before:absolute not-first:before:inset-x-4 not-first:before:top-0 not-first:before:h-px not-first:before:bg-border hover:bg-raised/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60"
    >
      <span className="min-w-0 flex-1 text-balance">
        {label}
        {detail != null && <small className="block text-[14px] text-muted-foreground">{detail}</small>}
      </span>
      <span aria-hidden className={cn("block h-[30px] w-[50px] shrink-0 rounded-full p-[3px] transition-colors", checked ? "bg-foreground" : "bg-raised")}>
        <span
          className={cn(
            "block size-6 rounded-full transition-transform duration-200 motion-reduce:transition-none",
            checked ? "translate-x-5 bg-background" : "bg-muted-foreground",
          )}
        />
      </span>
    </button>
  );
}
