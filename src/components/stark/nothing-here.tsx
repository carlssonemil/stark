import { MainLink } from "./main-button";

/** For a page that doesn't exist, or not any more. */
export function NothingHere() {
  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col px-5 pt-10 pb-6">
      <div className="flex flex-1 flex-col justify-center gap-3.5">
        <h1 className="text-[min(40px,10.5vw)] font-semibold tracking-[-0.05em] leading-[1.05]">There&apos;s nothing here</h1>
        <p className="text-[17px] leading-[1.45]">It may have been deleted, or the link is wrong.</p>
      </div>
      <MainLink href="/">Go to Home</MainLink>
    </div>
  );
}
