import { PageColumn } from "@/components/stark/page-columns";

/** The outline of a workout. */
export default function WorkoutLoading() {
  const pulse = "animate-pulse bg-card motion-reduce:animate-none";
  return (
    <div
      role="status"
      aria-label="Loading"
      className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:pt-7"
    >
      <PageColumn width={640}>
        <div className={`h-6 w-24 rounded-md ${pulse}`} />
        <div className={`mt-7 h-14 w-44 rounded-2xl ${pulse}`} />
        <div className={`mt-7 h-12 rounded-xl ${pulse}`} />
        <div className={`mt-14 h-[270px] rounded-[20px] ${pulse}`} />
      </PageColumn>
    </div>
  );
}
