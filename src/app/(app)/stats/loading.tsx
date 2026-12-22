/** The outline of Progress. */
export default function StatsLoading() {
  const pulse = "animate-pulse bg-card motion-reduce:animate-none";
  return (
    <div
      role="status"
      aria-label="Loading"
      className="list-page flex-1 bg-background px-4 pt-[calc(20px+env(safe-area-inset-top))] pb-8 lg:px-8 lg:pt-7"
    >
      <div className="flex h-10 items-center justify-between lg:mb-5">
        <div className={`h-6 w-32 rounded-md ${pulse}`} />
        <div className={`h-10 w-28 rounded-full ${pulse}`} />
      </div>
      <div className="mt-3.5 lg:mt-0 lg:grid lg:grid-cols-3 lg:gap-3.5">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`h-[320px] rounded-[22px] ${pulse} ${i > 0 ? "hidden lg:block" : ""}`} />
        ))}
      </div>
      <div className="mt-7 grid gap-7 lg:grid-cols-[1.35fr_1fr] lg:gap-x-[26px]">
        <div className={`h-[324px] rounded-[20px] ${pulse}`} />
        <div className={`h-[324px] rounded-[20px] ${pulse}`} />
      </div>
    </div>
  );
}
