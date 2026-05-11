"use client";

import { useEffect, useState } from "react";

function readColors() {
  const s = getComputedStyle(document.documentElement);
  const v = (name: string) => s.getPropertyValue(name).trim();
  return {
    chart1: v("--chart-1"),
    chart2: v("--chart-2"),
    chart3: v("--chart-3"),
    chart4: v("--chart-4"),
    chart5: v("--chart-5"),
    border: v("--border"),
    mutedFg: v("--muted-foreground"),
    card: v("--card"),
    cardFg: v("--card-foreground"),
  };
}

type ChartColors = ReturnType<typeof readColors>;

export function useChartColors(): ChartColors {
  const [colors, setColors] = useState<ChartColors>(() =>
    typeof window === "undefined"
      ? {
          chart1: "oklch(0.9214 0.0248 257.65)",
          chart2: "oklch(0.7597 0.0804 267.01)",
          chart3: "oklch(0.6083 0.1247 272.72)",
          chart4: "oklch(0.5144 0.1605 267.44)",
          chart5: "oklch(0.2571 0.1161 272.24)",
          border: "oklch(0.26 0 0)",
          mutedFg: "oklch(0.72 0 0)",
          card: "oklch(0.1448 0 0)",
          cardFg: "oklch(0.9461 0 0)",
        }
      : readColors()
  );

  useEffect(() => {
    setColors(readColors());
    const observer = new MutationObserver(() => setColors(readColors()));
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });
    return () => observer.disconnect();
  }, []);

  return colors;
}
