"use client";

import { CantReach } from "@/components/stark/cant-reach";
import { useReportError } from "@/lib/monitoring/use-report-error";

/** Keeps the menu, unlike the one above it. */
export default function AppError({ error }: { error: Error & { digest?: string } }) {
  useReportError(error);

  return <CantReach />;
}
