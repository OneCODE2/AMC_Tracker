"use client";

import { cn } from "@/lib/cn";

export function Spinner({
  size = "sm",
  className,
  label = "Loading",
}: {
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
  label?: string;
}) {
  const sizeClass =
    size === "xs"
      ? "h-3 w-3 border-[1.5px]"
      : size === "sm"
        ? "h-4 w-4 border-2"
        : size === "md"
          ? "h-6 w-6 border-2"
          : "h-8 w-8 border-[3px]";

  return (
    <span
      role="status"
      aria-label={label}
      className={cn(
        "inline-block animate-spin rounded-full border-current border-t-transparent",
        sizeClass,
        className,
      )}
    />
  );
}
