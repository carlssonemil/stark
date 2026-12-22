/** The outline of the workout screen, while the workout is loading. */
export function WorkoutSkeleton() {
  return (
    <div role="status" aria-label="Loading your workout" className="flex h-full flex-col px-5 pt-[calc(24px+env(safe-area-inset-top))] pb-6">
      <div className="animate-pulse motion-reduce:animate-none">
        <div className="h-1.5 rounded-[3px] bg-secondary" />
        <div className="mt-[22px] h-[22px] w-40 rounded-md bg-secondary" />
      </div>
      <div className="flex-1" />
      <div className="h-16 animate-pulse rounded-full bg-secondary motion-reduce:animate-none" />
    </div>
  );
}
