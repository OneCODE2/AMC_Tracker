"use client";

import { useIsFetching, useIsMutating } from "@tanstack/react-query";

/**
 * Slim top progress bar reflecting active React Query background fetches and mutations.
 */
export function GlobalFetchProgressBar() {
  const fetching = useIsFetching();
  const mutating = useIsMutating();
  const active = fetching + mutating > 0;

  if (!active) return null;

  return (
    <div
      role="progressbar"
      aria-label="Syncing data"
      className="fixed top-0 left-0 right-0 z-[1100] h-[2px] overflow-hidden bg-transparent pointer-events-none"
    >
      <div className="h-full w-full bg-ds-background-brand-bold animate-pulse" />
    </div>
  );
}
