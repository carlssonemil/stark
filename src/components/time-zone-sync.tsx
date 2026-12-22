"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

const YEAR_S = 365 * 24 * 60 * 60;

/** Tells the server which time zone the phone is in, so "today" is right. */
export function TimeZoneSync({ saved }: { saved: string }) {
  const router = useRouter();

  useEffect(() => {
    const sync = () => {
      const current = Intl.DateTimeFormat().resolvedOptions().timeZone;
      if (!current || current === saved) return;
      document.cookie = `tz=${current}; path=/; max-age=${YEAR_S}; samesite=lax`;
      // Without cookies the server would never see it, and this would never stop.
      if (document.cookie.includes(`tz=${current}`)) router.refresh();
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [saved, router]);

  return null;
}
