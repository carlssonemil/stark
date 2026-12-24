"use client";

import "./globals.css";
import { CantReach } from "@/components/stark/cant-reach";
import { useReportError } from "@/lib/monitoring/use-report-error";

/** Only when the root layout itself breaks, so it has to bring its own page. */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useReportError(error);

  return (
    <html lang="en" className="dark font-sans">
      <body className="antialiased">
        <main className="flex min-h-dvh flex-col">
          <CantReach />
        </main>
      </body>
    </html>
  );
}
