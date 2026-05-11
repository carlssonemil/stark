import { Card, CardContent } from "@/components/ui/card";

function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-muted ${className ?? ""}`} />;
}

export default function PlannerLoading() {
  return (
    <div className="space-y-6 p-4 pt-6">
      {/* Header */}
      <div className="space-y-1">
        <Skeleton className="h-8 w-24" />
        <Skeleton className="h-4 w-44" />
      </div>

      {/* This Week section */}
      <div className="space-y-3">
        <Skeleton className="h-4 w-20" />
        {/* Day dot-row */}
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="flex flex-col items-center gap-1.5 py-2.5">
              <Skeleton className="h-3 w-3 rounded-sm" />
              <Skeleton className="h-7 w-7 rounded-full" />
            </div>
          ))}
        </div>
        {/* Named assignment list */}
        <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="h-4 w-7" />
              <Skeleton className="h-4 flex-1" />
              <Skeleton className="h-3.5 w-3.5 rounded-sm" />
            </div>
          ))}
        </div>
      </div>

      {/* Templates section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-8 w-16 rounded-md" />
        </div>
        {Array.from({ length: 3 }).map((_, i) => (
          <Card key={i}>
            <CardContent className="flex items-start gap-3 p-4">
              <div className="flex-1 space-y-1.5">
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3 w-24" />
              </div>
              <Skeleton className="h-6 w-6 rounded-md" />
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
