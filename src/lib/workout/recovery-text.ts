import { labelOf } from "@/lib/format";
import { projectRecoveryForDay, type RecoveryEntry } from "./muscle-recovery";

const isTired = (status: RecoveryEntry["status"]) => status === "fatigued" || status === "overtrained";
const and = new Intl.ListFormat("en-GB", { type: "conjunction" });
/** "Back and biceps" */
const list = (muscles: string[]) => and.format(muscles.map((m, i) => (i ? labelOf(m).toLowerCase() : labelOf(m))));

/** The muscles that will still be tired on a weekday. */
export const tiredMuscles = (entries: RecoveryEntry[], weekday: number, today: number): string[] =>
  entries.filter((e) => isTired(projectRecoveryForDay(e, weekday, today))).map((e) => e.muscle);

export const tiredHint = (muscles: string[]): string | null =>
  muscles.length > 0 ? `${list(muscles)} may still be tired` : null;

export function recoverySentence(entries: RecoveryEntry[]): string {
  const tired = entries.filter((e) => isTired(e.status)).map((e) => e.muscle);
  if (tired.length === 0) return "Everything is ready.";
  if (tired.length > 3) return "Most of you needs another day.";
  const plural = tired.length > 1 || tired[0].endsWith("s");
  return `${list(tired)} ${plural ? "need" : "needs"} another day. The rest is ready.`;
}
