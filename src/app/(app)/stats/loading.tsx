import { Card, CardContent } from "@/components/ui/card";

function Skeleton({ className }: { className?: string }) {
  return (
    <div className={`animate-pulse rounded-md bg-muted ${className ?? ""}`} />
  );
}

function ChartCard({ titleWidth = "w-32" }: { titleWidth?: string }) {
  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <Skeleton className={`h-3.5 ${titleWidth}`} />
        <Skeleton className="h-40 w-full" />
      </CardContent>
    </Card>
  );
}

export default function StatsLoading() {
  return (
    <div className="flex flex-col gap-6 p-4 pt-6 pb-24">
      {/* Header */}
      <div className="space-y-3">
        <div className="space-y-1.5">
          <Skeleton className="h-8 w-28" />
          <Skeleton className="h-4 w-40" />
        </div>
        {/* Range pill buttons */}
        <div className="flex gap-1.5">
          {[16, 20, 22, 16].map((w, i) => (
            <Skeleton key={i} className={`h-6 w-${w} rounded-full`} />
          ))}
        </div>
      </div>

      {/* Summary card */}
      <Card>
        <CardContent className="p-4 space-y-4">
          <div className="grid grid-cols-2 gap-x-4 gap-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="space-y-1">
                <Skeleton className="h-3 w-14" />
                <Skeleton className="h-7 w-20" />
              </div>
            ))}
          </div>
          <div className="border-t pt-4 grid grid-cols-3 gap-2">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="space-y-1">
                <Skeleton className="h-3 w-14" />
                <Skeleton className="h-6 w-12" />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Activity section */}
      <div className="space-y-3">
        <Skeleton className="h-3 w-16" />
        <ChartCard titleWidth="w-36" />
      </div>

      {/* Volume section */}
      <div className="space-y-3">
        <Skeleton className="h-3 w-14" />
        <ChartCard titleWidth="w-40" />
        <ChartCard titleWidth="w-44" />
      </div>

      {/* Strength Progress section */}
      <div className="space-y-3">
        <Skeleton className="h-3 w-36" />
        <ChartCard titleWidth="w-32" />
        <Card>
          <CardContent className="p-4 space-y-3">
            <Skeleton className="h-3.5 w-32" />
            <div className="grid grid-cols-2 gap-x-6 gap-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="space-y-1">
                  <Skeleton className="h-3 w-24" />
                  <Skeleton className="h-6 w-16" />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Personal Records section */}
      <div className="space-y-3">
        <Skeleton className="h-3 w-32" />
        <div className="flex gap-1.5 flex-wrap">
          {[12, 10, 14, 10, 16].map((w, i) => (
            <Skeleton key={i} className={`h-6 w-${w} rounded-full`} />
          ))}
        </div>
        {Array.from({ length: 4 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="flex items-center gap-3 p-4">
              <Skeleton className="h-4 w-4 shrink-0 rounded" />
              <div className="flex-1 space-y-1">
                <Skeleton className="h-3.5 w-32" />
                <Skeleton className="h-3 w-20" />
              </div>
              <div className="space-y-1 text-right">
                <Skeleton className="h-4 w-16 ml-auto" />
                <Skeleton className="h-3 w-12 ml-auto" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
