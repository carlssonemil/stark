import type { WeightUnit } from "@/lib/utils";

export const RATING_WORDS = ["Terrible", "Bad", "Okay", "Good", "Amazing"] as const;

/** Keeps a number and its unit on the same line. */
const NBSP = "\u00a0";

/** At most one decimal, except quarters such as 41.25, from 1.25 kg plates. */
export function formatNumber(n: number): string {
  const digits = Number.isInteger(n * 4) ? 2 : 1;
  return n.toLocaleString("en-US", { maximumFractionDigits: digits });
}

export function formatWeight(n: number, unit: WeightUnit): string {
  return `${formatNumber(n)}${NBSP}${unit}`;
}

/** 65 → "1:05", 3725 → "1:02:05" */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
}

/** How long a workout took: "52 min" or "1 h 12 min". */
export function formatMinutes(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h && `${h}${NBSP}h`, m && `${m}${NBSP}min`].filter(Boolean).join(NBSP);
}

/**
 * "1:05" → 65. A decimal sign works as a colon, since number pads don't have one.
 * A number on its own means `alone`. NaN when it isn't a time.
 */
export function parseClock(text: string, alone: "seconds" | "minutes"): number {
  const parts = text.trim().split(/[:.,]/);
  if (!parts.every((part) => /^\d+$/.test(part)) || parts.length > 3) return NaN;
  const total = parts.reduce((sum, part) => sum * 60 + Number(part), 0);
  return parts.length === 1 && alone === "minutes" ? total * 60 : total;
}

const PROPER_NOUNS = new Set([
  "Arnold", "Bulgarian", "Nordic", "Pallof", "Pendlay", "Romanian", "Russian", "Smith", "Turkish",
]);

/** Lowercases ordinary words. Leaves proper nouns, "EZ", "T" and "McGill" alone. */
const lowerWord = (word: string) =>
  /^\p{Lu}[\p{Ll}']+$/u.test(word) && !PROPER_NOUNS.has(word) ? word.toLowerCase() : word;

/** Names are stored in title case but shown in sentence case. */
const sentenceCase = (name: string) => name.replace(/[\p{L}']+/gu, lowerWord);

/** For use inside a sentence: "Walking - Treadmill" → "treadmill walking". */
export function midSentence(name: string): string {
  return sentenceCase(name.split(" - ").reverse().join(" "));
}

export function exerciseName(name: string): string {
  const lower = sentenceCase(name);
  // Only the first word keeps how it was written.
  return name.charAt(0) + lower.slice(1);
}

/** Muscles and equipment as stored: "smith_machine" → "Smith machine". */
export function labelOf(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1).replace(/_/g, " ");
}

/** A superset's name: "Cable fly & triceps pushdown". */
export function joinNames(names: string[]): string {
  return names.map((name, i) => (i ? midSentence(name) : exerciseName(name))).join(" & ");
}
