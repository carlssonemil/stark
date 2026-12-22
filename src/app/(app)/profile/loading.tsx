/** The outline of Me. */
export default function ProfileLoading() {
  const pulse = "animate-pulse bg-card motion-reduce:animate-none";
  return (
    <div
      role="status"
      aria-label="Loading"
      className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:px-8 lg:pt-7"
    >
      <div className={`h-9 w-16 rounded-lg ${pulse}`} />
      <div className="mt-5 lg:grid lg:grid-cols-[1.35fr_1fr] lg:gap-x-[26px]">
        <div>
          <div className={`h-6 w-28 rounded-md ${pulse}`} />
          <div className={`mt-2.5 h-[68px] w-4/5 rounded-lg ${pulse}`} />
          <div className={`mt-5 h-[260px] rounded-[20px] ${pulse}`} />
        </div>
        <div className={`mt-14 h-[320px] rounded-[20px] ${pulse} lg:mt-[34px]`} />
      </div>
    </div>
  );
}
