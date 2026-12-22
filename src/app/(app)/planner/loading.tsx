/** The outline of Plan. */
export default function PlannerLoading() {
  const pulse = "animate-pulse bg-card motion-reduce:animate-none";
  return (
    <div
      role="status"
      aria-label="Loading"
      className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:grid lg:grid-cols-[1.35fr_1fr] lg:gap-x-[26px] lg:px-8 lg:pt-7"
    >
      <div>
        <div className={`h-9 w-24 rounded-lg ${pulse}`} />
        <div className={`mt-1.5 h-5 w-40 rounded-md ${pulse}`} />
        <div className={`mt-4 h-[378px] rounded-[20px] ${pulse}`} />
      </div>
      <div className={`mt-14 h-[216px] rounded-[20px] ${pulse} lg:mt-[74px]`} />
    </div>
  );
}
