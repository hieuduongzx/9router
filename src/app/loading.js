import { Skeleton } from "@/shared/components/ui/skeleton";

/** Shown while a route's code loads: the outline of a page, not a spinner. */
export default function Loading() {
  return (
    <div role="status" aria-label="Loading page" className="mx-auto grid w-full max-w-[1320px] gap-6 py-4">
      <Skeleton className="h-32 rounded-xl" />
      <Skeleton className="h-72 rounded-xl" />
    </div>
  );
}
