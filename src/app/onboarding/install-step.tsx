"use client";

import { useSyncExternalStore } from "react";
import { Ellipsis, EllipsisVertical, Menu, Share, SquarePlus, type LucideIcon } from "lucide-react";

import { Group } from "@/components/stark/group";
import { MainButton } from "@/components/stark/main-button";
import { installGuide, type InstallGuide } from "@/lib/install-guide";
import { SecondButton, Step } from "./step";

type InstallPrompt = Event & { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

declare global {
  interface Window {
    /** Kept by a script in the root layout, since browsers may offer it before setup opens. */
    __installPrompt?: InstallPrompt | null;
  }
}

const USED = "stark:install-prompt-used";
const EVENTS = ["beforeinstallprompt", "appinstalled", USED];
const subscribe = (check: () => void) => {
  EVENTS.forEach((name) => window.addEventListener(name, check));
  return () => EVENTS.forEach((name) => window.removeEventListener(name, check));
};
const read = () =>
  installGuide({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    // Older iPhones only have the second one
    standalone: window.matchMedia("(display-mode: standalone)").matches || "standalone" in navigator && navigator.standalone === true,
    canPrompt: Boolean(window.__installPrompt),
  });

export const useInstallGuide = (): InstallGuide => useSyncExternalStore(subscribe, read, () => "skip");

type Instruction = [icon: LucideIcon, text: string];
const ADD: Instruction = [SquarePlus, "Tap Add to Home Screen"];
const SHARE: Instruction = [Share, "Tap Share"];

// Only the Safari and iPhone Chrome steps have been checked against sources.
const STEPS: Record<Exclude<InstallGuide, "skip" | "prompt">, Instruction[]> = {
  "ios-safari": [[Ellipsis, "Tap the dots by the address"], SHARE, ADD],
  "ios-safari-old": [[Share, "Tap Share in the toolbar"], ADD],
  "ios-chrome": [[Share, "Tap Share in the address bar"], ADD],
  "ios-firefox": [[Menu, "Open the menu"], SHARE, ADD],
  "ios-edge": [[Ellipsis, "Open the menu"], SHARE, ADD],
  "android-chrome": [[EllipsisVertical, "Open the menu"], [SquarePlus, "Tap Add to Home screen"]],
  "android-firefox": [[EllipsisVertical, "Open the menu"], [SquarePlus, "Tap Add app to Home screen"]],
  "android-samsung": [[Menu, "Open the menu"], [SquarePlus, "Tap Add page to"], [SquarePlus, "Choose Home screen"]],
  "android-edge": [[Ellipsis, "Open the menu"], [SquarePlus, "Tap Add to phone"]],
  generic: [[Ellipsis, "Open the menu or Share"], [SquarePlus, "Look for Add to Home Screen"]],
};

export function InstallStep({ guide, onDone }: { guide: InstallGuide; onDone: () => void }) {
  const install = async () => {
    const offer = window.__installPrompt;
    if (!offer) return;
    await offer.prompt();
    const { outcome } = await offer.userChoice;
    // It only works once. After a no, the steps are shown instead.
    window.__installPrompt = null;
    if (outcome === "accepted") onDone();
    else window.dispatchEvent(new Event(USED));
  };

  const steps = guide === "skip" || guide === "prompt" ? null : STEPS[guide];
  const android = guide === "prompt" || guide.startsWith("android");
  return (
    <Step
      number={3}
      title={"Put Stark on your Home\u00a0Screen"}
      text={
        android
          ? "It opens full screen, like any other app."
          : "Then it can tell you when rest is over, even with the phone locked."
      }
      footer={
        guide === "prompt" ? (
          <>
            <MainButton onClick={install}>Install</MainButton>
            <SecondButton onClick={onDone}>Not now</SecondButton>
          </>
        ) : (
          <MainButton tone="grey" onClick={onDone}>
            {guide === "skip" ? "Continue" : "Not now"}
          </MainButton>
        )
      }
    >
      {steps && (
        <>
          <Group className="bg-secondary">
            <ol>
              {steps.map(([Icon, text]) => (
                <Line key={text} text={text}>
                  <span className="grid size-[34px] shrink-0 place-items-center rounded-[10px] bg-raised">
                    <Icon aria-hidden className="size-[19px]" />
                  </span>
                </Line>
              ))}
              <Line text="Open Stark from its icon">
                {/* eslint-disable-next-line @next/next/no-img-element -- a small SVG needs no resizing */}
                <img alt="" src="/icon.svg" className="size-[34px] shrink-0 rounded-[8px]" />
              </Line>
            </ol>
          </Group>
          {guide === "generic" && (
            <p className="mx-1 mt-2.5 text-[14px] text-muted-foreground">
              Can&apos;t find it? Open Stark in your phone&apos;s own browser instead.
            </p>
          )}
        </>
      )}
    </Step>
  );
}

const Line = ({ text, children }: { text: string; children: React.ReactNode }) => (
  <li className="relative flex min-h-[54px] items-center gap-3.5 px-4 py-2 text-[16px] not-first:before:absolute not-first:before:inset-x-4 not-first:before:top-0 not-first:before:h-px not-first:before:bg-border">
    {children}
    <span className="text-balance">{text}</span>
  </li>
);
