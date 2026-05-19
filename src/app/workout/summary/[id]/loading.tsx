function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-muted ${className ?? ""}`} />;
}

export default function SummaryLoading() {
  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <div className="border-b border-border bg-card px-6 py-5 space-y-1">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-4 w-36" />
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-lg border border-border p-4 flex items-center gap-3">
            <Skeleton className="h-5 w-5 shrink-0 rounded" />
            <div className="space-y-1">
              <Skeleton className="h-3 w-14" />
              <Skeleton className="h-5 w-12" />
            </div>
          </div>
          <div className="rounded-lg border border-border p-4 flex items-center gap-3">
            <Skeleton className="h-5 w-5 shrink-0 rounded" />
            <div className="space-y-1">
              <Skeleton className="h-3 w-12" />
              <Skeleton className="h-5 w-20" />
            </div>
          </div>
        </div>

        {[0, 1, 2].map((i) => (
          <div key={i} className="rounded-lg border border-border p-4 space-y-3">
            <Skeleton className="h-5 w-40" />
            <div className="space-y-1.5">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-3/4" />
            </div>
          </div>
        ))}
      </div>

      <div className="border-t border-border p-4">
        <Skeleton className="h-11 w-full rounded-md" />
      </div>
    </div>
  );
}
