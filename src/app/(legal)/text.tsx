import Link from "next/link";
import type { ReactNode } from "react";

const CONTACT = "hello@emilcarlsson.se";

const LINK = "underline underline-offset-4 outline-none hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring";

export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mx-1 mt-8 flex flex-col gap-3 text-[17px] leading-[1.5]">
    <h2 className="text-[19px] leading-[1.3] font-semibold tracking-[-0.02em]">{title}</h2>
    {children}
  </section>
);

// Balanced lines, as elsewhere in the app, would make long text narrow.
export const Text = ({ children }: { children: ReactNode }) => <p className="text-pretty">{children}</p>;

export const List = ({ children }: { children: ReactNode }) => (
  <ul className="flex list-disc flex-col gap-2 pl-5 text-pretty marker:text-muted-foreground">{children}</ul>
);

export const TextLink = ({ href, children }: { href: string; children: ReactNode }) =>
  href.startsWith("/") ? (
    <Link href={href} className={LINK}>
      {children}
    </Link>
  ) : (
    <a href={href} className={LINK}>
      {children}
    </a>
  );

export const Contact = () => <TextLink href={`mailto:${CONTACT}`}>{CONTACT}</TextLink>;
