import Link from "next/link";

import { FaintBody } from "./faint-body";
import { LoginForm } from "./login-form";

const FooterLink = ({ href, children }: { href: string; children: string }) => (
  <Link
    href={href}
    className="flex h-11 items-center rounded-lg px-3 outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
  >
    {children}
  </Link>
);

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string; deleted?: string }> }) {
  const { error, deleted } = await searchParams;

  return (
    <main className="flex min-h-dvh flex-col pb-6 lg:pb-[14vh]">
      <FaintBody />
      <div className="mx-auto w-full max-w-[480px] px-5">
        <h1 className="-ml-1 text-[min(96px,25vw)] font-semibold tracking-[-0.065em] leading-none">Stark</h1>
        <p className="mt-3 mb-[34px] text-[19px] leading-[1.4]">Know what to lift. See it add up.</p>
        {deleted !== undefined && (
          <p role="status" className="mb-3.5">
            Your account and everything in it is deleted.
          </p>
        )}
        <LoginForm initiallyFailed={error !== undefined} />
        <div className="mt-2 flex justify-center gap-2 text-[14px] text-muted-foreground">
          <FooterLink href="/privacy">Privacy</FooterLink>
          <FooterLink href="/terms">Terms</FooterLink>
        </div>
      </div>
    </main>
  );
}
