import { LoginForm } from "./login-form";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[480px] flex-col justify-end px-5 pt-10 pb-6 lg:justify-center">
      <h1 className="-ml-1 text-[min(96px,25vw)] font-semibold tracking-[-0.065em] leading-none">Stark</h1>
      <p className="mt-3 mb-[34px] text-[19px] leading-[1.4]">Know what to lift. See it add up.</p>
      <LoginForm initiallyFailed={error !== undefined} />
    </main>
  );
}
