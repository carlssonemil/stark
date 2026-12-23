import Link from "next/link";

const LINKS = { "/about": "About", "/privacy": "Privacy", "/terms": "Terms" };

/** Small links to the pages anyone can read. */
export const FooterLinks = ({ pages }: { pages: (keyof typeof LINKS)[] }) => (
  <div className="mt-2 flex justify-center gap-2 text-[14px] text-muted-foreground">
    {pages.map((href) => (
      <Link
        key={href}
        href={href}
        className="flex h-11 items-center rounded-lg px-3 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
      >
        {LINKS[href]}
      </Link>
    ))}
  </div>
);
