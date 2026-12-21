"use client";

import { useEffect, useState } from "react";
import { Loader } from "lucide-react";
import { authClient } from "@/lib/auth/client";
import { Button } from "@/components/ui/button";

export function LoginForm({ initiallyFailed }: { initiallyFailed: boolean }) {
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(initiallyFailed);

  // Going back from Google can restore this page mid-redirect.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) setLoading(false);
    };
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  async function signInWithGoogle() {
    setLoading(true);
    setFailed(false);
    let error: unknown;
    try {
      ({ error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: "/",
        errorCallbackURL: "/auth/login",
      }));
    } catch (thrown) {
      error = thrown;
    }
    if (error) {
      setFailed(true);
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <Button variant="outline" className="w-full" onClick={signInWithGoogle} disabled={loading}>
        {loading ? <Loader data-icon="inline-start" className="animate-spin" /> : null}
        {loading ? "Redirecting…" : "Continue with Google"}
      </Button>
      {failed ? (
        <p role="alert" className="text-center text-sm text-destructive">
          Couldn&apos;t sign in with Google. Try again.
        </p>
      ) : null}
    </div>
  );
}
