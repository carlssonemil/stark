"use client";

import { CantReach } from "@/components/stark/cant-reach";
import { useReportError } from "@/lib/monitoring/use-report-error";

export default function RootError({ error }: { error: Error & { digest?: string } }) {
  useReportError(error);

  return (
    <main className="flex min-h-dvh flex-col">
      <CantReach />
    </main>
  );
}
