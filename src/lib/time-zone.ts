import { cookies } from "next/headers";
import { isTimeZone } from "@/lib/dates";

/** The phone's time zone, which `TimeZoneSync` saves in a cookie. Server only. */
export async function getTimeZone(): Promise<string> {
  const saved = decodeURIComponent((await cookies()).get("tz")?.value ?? "");
  return isTimeZone(saved) ? saved : "UTC";
}
