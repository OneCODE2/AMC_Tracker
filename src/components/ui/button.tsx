"use client";

import { Button as HeadlessButton } from "@headlessui/react";
import type { MouseEvent, ReactNode } from "react";
import { cn } from "@/lib/cn";
import { Spinner } from "./spinner";

export type ButtonAppearance =
  | "default"
  | "primary"
  | "subtle"
  | "danger"
  | "warning"
  | "information"
  | "discovery";

export function Button({
  appearance = "default",
  spacing = "default",
  disabled = false,
  isSelected = false,
  isLoading = false,
  shouldFitContainer = false,
  iconBefore,
  iconAfter,
  children,
  onClick,
  className,
  type = "button",
  testId,
  title,
}: {
  appearance?: ButtonAppearance;
  spacing?: "default" | "compact";
  disabled?: boolean;
  isSelected?: boolean;
  isLoading?: boolean;
  shouldFitContainer?: boolean;
  iconBefore?: ReactNode;
  iconAfter?: ReactNode;
  children: ReactNode;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  type?: "button" | "submit" | "reset";
  testId?: string;
  title?: string;
}) {
  const isActuallyDisabled = disabled || isLoading;

  const variantClasses = isSelected
    ? "bg-ds-background-selected text-ds-text-selected border border-ds-border-selected"
    : appearance === "primary"
      ? "bg-ds-background-brand-bold text-ds-text-inverse hover:bg-ds-background-brand-bold-hovered active:bg-ds-background-brand-bold-pressed"
      : appearance === "danger"
        ? "bg-ds-background-danger-bold text-ds-text-inverse hover:bg-ds-background-danger-bold-hovered active:bg-ds-background-danger-bold-pressed"
        : appearance === "warning"
          ? "bg-ds-background-warning-bold text-ds-text-warning-inverse hover:bg-ds-background-warning-bold-hovered active:bg-ds-background-warning-bold-pressed"
          : appearance === "information"
            ? "bg-ds-background-information-bold text-ds-text-inverse hover:bg-ds-background-information-bold-hovered active:bg-ds-background-information-bold-pressed"
            : appearance === "discovery"
              ? "bg-ds-background-discovery-bold text-ds-text-inverse hover:bg-ds-background-discovery-bold-hovered active:bg-ds-background-discovery-bold-pressed"
              : appearance === "subtle"
                ? "bg-transparent text-ds-text-subtle hover:bg-ds-background-neutral-subtle-hovered active:bg-ds-background-neutral-subtle-pressed"
                : "bg-ds-surface border border-ds-border text-ds-text hover:bg-ds-surface-hovered active:bg-ds-surface-pressed";

  return (
    <HeadlessButton
      type={type}
      disabled={isActuallyDisabled}
      onClick={onClick}
      data-testid={testId}
      title={title}
      className={cn(
        "inline-flex items-center justify-center gap-ds-space-075 rounded-ds-border-radius-100 font-medium text-[14px] leading-5 transition-colors duration-small whitespace-nowrap select-none",
        spacing === "compact" ? "h-6 px-ds-space-100 text-[12px]" : "h-8 px-ds-space-150",
        shouldFitContainer && "w-full",
        variantClasses,
        isActuallyDisabled && "opacity-60 pointer-events-none",
        className,
      )}
    >
      {isLoading ? <Spinner size="xs" /> : iconBefore}
      <span>{children}</span>
      {!isLoading && iconAfter}
    </HeadlessButton>
  );
}
