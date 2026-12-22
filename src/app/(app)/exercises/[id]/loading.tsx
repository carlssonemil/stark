/** The outline of an exercise. */
export default function ExerciseLoading() {
  const pulse = "animate-pulse bg-card motion-reduce:animate-none";
  return (
    <div
      role="status"
      aria-label="Loading"
      className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:px-8 lg:pt-7"
    >
      <div className="flex h-10 items-center justify-between">
        <div className={`h-6 w-24 rounded-md ${pulse}`} />
        <div className={`h-10 w-28 rounded-full ${pulse}`} />
      </div>
      <div className="mt-4 grid gap-7 lg:grid-cols-[1.35fr_1fr] lg:gap-x-[26px]">
        <div>
          <div className={`h-[70px] rounded-2xl ${pulse}`} />
          <div className={`mt-12 h-[160px] rounded-[20px] ${pulse}`} />
        </div>
        <div className={`h-[216px] rounded-[20px] ${pulse}`} />
      </div>
    </div>
  );
}
