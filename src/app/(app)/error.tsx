"use client";

import { useEffect } from "react";
import { CantReach } from "@/components/stark/cant-reach";

/** Keeps the menu, unlike the one above it. */
export default function AppError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error("[AppError]", error);
  }, [error]);

  return <CantReach />;
}
