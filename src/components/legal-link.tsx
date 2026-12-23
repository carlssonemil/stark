import Link from "next/link";

/** A link inside small text. The padding makes it easier to tap without moving the text. */
export const LegalLink = ({ href, children }: { href: "/terms" | "/privacy"; children: string }) => (
  <Link
    href={href}
    className="-my-3 rounded py-3 whitespace-nowrap text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
  >
    {children}
  </Link>
);
