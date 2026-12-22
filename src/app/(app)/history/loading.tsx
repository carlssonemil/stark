/** The outline of History. */
export default function HistoryLoading() {
  const pulse = "animate-pulse bg-card motion-reduce:animate-none";
  return (
    <div
      role="status"
      aria-label="Loading"
      className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:grid lg:grid-cols-[1.35fr_1fr] lg:gap-x-[26px] lg:px-8 lg:pt-7"
    >
      <div>
        <div className={`h-9 w-32 rounded-lg ${pulse}`} />
        <div className={`mt-2.5 h-12 rounded-lg ${pulse}`} />
        <div className={`mt-4 h-[340px] rounded-[22px] ${pulse}`} />
      </div>
      <div className={`mt-10 h-[270px] rounded-[20px] ${pulse}`} />
    </div>
  );
}
