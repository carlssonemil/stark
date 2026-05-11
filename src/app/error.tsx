"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function RootError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[RootError]", error);
  }, [error]);

  return (
    <html>
      <body className="flex min-h-screen items-center justify-center bg-background p-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <AlertTriangle className="size-10 text-destructive" />
          <h2 className="text-xl font-semibold">Something went wrong</h2>
          <p className="max-w-xs text-sm text-muted-foreground">
            {error.message || "A critical error occurred. Please refresh the page."}
          </p>
          <Button variant="outline" onClick={reset}>
            <RefreshCw data-icon="inline-start" />
            Try again
          </Button>
        </div>
      </body>
    </html>
  );
}
