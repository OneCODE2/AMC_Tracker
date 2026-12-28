"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function AppRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="py-ds-space-400">
      <ErrorState
        title="Unable to render this page"
        message={error.message || "An unexpected error occurred. Please try again."}
        onRetry={reset}
      />
    </div>
  );
}
