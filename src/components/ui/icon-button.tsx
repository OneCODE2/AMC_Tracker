"use client";

import type { MouseEvent, ReactNode } from "react";
import { cn } from "@/lib/cn";

export function IconButton({
  icon,
  label,
  appearance = "subtle",
  spacing = "default",
  isSelected = false,
  disabled = false,
  onClick,
  className,
  testId,
  type = "button",
}: {
  icon: ReactNode;
  label: string;
  appearance?: "default" | "primary" | "subtle" | "danger";
  spacing?: "default" | "compact";
  isSelected?: boolean;
  disabled?: boolean;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  testId?: string;
  type?: "button" | "submit";
}) {
  const variant = isSelected
    ? "bg-ds-background-selected text-ds-text-selected"
    : appearance === "primary"
      ? "bg-ds-background-brand-bold text-ds-text-inverse hover:bg-ds-background-brand-bold-hovered"
      : appearance === "danger"
        ? "bg-ds-background-danger-bold text-ds-text-inverse hover:bg-ds-background-danger-bold-hovered"
        : appearance === "default"
          ? "bg-ds-surface border border-ds-border text-ds-text hover:bg-ds-surface-hovered"
          : "bg-transparent text-ds-icon hover:bg-ds-background-neutral-subtle-hovered active:bg-ds-background-neutral-subtle-pressed";

  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      data-testid={testId}
      className={cn(
        "inline-flex items-center justify-center rounded-ds-border-radius-100 transition-colors duration-small shrink-0",
        spacing === "compact" ? "h-6 w-6" : "h-8 w-8",
        variant,
        disabled && "opacity-50 pointer-events-none",
        className,
      )}
    >
      {icon}
    </button>
  );
}
