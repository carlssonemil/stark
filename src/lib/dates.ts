/**
 * Days and weeks as the user's phone sees them. The server runs in UTC, so its
 * own "today" is wrong around midnight. A day is a "YYYY-MM-DD" string.
 */

const DAY_MS = 24 * 60 * 60 * 1000;

export function isTimeZone(timeZone: string): boolean {
  if (!timeZone) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone });
    return true;
  } catch {
    return false;
  }
}

export function dayKey(date: Date | string, timeZone: string): string {
  // Swedish dates are written YYYY-MM-DD.
  return new Intl.DateTimeFormat("sv-SE", {
    timeZone, year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date(date));
}

const toUtc = (day: string) => Date.parse(`${day}T00:00:00Z`);

export function addDays(day: string, count: number): string {
  return new Date(toUtc(day) + count * DAY_MS).toISOString().slice(0, 10);
}

/** 0 is Sunday, as in `weekly_schedule`. */
export function weekday(day: string): number {
  return new Date(toUtc(day)).getUTCDay();
}

/** The week's seven days, Monday first. */
export function weekDays(today: string): string[] {
  const monday = addDays(today, -((weekday(today) + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

/** Weeks in a row with at least one workout. This week can't break the streak until it's over. */
export function weekStreaks(days: string[], today: string): { current: number; longest: number } {
  const weeks = [...new Set(days.map((day) => weekDays(day)[0]))].sort();
  const thisWeek = weekDays(today)[0];
  let run = 0;
  let longest = 0;
  weeks.forEach((week, i) => {
    run = i > 0 && addDays(weeks[i - 1], 7) === week ? run + 1 : 1;
    longest = Math.max(longest, run);
  });
  const last = weeks.at(-1);
  const alive = last !== undefined && last >= addDays(thisWeek, -7);
  return { current: alive ? run : 0, longest };
}

/** How far ahead of UTC the time zone is at that moment. */
function offsetMs(date: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone, hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric",
    hour: "numeric", minute: "numeric", second: "numeric",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) - date.getTime();
}

/** The moment the user's clock shows what `utc` would show in UTC. */
function fromClock(utc: number, timeZone: string): Date {
  const guess = utc - offsetMs(new Date(utc), timeZone);
  // The offset can differ between the two moments.
  return new Date(utc - offsetMs(new Date(guess), timeZone));
}

/** The moment a day begins for the user. */
export const dayStart = (day: string, timeZone: string): Date => fromClock(toUtc(day), timeZone);

/** What a date and time field shows: "2026-12-21T17:30". */
export function toLocalInput(date: Date | string, timeZone: string): string {
  const at = new Date(date);
  return new Date(at.getTime() + offsetMs(new Date(Math.floor(at.getTime() / 1000) * 1000), timeZone)).toISOString().slice(0, 16);
}

/** Null when the field isn't filled in. */
export function fromLocalInput(text: string, timeZone: string): Date | null {
  const utc = Date.parse(`${text}Z`);
  return Number.isNaN(utc) ? null : fromClock(utc, timeZone);
}

/** "today", "yesterday", "on Wednesday", "15 December" or "15 December 2025". */
export function relativeDay(day: string, today: string): string {
  if (day === today) return "today";
  if (day === addDays(today, -1)) return "yesterday";
  if (day > addDays(today, -7) && day < today)
    return `on ${new Date(toUtc(day)).toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" })}`;
  return dayAndMonth(day, today);
}

/** "December", with the year when it isn't this one. */
export function monthName(day: string, today: string): string {
  const month = new Date(toUtc(day)).toLocaleDateString("en-GB", { month: "long", timeZone: "UTC" });
  return day.slice(0, 4) === today.slice(0, 4) ? month : `${month}\u00a0${day.slice(0, 4)}`;
}

/** "15 December", with the year when it isn't this one. */
export function dayAndMonth(day: string, today: string): string {
  const date = new Date(toUtc(day))
    .toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" })
    .replace(" ", "\u00a0");
  return day.slice(0, 4) === today.slice(0, 4) ? date : `${date} ${day.slice(0, 4)}`;
}
