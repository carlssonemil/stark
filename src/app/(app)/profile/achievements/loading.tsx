/** The outline of Achievements. */
export default function AchievementsLoading() {
  const pulse = "animate-pulse bg-card motion-reduce:animate-none";
  return (
    <div
      role="status"
      aria-label="Loading"
      className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:pt-7"
    >
      <div className="mx-auto w-full max-w-[480px] lg:max-w-[640px]">
        <div className={`mt-10 h-9 w-52 rounded-lg ${pulse}`} />
        <div className={`mt-14 h-[320px] rounded-[20px] ${pulse}`} />
        <div className={`mt-14 h-[270px] rounded-[20px] ${pulse}`} />
      </div>
    </div>
  );
}
