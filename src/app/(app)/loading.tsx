import { CardGridSkeleton, Skeleton, TableSkeleton } from "@/components/ui/skeleton";

export default function AppRouteLoading() {
  return (
    <div className="space-y-ds-space-300" aria-busy="true" aria-label="Loading page">
      <div className="space-y-ds-space-100">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <CardGridSkeleton count={4} />
      <TableSkeleton rows={6} columns={5} />
    </div>
  );
}
