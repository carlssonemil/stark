import { Card, CardContent } from "@/components/ui/card";

function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-muted ${className ?? ""}`} />;
}

export default function HistoryLoading() {
  return (
    <div className="space-y-4 p-4 pt-6 lg:max-w-2xl lg:mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between">
        <Skeleton className="h-8 w-28" />
        <Skeleton className="h-7 w-32 rounded-lg" />
      </div>

      {/* Month label */}
      <Skeleton className="h-4 w-24" />

      {/* Session cards */}
      {Array.from({ length: 5 }).map((_, i) => (
        <Card key={i}>
          <CardContent className="px-4 py-3">
            {/* Template name */}
            <Skeleton className="h-4 w-40" />
            {/* Date + stats row */}
            <div className="mt-1 flex items-center justify-between">
              <Skeleton className="h-3 w-28" />
              <div className="flex gap-2">
                <Skeleton className="h-3 w-8" />
                <Skeleton className="h-3 w-10" />
              </div>
            </div>
            {/* Muscle chips */}
            <div className="mt-2 flex gap-1">
              <Skeleton className="h-5 w-16 rounded-full" />
              <Skeleton className="h-5 w-14 rounded-full" />
              <Skeleton className="h-5 w-12 rounded-full" />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
