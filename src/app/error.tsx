"use client";

import { useEffect } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function RootError({
  error,
}: {
  error: Error & { digest?: string };
}) {
  useEffect(() => {
    console.error("[RootError]", error);
  }, [error]);

  return (
    <html>
      <body className="flex min-h-dvh items-center justify-center bg-background p-6">
        <div className="flex flex-col items-center gap-4 text-center">
          <AlertTriangle className="size-10 text-destructive" />
          <h2 className="text-xl font-semibold">Something went wrong</h2>
          <p className="max-w-xs text-sm text-muted-foreground">
            Stark couldn&apos;t load. Check your connection and try again.
          </p>
          <Button variant="outline" onClick={() => window.location.reload()}>
            <RefreshCw data-icon="inline-start" />
            Try again
          </Button>
        </div>
      </body>
    </html>
  );
}
