import { PageColumn } from "@/components/stark/page-columns";

/** The outline of a list of exercises. */
export function ListLoading({ search }: { search?: boolean }) {
  const pulse = "animate-pulse bg-card motion-reduce:animate-none";
  return (
    <div
      role="status"
      aria-label="Loading"
      className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:pt-7"
    >
      <PageColumn width={640}>
        <div className={`h-6 w-24 rounded-md ${pulse}`} />
        <div className={`mt-4 h-8 w-40 rounded-lg ${pulse}`} />
        {search && <div className={`mt-4 h-12 rounded-[16px] ${pulse}`} />}
        <div className={`mt-3.5 h-10 rounded-full ${pulse}`} />
        <div className={`mt-4 h-[432px] rounded-[20px] ${pulse}`} />
      </PageColumn>
    </div>
  );
}
