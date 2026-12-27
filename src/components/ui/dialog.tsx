"use client";

import { Dialog as HeadlessDialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { IconButton } from "./icon-button";

/**
 * Centered modal matching Vesta's `GenericModal` (`!bg-ds-surface p-6 rounded-xl`).
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  size = "md",
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  children: ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const maxWidth =
    size === "sm"
      ? "max-w-sm"
      : size === "lg"
        ? "max-w-2xl"
        : size === "xl"
          ? "max-w-4xl"
          : "max-w-lg";

  return (
    <HeadlessDialog open={open} onClose={onClose} className="relative z-[500]">
      <DialogBackdrop className="fixed inset-0 bg-ds-blanket transition-opacity" />
      <div className="fixed inset-0 flex items-center justify-center p-4 overflow-y-auto">
        <DialogPanel
          className={cn(
            "w-full rounded-ds-border-radius-300 bg-ds-surface p-ds-space-300 text-ds-text shadow-[var(--token--ds-shadow-overlay)] border border-ds-border",
            maxWidth,
            className,
          )}
        >
          {title && (
            <div className="flex items-start justify-between gap-4 mb-ds-space-200">
              <DialogTitle className="text-ds-font-heading-medium text-ds-text">{title}</DialogTitle>
              <IconButton icon={<X className="h-4 w-4" />} label="Close modal" onClick={onClose} />
            </div>
          )}
          {children}
        </DialogPanel>
      </div>
    </HeadlessDialog>
  );
}
