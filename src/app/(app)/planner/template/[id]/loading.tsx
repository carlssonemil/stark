import { PageColumn } from "@/components/stark/page-columns";

/** The outline of a template. */
export default function TemplateLoading() {
  const pulse = "animate-pulse bg-card motion-reduce:animate-none";
  return (
    <div
      role="status"
      aria-label="Loading"
      className="list-page flex-1 bg-background px-4 pt-[calc(22px+env(safe-area-inset-top))] pb-8 lg:pt-7"
    >
      <PageColumn width={640}>
        <div className={`h-6 w-20 rounded-md ${pulse}`} />
        <div className={`mt-4 h-9 w-40 rounded-lg ${pulse}`} />
        <div className={`mt-12 h-[324px] rounded-[20px] ${pulse}`} />
      </PageColumn>
    </div>
  );
}
