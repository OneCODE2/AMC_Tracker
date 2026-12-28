"use client";

import { cn } from "@/lib/cn";

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "animate-pulse rounded-ds-border-radius-100 bg-ds-background-neutral",
        className,
      )}
    />
  );
}

export function TableSkeleton({
  rows = 6,
  columns = 5,
  className,
}: {
  rows?: number;
  columns?: number;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-label="Loading table data"
      className={cn(
        "rounded-ds-border-radius-200 border border-ds-border bg-ds-surface overflow-hidden shadow-[var(--token--ds-shadow-raised)]",
        className,
      )}
    >
      <div className="border-b border-ds-border bg-ds-surface-sunken px-ds-space-200 py-ds-space-150 flex gap-ds-space-200">
        {Array.from({ length: columns }).map((_, idx) => (
          <Skeleton key={idx} className="h-3.5 flex-1 max-w-[140px]" />
        ))}
      </div>
      <div className="divide-y divide-ds-border">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div key={rIdx} className="px-ds-space-200 py-ds-space-150 flex items-center gap-ds-space-200">
            {Array.from({ length: columns }).map((__, cIdx) => (
              <Skeleton
                key={cIdx}
                className={cn("h-4 flex-1", cIdx === 0 ? "max-w-[110px]" : "max-w-[200px]")}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardGridSkeleton({ count = 4, className }: { count?: number; className?: string }) {
  return (
    <div
      role="status"
      aria-label="Loading cards"
      className={cn("grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-ds-space-200", className)}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="rounded-ds-border-radius-200 border border-ds-border bg-ds-surface p-ds-space-200 space-y-ds-space-100"
        >
          <Skeleton className="h-3.5 w-24" />
          <Skeleton className="h-7 w-16" />
          <Skeleton className="h-3 w-36" />
        </div>
      ))}
    </div>
  );
}
