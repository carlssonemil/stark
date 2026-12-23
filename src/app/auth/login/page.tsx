import Link from "next/link";

import { FaintBody } from "./faint-body";
import { LoginForm } from "./login-form";

const LegalLink = ({ href, children }: { href: string; children: string }) => (
  // The padding makes it easier to tap without moving the text
  <Link
    href={href}
    className="-my-3 rounded py-3 whitespace-nowrap text-foreground underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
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
        <p className="mt-4 text-[14px] leading-[1.45] text-muted-foreground">
          By continuing, you agree to the <LegalLink href="/terms">terms</LegalLink> and to Stark saving your training and
          body weight, as described in the <LegalLink href="/privacy">privacy policy</LegalLink>.
        </p>
      </div>
    </main>
  );
}
