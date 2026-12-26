import { Inbox } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

/**
 * Empty state mirroring Vesta's `ZeroState` (`default` and `small` sizes).
 */
export function ZeroState({
  title,
  description,
  icon,
  action,
  size = "default",
  className,
}: {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
  size?: "default" | "small";
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center text-center",
        size === "small" ? "p-ds-space-200 gap-ds-space-075" : "p-ds-space-500 gap-ds-space-150",
        className,
      )}
    >
      <div className="flex h-12 w-12 items-center justify-center rounded-ds-border-radius-circle bg-ds-background-neutral text-ds-icon-subtle">
        {icon ?? <Inbox className="h-6 w-6" />}
      </div>
      <div className="space-y-ds-space-050 max-w-md">
        <p className={cn("text-ds-text", size === "small" ? "text-[13px] font-semibold" : "text-ds-font-heading-small")}>
          {title}
        </p>
        {description && <p className="text-[13px] text-ds-text-subtle">{description}</p>}
      </div>
      {action && <div className="pt-ds-space-050">{action}</div>}
    </div>
  );
}
