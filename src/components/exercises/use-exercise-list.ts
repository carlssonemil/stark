"use client";

import { useEffect } from "react";

import { useKeptScroll } from "@/lib/kept-scroll";
import { useProgressStore } from "@/stores/progress-store";

/** For pages that lead to exercises: coming back, you're where you left off. */
export function useExerciseList(href: string, label: string) {
  useKeptScroll(href);
  useEffect(() => useProgressStore.setState({ list: { href, label } }), [href, label]);
}
