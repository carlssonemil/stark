"use client";

import { useLayoutEffect } from "react";

const saved = new Map<string, number>();
/** Pages scroll inside the app's <main>, which stays while the page in it changes. */
const scroller = () => document.querySelector("main");

/** Puts the page back where you left it when you return from one of its details. */
export function useKeptScroll(key: string) {
  useLayoutEffect(() => {
    const main = scroller();
    if (!main) return;
    main.scrollTop = saved.get(key) ?? 0;
    // Read while scrolling: when the page goes away, its content is already gone.
    const save = () => saved.set(key, main.scrollTop);
    main.addEventListener("scroll", save, { passive: true });
    return () => main.removeEventListener("scroll", save);
  }, [key]);
}

/** Choosing a page in the menu starts from the top. */
export const forgetScroll = () => saved.clear();
