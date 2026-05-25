"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export function HomeRefresher() {
  const router = useRouter();

  useEffect(() => {
    function onPageShow(e: PageTransitionEvent) {
      // bfcache restore: page was served from the browser's back/forward cache
      if (e.persisted) router.refresh();
    }
    function onVisibilityChange() {
      // PWA foregrounded or tab switched back to
      if (document.visibilityState === "visible") router.refresh();
    }
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [router]);

  return null;
}
