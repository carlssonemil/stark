/** The outline of Home. */
export default function HomeLoading() {
  const pulse = "animate-pulse bg-secondary motion-reduce:animate-none";
  return (
    <div
      role="status"
      aria-label="Loading"
      className="mx-auto flex w-full max-w-[480px] flex-1 flex-col px-5 pt-[calc(28px+env(safe-area-inset-top))] pb-2 lg:max-w-[640px] lg:pb-12"
    >
      <div className={`h-9 rounded-xl ${pulse}`} />
      <div className="flex-1" />
      <div className={`h-20 w-52 rounded-2xl ${pulse}`} />
      <div className={`mt-4 h-5 w-64 rounded-md ${pulse}`} />
      <div className={`mt-12 h-16 rounded-full ${pulse}`} />
      <div className="h-[54px]" />
    </div>
  );
}
