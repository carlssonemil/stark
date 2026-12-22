"use client";

import { useEffect } from "react";
import { CantReach } from "@/components/stark/cant-reach";

export default function RootError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    console.error("[RootError]", error);
  }, [error]);

  return (
    <main className="flex min-h-dvh flex-col">
      <CantReach />
    </main>
  );
}
