"use client";

import { useState } from "react";
import { Minus, Plus } from "lucide-react";

import { cn } from "@/lib/utils";

type NumberStepperProps = {
  value: number | null;
  step: number;
  min: number;
  /** What the number is, for screen readers: "weight". */
  label: string;
  unit?: string;
  size?: "large" | "small";
  onChange: (value: number) => void;
  /** For values that aren't written as plain numbers, such as times. */
  format?: (value: number) => string;
  parse?: (text: string) => number;
};

/** Imported weights can have many decimals. */
const shortNumber = (n: number) => String(Math.round(n * 100) / 100);
const parseNumber =(text: string) => (text.trim() ? Number(text.trim().replace(",", ".")) : NaN);

/** Longer numbers get smaller text, so 1247.5 fits a narrow phone. */
const fontSize = (text: string, size: "large" | "small") => {
  if (size === "small") return "min(38px, 11.5vw)";
  if (text.length < 5) return "min(74px, 20vw)";
  return text.length === 5 ? "min(57px, 15.5vw)" : "min(47px, 12.5vw)";
};

export function NumberStepper({
  value,
  step,
  min,
  label,
  unit,
  size = "large",
  onChange,
  format = shortNumber,
  parse = parseNumber,
}: NumberStepperProps) {
  // What's being typed, until the field is left.
  const [draft, setDraft] = useState<string | null>(null);
  const text = draft ?? (value === null ? "" : format(value));

  const read = (typed: string) => {
    const n = parse(typed);
    return Number.isFinite(n) ? n : null;
  };
  const report = (n: number) => {
    const next = Math.max(min, Math.round(n * 100) / 100);
    if (next !== value) onChange(next);
  };

  const type = (typed: string) => {
    setDraft(typed);
    const n = read(typed);
    // Reported right away: Safari doesn't blur the field when you tap a button.
    if (n !== null && n >= min) report(n);
  };
  const leave = () => {
    const n = draft === null ? null : read(draft);
    if (n !== null) report(n);
    setDraft(null);
  };
  const stepBy = (by: number) => {
    const from = (draft === null ? null : read(draft)) ?? value ?? min;
    setDraft(null);
    report(from + by);
  };

  const button = cn(
    "grid shrink-0 place-items-center rounded-full bg-secondary outline-none transition-colors hover:bg-raised active:bg-raised focus-visible:ring-2 focus-visible:ring-ring in-[.in-sheet]:bg-raised",
    size === "large" ? "size-[58px]" : "size-12",
  );
  return (
    <div className="flex items-center justify-between gap-2.5">
      <button type="button" aria-label={`Less ${label}`} onClick={() => stepBy(-step)} className={button}>
        <Minus aria-hidden className="size-6" />
      </button>
      <div className="min-w-0 flex-1 text-center">
        <input
          type="text"
          inputMode="decimal"
          autoComplete="off"
          enterKeyHint="done"
          aria-label={label}
          value={text}
          onChange={(e) => type(e.target.value)}
          onFocus={(e) => e.target.select()}
          onBlur={leave}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          style={{ fontSize: fontSize(text, size) }}
          className={cn(
            "block w-full rounded-lg bg-transparent p-0 text-center leading-none font-semibold tracking-[-0.06em] tabular-nums outline-none focus-visible:ring-2 focus-visible:ring-ring",
            size === "large" ? "h-[74px]" : "h-11",
          )}
        />
        {unit && <p className="text-muted-foreground">{unit}</p>}
      </div>
      <button type="button" aria-label={`More ${label}`} onClick={() => stepBy(step)} className={button}>
        <Plus aria-hidden className="size-6" />
      </button>
    </div>
  );
}
