import { Card, CardContent } from "@/components/ui/card";

function Skeleton({ className }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-muted ${className ?? ""}`} />;
}

export default function HomeLoading() {
  return (
    <div className="space-y-4 p-4 pt-6">
      <div className="space-y-1">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-52" />
      </div>
      <Card>
        <CardContent className="p-4 space-y-3">
          <Skeleton className="h-5 w-36" />
          <Skeleton className="h-3 w-full" />
          <Skeleton className="h-3 w-3/4" />
          <div className="flex gap-2 pt-1">
            <Skeleton className="h-10 flex-1" />
            <Skeleton className="h-10 w-28" />
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="flex flex-col items-center gap-4 p-6">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-56" />
          <Skeleton className="h-10 w-48" />
        </CardContent>
      </Card>
    </div>
  );
}
