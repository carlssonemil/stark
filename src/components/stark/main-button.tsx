import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Loader2 } from "lucide-react";

import { cn } from "@/lib/utils";

const styles = (tone: "red" | "grey", className?: string) =>
  cn(
    "flex h-16 min-h-16 w-full shrink-0 items-center justify-center gap-2.5 rounded-full px-4 text-center text-[18px] leading-tight font-semibold outline-none transition-[filter,background-color] duration-150",
    "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
    "hover:brightness-110 active:brightness-90 disabled:pointer-events-none",
    tone === "red" ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground",
    "disabled:bg-secondary disabled:text-muted-foreground",
    className,
  );

type MainButtonProps = ComponentProps<"button"> & {
  tone?: "red" | "grey";
  /** Work is under way: the button can't be tapped again. */
  pending?: boolean;
};

/** The one main button of a screen. Red means the next step; grey means nothing needs doing. */
export function MainButton({ tone = "red", pending, disabled, className, children, ...props }: MainButtonProps) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={styles(tone, className)}
    >
      {pending && <Loader2 aria-hidden className="size-5 animate-spin motion-reduce:animate-none" />}
      {children}
    </button>
  );
}

/** Looks the same as MainButton, but goes to another page. */
export function MainLink({ href, tone = "red", children }: { href: string; tone?: "red" | "grey"; children: ReactNode }) {
  return (
    <Link href={href} className={styles(tone, "normal-nums")}>
      {children}
    </Link>
  );
}
