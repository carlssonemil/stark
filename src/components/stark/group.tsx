import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";

/** A rounded list of rows, like iOS Settings. Anything that isn't a Row needs its own side padding. */
export function Group({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("overflow-hidden rounded-[20px] bg-card text-card-foreground", className)}>{children}</div>;
}

type RowProps = {
  label: ReactNode;
  /** A muted second line. */
  detail?: ReactNode;
  /** Muted, on the right. */
  value?: ReactNode;
  href?: string;
  onClick?: () => void;
  /** Set for a row that opens more content below itself. */
  expanded?: boolean;
  /** Set for a row that can be selected. */
  pressed?: boolean;
  tone?: "default" | "delete";
  /** Goes last on the right, in place of the arrow. */
  trailing?: ReactNode;
  disabled?: boolean;
  className?: string;
};

export function Row({
  label,
  detail,
  value,
  href,
  onClick,
  expanded,
  pressed,
  tone = "default",
  trailing,
  disabled,
  className,
}: RowProps) {
  const Arrow = expanded === undefined ? ChevronRight : ChevronDown;
  const showArrow = trailing === undefined && (href !== undefined || expanded !== undefined);
  const content = (
    <>
      <span className={cn("min-w-0 flex-1 normal-nums text-balance", tone === "delete" && "text-destructive")}>
        {label}
        {detail != null && <small className="block text-[14px] text-muted-foreground">{detail}</small>}
      </span>
      {(value != null || trailing != null || showArrow) && (
        <span className="flex shrink-0 items-center gap-1.5 text-right whitespace-nowrap text-muted-foreground">
          {value}
          {trailing}
          {showArrow && (
            <Arrow aria-hidden className={cn("size-5 transition-transform", expanded && "rotate-180")} />
          )}
        </span>
      )}
    </>
  );
  const classes = cn(
    "relative flex min-h-[54px] w-full items-center gap-3 px-4 py-[7px] text-left text-[16px] leading-[1.35] outline-none",
    // The line between rows
    "not-first:before:absolute not-first:before:inset-x-4 not-first:before:top-0 not-first:before:h-px not-first:before:bg-border",
    className,
  );
  const interactive =
    "transition-colors hover:bg-raised/50 active:bg-raised focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60";

  if (href !== undefined)
    return (
      <Link href={href} className={cn(classes, interactive)}>
        {content}
      </Link>
    );
  if (onClick)
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        aria-expanded={expanded}
        aria-pressed={pressed}
        className={cn(classes, interactive)}
      >
        {content}
      </button>
    );
  return <div className={classes}>{content}</div>;
}
