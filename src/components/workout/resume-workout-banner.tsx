import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Play, Clock } from "lucide-react";

interface Props {
  sessionId: string;
  startedAt: string;
}

export function ResumeWorkoutBanner({ sessionId, startedAt }: Props) {
  const elapsed = formatElapsed(startedAt);
  return (
    <Card className="border-amber-500/40 bg-amber-500/10">
      <CardContent className="flex items-center gap-3 p-4">
        <div className="rounded-full bg-amber-500/20 p-2">
          <Clock className="h-4 w-4 text-amber-500" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold">Workout in progress</p>
          <p className="text-xs text-muted-foreground">Started {elapsed} ago</p>
        </div>
        <Button size="sm" asChild className="gap-1.5 shrink-0">
          <Link href={`/workout/${sessionId}`}>
            <Play className="h-3.5 w-3.5" />
            Resume
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

function formatElapsed(startedAt: string): string {
  const diffMs = Date.now() - new Date(startedAt).getTime();
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remainMins = mins % 60;
  return remainMins > 0 ? `${hrs}h ${remainMins}m` : `${hrs}h`;
}
