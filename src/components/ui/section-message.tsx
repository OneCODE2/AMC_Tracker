"use client";

import { AlertTriangle, CheckCircle2, Info, Sparkles, X, XCircle } from "lucide-react";
import { useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export function SectionMessage({
  appearance = "information",
  title,
  children,
  actions,
  isDismissible = false,
  onDismiss,
  className,
}: {
  appearance?: "information" | "warning" | "error" | "success" | "discovery";
  title?: string;
  children: ReactNode;
  actions?: ReactNode;
  isDismissible?: boolean;
  onDismiss?: () => void;
  className?: string;
}) {
  const [visible, setVisible] = useState(true);
  if (!visible) return null;

  const palette =
    appearance === "warning"
      ? { bg: "bg-ds-background-warning", icon: <AlertTriangle className="h-4 w-4 text-ds-icon-warning shrink-0" /> }
      : appearance === "error"
        ? { bg: "bg-ds-background-danger", icon: <XCircle className="h-4 w-4 text-ds-icon-danger shrink-0" /> }
        : appearance === "success"
          ? { bg: "bg-ds-background-success", icon: <CheckCircle2 className="h-4 w-4 text-ds-icon-success shrink-0" /> }
          : appearance === "discovery"
            ? { bg: "bg-ds-background-discovery", icon: <Sparkles className="h-4 w-4 text-ds-icon-discovery shrink-0" /> }
            : { bg: "bg-ds-background-information", icon: <Info className="h-4 w-4 text-ds-icon-information shrink-0" /> };

  return (
    <div
      className={cn(
        "flex items-start gap-ds-space-150 rounded-ds-border-radius-200 p-ds-space-200 text-[14px] text-ds-text",
        palette.bg,
        className,
      )}
    >
      <div className="mt-0.5">{palette.icon}</div>
      <div className="min-w-0 flex-1 space-y-ds-space-050">
        {title && <h4 className="font-semibold text-[14px] leading-5 text-ds-text">{title}</h4>}
        <div className="text-[14px] leading-5 text-ds-text">{children}</div>
        {actions && <div className="pt-ds-space-075 flex flex-wrap gap-ds-space-150">{actions}</div>}
      </div>
      {isDismissible && (
        <button
          type="button"
          aria-label="Dismiss message"
          onClick={() => {
            setVisible(false);
            onDismiss?.();
          }}
          className="text-ds-icon-subtle hover:text-ds-text rounded p-0.5 shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
