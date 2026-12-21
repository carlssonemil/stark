"use client";

import { useEffect } from "react";
import { checkSession } from "@/lib/auth/browser-session";

const CHECK_EVERY_MS = 60 * 60 * 1000;

// Renews the login when the app opens or comes back to the foreground.
export function SessionKeepAlive() {
  useEffect(() => {
    let lastSuccess = 0;

    async function check() {
      const { status } = await checkSession();
      if (status === "signed-out") window.location.assign("/auth/login");
      if (status === "signed-in") lastSuccess = Date.now();
    }

    function onVisible() {
      if (document.visibilityState === "visible" && Date.now() - lastSuccess > CHECK_EVERY_MS) {
        void check();
      }
    }

    void check();
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  return null;
}
