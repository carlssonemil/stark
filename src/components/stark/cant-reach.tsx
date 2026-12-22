"use client";

import { MainButton } from "./main-button";

/** Shown when a page can't be loaded. Never blames the login: an outage isn't a logout. */
export function CantReach() {
  return (
    <div className="mx-auto flex w-full max-w-[480px] flex-1 flex-col px-5 pt-10 pb-6">
      <div className="flex flex-1 flex-col justify-center gap-3.5">
        <h1 className="text-[min(40px,10.5vw)] font-semibold tracking-[-0.05em] leading-[1.05]">Can&apos;t reach Stark right now</h1>
        <p className="text-[17px] leading-[1.45]">You&apos;re still signed in. Check your connection and try again.</p>
      </div>
      <MainButton onClick={() => window.location.reload()}>Try again</MainButton>
    </div>
  );
}
