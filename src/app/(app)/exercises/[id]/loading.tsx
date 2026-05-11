import { Card, CardContent, CardHeader } from "@/components/ui/card";

function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-muted ${className ?? ""}`} />;
}

export default function ExerciseDetailLoading() {
  return (
    <div className="space-y-6 p-4 pt-4">
      {/* Back link */}
      <Skeleton className="h-4 w-24" />

      {/* Title + edit button + badges */}
      <div className="space-y-2">
        <div className="flex items-start justify-between gap-2">
          <Skeleton className="h-8 w-56" />
          <Skeleton className="h-8 w-8 rounded-md" />
        </div>
        <div className="flex gap-2 pt-1">
          <Skeleton className="h-6 w-20 rounded-full" />
          <Skeleton className="h-6 w-24 rounded-full" />
        </div>
      </div>

      {/* Outer Progression card */}
      <Card>
        <CardHeader className="pb-2">
          <Skeleton className="h-4 w-24" />
        </CardHeader>
        <CardContent className="pt-0 space-y-4">
          {/* Range selector */}
          <Skeleton className="h-8 w-full rounded-lg" />
          {/* Est. 1RM chart */}
          <Card>
            <CardContent className="p-4 space-y-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-40 w-full" />
            </CardContent>
          </Card>
          {/* Max weight chart */}
          <Card>
            <CardContent className="p-4 space-y-2">
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-36 w-full" />
            </CardContent>
          </Card>
          {/* Volume chart */}
          <Card>
            <CardContent className="p-4 space-y-2">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-36 w-full" />
            </CardContent>
          </Card>
        </CardContent>
      </Card>

      {/* History card */}
      <Card>
        <CardHeader className="pb-2">
          <Skeleton className="h-4 w-16" />
        </CardHeader>
        <CardContent className="pt-0">
          <div className="flex items-center justify-center py-8">
            <Skeleton className="h-4 w-4 rounded-full" />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
